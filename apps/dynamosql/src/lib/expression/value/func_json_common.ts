import {
  FAMILY_BY_MYSQL_TYPE,
  NUMERIC_FAMILIES,
  TEMPORAL_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import {
  convertBooleanValue,
  convertString,
} from '../../helpers/sql_conversion';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { Family } from '../../../constants/mysql_type';
import type { SQLJson } from '../../types/sql_json';
import type { GetValueResult, RowFunc } from '../evaluate';
import type { MysqlTypeInfo } from '../mysql_type';
import type { CompileState } from './types';

export interface IndexBound {
  index: number;
  from_last: boolean;
}

export type SinglePathSegment =
  { kind: 'key'; key: string } | ({ kind: 'index' } & IndexBound);

export type PathSegment =
  SinglePathSegment | { kind: 'range'; from: IndexBound; to: IndexBound };

export const NOT_FOUND = Symbol('not_found');

export const TEXT_FAMILIES: ReadonlySet<Family> = new Set<Family>([
  'char',
  'varchar',
  'text',
]);

export function requireMysqlType(
  expr: unknown,
  state: CompileState
): MysqlTypeInfo {
  const info = getExprMysqlType(expr, state);
  if (!info) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  return info;
}

export function compileJsonArgs(
  argExprs: unknown[],
  state: CompileState,
  build: (values: unknown[]) => unknown
): GetValueResult {
  const operands = argExprs.map((argExpr) => getValue(argExpr, state));
  const values = operands.map((operand) =>
    operand.kind === 'static' ? operand.value : undefined
  );
  if (operands.every((operand) => operand.kind === 'static')) {
    try {
      return { kind: 'static', value: build(values) };
    } catch (err) {
      if (!(err instanceof SQLError)) {
        throw err;
      }
      return {
        kind: 'row',
        func: () => {
          throw err;
        },
      };
    }
  }
  const readers: RowFunc[] = operands.map((operand) =>
    operand.kind === 'static' ? () => operand.value : operand.func
  );
  return {
    kind: 'row',
    func: (runState, row) => build(readers.map((read) => read(runState, row))),
  };
}

export function compileNode(
  info: MysqlTypeInfo,
  timeZone: string
): (value: unknown) => unknown {
  if (info.type === 'NULL') {
    return () => null;
  }
  const family = FAMILY_BY_MYSQL_TYPE[info.type];
  if (family === undefined) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  if (family === 'json') {
    return (value) => (value === null ? null : (value as SQLJson).node);
  }
  if (family === 'bool') {
    return (value) =>
      value === null ? null : convertBooleanValue(value) === 1;
  }
  if (NUMERIC_FAMILIES.has(family)) {
    return (value) => (value === null ? null : Number(value));
  }
  if (TEMPORAL_FAMILIES.has(family)) {
    const decimals = family === 'date' ? undefined : 6;
    return (value) =>
      value === null
        ? null
        : (convertString({ value, decimals, timeZone }) ?? '');
  }
  if (family === 'binary') {
    return (value) =>
      value === null
        ? null
        : `base64:type15:${Buffer.from(value as Buffer | string).toString('base64')}`;
  }
  return (value) => (value === null ? null : String(value));
}

export function compileNodeConverters(
  argExprs: unknown[],
  state: CompileState,
  start: number
): ((value: unknown) => unknown)[] {
  const converters: ((value: unknown) => unknown)[] = [];
  for (let index = start; index < argExprs.length; index += 2) {
    const info = requireMysqlType(argExprs[index], state);
    converters.push(compileNode(info, state.session.timeZone));
  }
  return converters;
}

export function compileJsonText(
  info: MysqlTypeInfo,
  fnName: string,
  position: number
): (value: unknown) => unknown {
  if (FAMILY_BY_MYSQL_TYPE[info.type] === 'json') {
    return (value) => (value as SQLJson).node;
  }
  return (value) => {
    try {
      const node: unknown = JSON.parse(String(value));
      return node;
    } catch {
      throw new SQLError({
        err: 'ER_INVALID_JSON_TEXT_IN_PARAM',
        args: [position, fnName],
      });
    }
  };
}

export function compileDocument(
  info: MysqlTypeInfo,
  fnName: string,
  position: number
): (value: unknown) => unknown {
  const family = FAMILY_BY_MYSQL_TYPE[info.type];
  if (
    family === 'json' ||
    (family !== undefined && TEXT_FAMILIES.has(family))
  ) {
    return compileJsonText(info, fnName, position);
  }
  return () => {
    throw new SQLError({
      err: 'ER_INVALID_TYPE_FOR_JSON',
      args: [position, fnName],
    });
  };
}

export function _isRecord(node: unknown): node is Record<string, unknown> {
  return typeof node === 'object' && node !== null && !Array.isArray(node);
}

function _parseIndexBound(text: string): IndexBound | null {
  const last_match = /^last\s*(?:-\s*(\d+))?$/.exec(text);
  if (last_match) {
    return { index: Number(last_match[1] ?? 0), from_last: true };
  }
  return /^\d+$/.test(text) ? { index: Number(text), from_last: false } : null;
}

export function _parsePath(
  path: string,
  allow_range?: false
): SinglePathSegment[];
export function _parsePath(path: string, allow_range: true): PathSegment[];
export function _parsePath(path: string, allow_range = false): PathSegment[] {
  if (!path.startsWith('$')) {
    throw new SQLError({ err: 'ER_INVALID_JSON_PATH', args: [1] });
  }
  const segment_list: PathSegment[] = [];
  let pos = 1;
  while (pos < path.length) {
    const token = path.charAt(pos);
    if (token === '*') {
      throw new SQLError({ err: 'ER_INVALID_JSON_PATH_WILDCARD' });
    } else if (token === '.') {
      if (path.charAt(pos + 1) === '*') {
        throw new SQLError({ err: 'ER_INVALID_JSON_PATH_WILDCARD' });
      }
      const match = /^(?:"([^"]+)"|([^.[\]"*\s]+))/.exec(path.slice(pos + 1));
      const key = match?.[1] ?? match?.[2];
      if (match === null || key === undefined) {
        throw new SQLError({ err: 'ER_INVALID_JSON_PATH', args: [pos + 2] });
      }
      segment_list.push({ kind: 'key', key });
      pos += 1 + match[0].length;
    } else if (token === '[') {
      const end = path.indexOf(']', pos);
      if (end < 0) {
        throw new SQLError({ err: 'ER_INVALID_JSON_PATH', args: [pos + 1] });
      }
      const inner = path.slice(pos + 1, end).trim();
      if (inner === '*') {
        throw new SQLError({ err: 'ER_INVALID_JSON_PATH_WILDCARD' });
      }
      const range_match = /^(.+?)\s+to\s+(.+)$/.exec(inner);
      if (range_match === null) {
        const bound = _parseIndexBound(inner);
        if (bound === null) {
          throw new SQLError({ err: 'ER_INVALID_JSON_PATH', args: [pos + 1] });
        }
        segment_list.push({ kind: 'index', ...bound });
      } else {
        if (!allow_range) {
          throw new SQLError({ err: 'ER_INVALID_JSON_PATH_WILDCARD' });
        }
        const [, from_text = '', to_text = ''] = range_match;
        const from = _parseIndexBound(from_text);
        const to = _parseIndexBound(to_text);
        const is_reversed =
          from !== null &&
          to !== null &&
          !from.from_last &&
          !to.from_last &&
          from.index > to.index;
        if (from === null || to === null || is_reversed) {
          throw new SQLError({ err: 'ER_INVALID_JSON_PATH', args: [pos + 1] });
        }
        segment_list.push({ kind: 'range', from, to });
      }
      pos = end + 1;
    } else {
      throw new SQLError({ err: 'ER_INVALID_JSON_PATH', args: [pos + 1] });
    }
  }
  return segment_list;
}

export function _arrayIndex(bound: IndexBound, length: number): number {
  return bound.from_last ? length - 1 - bound.index : bound.index;
}

export function _select(
  node: unknown,
  path: PathSegment[],
  auto_wrap = true
): unknown[] {
  const [segment, ...rest] = path;
  if (segment === undefined) {
    return [node];
  } else if (segment.kind === 'key') {
    if (!_isRecord(node) || !Object.hasOwn(node, segment.key)) {
      return [];
    }
    return _select(node[segment.key], rest, auto_wrap);
  }
  const item_list = Array.isArray(node) ? node : auto_wrap ? [node] : [];
  const length = item_list.length;
  const first = segment.kind === 'index' ? segment : segment.from;
  const last = segment.kind === 'index' ? segment : segment.to;
  const start = Math.max(0, _arrayIndex(first, length));
  const end = Math.min(length - 1, _arrayIndex(last, length));
  const index_list = Array.from(
    { length: Math.max(0, end - start + 1) },
    (_, offset) => start + offset
  );
  return index_list.flatMap((index) =>
    _select(item_list[index], rest, auto_wrap)
  );
}

export function _lookup(
  node: unknown,
  path: PathSegment[],
  auto_wrap = true
): unknown {
  const match_list = _select(node, path, auto_wrap);
  return match_list.length === 0 ? NOT_FOUND : match_list[0];
}
