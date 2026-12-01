import {
  MAX_PACKET_BYTES,
  MAX_STRING_BYTES,
} from '../../constants/string_limits';
import { SQLError } from '../../error';
import { assertArgCount, assertArgCountParse } from '../helpers/arg_count';
import { dependsOnRow } from '../helpers/ast_helper';
import { isCaseInsensitive } from '../helpers/collation';
import { convertNum, convertString } from '../helpers/sql_conversion';

import { getExprCollation } from './collation';
import { getValue } from './evaluate';

import type { EvaluationState, EvaluationResult } from './evaluate';
import type { Function } from 'node-sql-parser/build/mysql';

export function length(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `LENGTH(${result.name})`;
  result.type = 'longlong';
  if (!result.err && result.value !== null) {
    result.value = Buffer.byteLength(String(result.value), 'utf8');
  }
  return result;
}
export function char_length(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `CHAR_LENGTH(${result.name})`;
  result.type = 'longlong';
  if (!result.err && result.value !== null) {
    const str = String(result.value);
    // eslint-disable-next-line @typescript-eslint/no-misused-spread
    result.value = [...str].length;
  }
  return result;
}
export function concat(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1, Infinity);
  let err: EvaluationResult['err'] = null;
  let value: string | null = '';
  const results = expr.args.value.map((sub) => getValue(sub, state));

  for (const result of results) {
    if (result.err) {
      err = result.err;
    } else if (result.value === null) {
      value = null;
      break;
    } else {
      value += String(result.value);
    }
  }

  const has_text = results.some((r) => r.type === 'text');
  return { err, value, type: has_text ? 'text' : 'string' };
}
export function left(expr: Function, state: EvaluationState): EvaluationResult {
  assertArgCountParse(expr, 2);
  const result = getValue(expr.args.value[0], state);
  const len_result = getValue(expr.args.value[1], state);
  result.name = `LEFT(${result.name ?? ''}, ${len_result.name ?? ''})`;
  result.err ??= len_result.err;
  result.type = 'string';
  if (!result.err && (result.value === null || len_result.value === null)) {
    result.value = null;
  } else if (!result.err) {
    const len = Math.round(convertNum(len_result.value) ?? 0);
    result.value = String(result.value).substring(0, len);
  }
  return result;
}
export function right(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCountParse(expr, 2);
  const result = getValue(expr.args.value[0], state);
  const len_result = getValue(expr.args.value[1], state);
  result.name = `RIGHT(${result.name ?? ''}, ${len_result.name ?? ''})`;
  result.err ??= len_result.err;
  result.type = 'string';
  if (!result.err && (result.value === null || len_result.value === null)) {
    result.value = null;
  } else if (!result.err) {
    const len = Math.round(convertNum(len_result.value) ?? 0);
    if (len <= 0) {
      result.value = '';
    } else {
      result.value = String(result.value).slice(-len);
    }
  }
  return result;
}
export function lower(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `LOWER(${result.name})`;
  result.type = 'string';
  if (!result.err && result.value !== null) {
    result.value = String(result.value).toLowerCase();
  }
  return result;
}
export function upper(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `UPPER(${result.name})`;
  result.type = 'string';
  if (!result.err && result.value !== null) {
    result.value = String(result.value).toUpperCase();
  }
  return result;
}
export function trim(expr: Function, state: EvaluationState): EvaluationResult {
  assertArgCountParse(expr, 1, 4);
  const args = [...expr.args.value];
  const mode = _trimKeyword(args[0]) ?? 'BOTH';
  if (_trimKeyword(args[0]) !== null) {
    args.shift();
  }
  const fromIndex = args.findIndex((arg) => _trimKeyword(arg) === 'FROM');
  if (fromIndex === -1 && args.length > 1) {
    throw new SQLError({ err: 'ER_PARSE_ERROR' });
  }
  const strArg = fromIndex === -1 ? args[0] : args[fromIndex + 1];
  const remArg = fromIndex > 0 ? args[0] : undefined;
  const result = getValue(strArg, state);
  const remstr = remArg ? getValue(remArg, state) : null;
  result.name = `TRIM(${result.name})`;
  result.type = 'string';
  result.err ??= remstr?.err ?? null;
  if (!result.err && (result.value === null || remstr?.value === null)) {
    result.value = null;
  } else if (!result.err) {
    result.value = _trimString(
      String(result.value),
      remstr ? String(remstr.value) : ' ',
      mode !== 'TRAILING',
      mode !== 'LEADING'
    );
  }
  return result;
}
function _trimKeyword(arg: unknown): string | null {
  const node = arg as { type?: string; value?: unknown } | undefined;
  return node?.type === 'origin' ? String(node.value).toUpperCase() : null;
}
function _trimString(
  str: string,
  remstr: string,
  leading: boolean,
  trailing: boolean
): string {
  if (remstr === '') {
    return str;
  }
  let start = 0;
  let end = str.length;
  while (leading && str.startsWith(remstr, start) && start < end) {
    start += remstr.length;
  }
  while (
    trailing &&
    end - remstr.length >= start &&
    str.endsWith(remstr, end)
  ) {
    end -= remstr.length;
  }
  return str.slice(start, end);
}
export function ltrim(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `LTRIM(${result.name})`;
  result.type = 'string';
  if (!result.err && result.value !== null) {
    result.value = _trimString(String(result.value), ' ', true, false);
  }
  return result;
}
export function rtrim(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `RTRIM(${result.name})`;
  result.type = 'string';
  if (!result.err && result.value !== null) {
    result.value = _trimString(String(result.value), ' ', false, true);
  }
  return result;
}
export function reverse(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCountParse(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `REVERSE(${result.name})`;
  result.type = 'string';
  if (!result.err && result.value !== null) {
    result.value = String(result.value).split('').reverse().join('');
  }
  return result;
}
export function repeat(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCountParse(expr, 2);
  const arg1 = getValue(expr.args.value[0], state);
  const arg2 = getValue(expr.args.value[1], state);
  const err = arg1.err ?? arg2.err;
  let value;
  let type: EvaluationResult['type'];
  const name = `REPEAT(${arg1.name}, ${arg2.name})`;

  const rowDependent = dependsOnRow(expr.args.value[1]);
  if (!err && arg2.value === null) {
    value = null;
    type = 'text';
  } else if (!err && arg1.value === null) {
    value = null;
    type = rowDependent ? 'text' : 'string';
  } else if (!err) {
    const count = convertNum(arg2.value);
    const str = String(arg1.value);
    const rounded = count === null ? 0 : Math.round(count);
    const count_bytes = Math.max(rounded, 0);
    const result_bytes = Buffer.byteLength(str) * count_bytes;
    value = result_bytes > MAX_PACKET_BYTES ? null : str.repeat(count_bytes);
    // MySQL reserves 4 bytes per character and types a negative count on a non-empty string as BLOB.
    const negative_count = rounded < 0 && str.length > 0;
    const max_bytes = 4 * Array.from(str).length * count_bytes;
    type =
      rowDependent || negative_count || max_bytes > 65535 ? 'text' : 'string';
  } else {
    type = 'text';
  }
  return { err, name, value, type };
}
export function substring(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCountParse(expr, 2, 3);
  const arg1 = getValue(expr.args.value[0], state);
  const arg2 = getValue(expr.args.value[1], state);
  const hasThirdArg = expr.args.value[2] !== undefined;
  const arg3 = hasThirdArg ? getValue(expr.args.value[2], state) : null;
  const err = arg1.err ?? arg2.err ?? arg3?.err ?? null;
  let value;
  const name = hasThirdArg
    ? `SUBSTRING(${arg1.name}, ${arg2.name}, ${arg3?.name ?? ''})`
    : `SUBSTRING(${arg1.name}, ${arg2.name})`;

  if (
    !err &&
    (arg1.value === null ||
      arg2.value === null ||
      (hasThirdArg && arg3?.value === null))
  ) {
    value = null;
  } else if (!err) {
    const str = String(arg1.value);
    const pos = convertNum(arg2.value);
    const len = hasThirdArg ? convertNum(arg3?.value) : null;

    if (pos === null || (hasThirdArg && len === null)) {
      value = null;
    } else {
      const posInt = Math.round(pos);
      if (posInt === 0 || -posInt > str.length) {
        value = '';
      } else {
        const start = posInt < 0 ? str.length + posInt : posInt - 1;
        value =
          len !== null
            ? str.slice(start, Math.max(start, start + Math.round(len)))
            : str.slice(start);
      }
    }
  }
  return { err, name, value, type: 'string' };
}
export function replace(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCountParse(expr, 3);
  const arg1 = getValue(expr.args.value[0], state);
  const arg2 = getValue(expr.args.value[1], state);
  const arg3 = getValue(expr.args.value[2], state);
  const err = arg1.err ?? arg2.err ?? arg3.err ?? null;
  let value;
  const name = `REPLACE(${arg1.name}, ${arg2.name}, ${arg3.name})`;

  if (
    !err &&
    (arg1.value === null || arg2.value === null || arg3.value === null)
  ) {
    value = null;
  } else if (!err) {
    const str1 = convertString({
      value: arg1.value,
      decimals: arg1.decimals,
      timeZone: state.session.timeZone,
    });
    const str2 = convertString({
      value: arg2.value,
      decimals: arg2.decimals,
      timeZone: state.session.timeZone,
    });
    const str3 = convertString({
      value: arg3.value,
      decimals: arg3.decimals,
      timeZone: state.session.timeZone,
    });
    if (str2 === '') {
      value = str1;
    } else {
      value = str1?.replaceAll(str2 ?? '', str3 ?? '') ?? null;
    }
  }
  return { err, name, value, type: 'string' };
}
export function ascii(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCountParse(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `ASCII(${result.name})`;
  result.type = 'longlong';
  if (!result.err && result.value !== null) {
    const str = String(result.value);
    result.value = str.length > 0 ? str.charCodeAt(0) : 0;
  }
  return result;
}
export function ord(expr: Function, state: EvaluationState): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `ORD(${result.name})`;
  result.type = 'longlong';
  if (!result.err && result.value !== null) {
    const str = String(result.value);
    result.value = str.length > 0 ? str.codePointAt(0) : 0;
  }
  return result;
}
export function space(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 1);
  const result = getValue(expr.args.value[0], state);
  result.name = `SPACE(${result.name})`;
  const rowDependent = dependsOnRow(expr.args.value[0]);
  let rounded = 0;
  if (!result.err && result.value !== null) {
    const count = convertNum(result.value);
    rounded = count !== null && count > 0 ? Math.round(count) : 0;
    result.value = 4 * rounded > MAX_PACKET_BYTES ? null : ' '.repeat(rounded);
  }
  result.type = rowDependent || 4 * rounded > 65535 ? 'text' : 'string';
  return result;
}
export function concat_ws(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 2, Infinity);
  const sep_result = getValue(expr.args.value[0], state);
  if (sep_result.err || sep_result.value === null) {
    return {
      err: sep_result.err,
      value: null,
      type: 'string',
      name: 'CONCAT_WS()',
    };
  }
  const separator = String(sep_result.value);
  const parts: string[] = [];
  for (let i = 1; i < expr.args.value.length; i++) {
    const result = getValue(expr.args.value[i], state);
    if (result.err) {
      return {
        err: result.err,
        value: null,
        type: 'string',
        name: 'CONCAT_WS()',
      };
    }
    if (result.value !== null) {
      parts.push(String(result.value));
    }
  }
  return {
    err: null,
    value: parts.join(separator),
    type: 'string',
    name: 'CONCAT_WS()',
  };
}
export function lpad(expr: Function, state: EvaluationState): EvaluationResult {
  assertArgCount(expr, 3);
  const str_result = getValue(expr.args.value[0], state);
  const len_result = getValue(expr.args.value[1], state);
  const pad_result = getValue(expr.args.value[2], state);
  const err = str_result.err ?? len_result.err ?? pad_result.err ?? null;
  if (
    err ||
    str_result.value === null ||
    len_result.value === null ||
    pad_result.value === null
  ) {
    return { err, value: null, type: 'string' };
  }
  const str = String(str_result.value);
  const len = Math.round(convertNum(len_result.value) ?? 0);
  const pad = String(pad_result.value);
  if (len < 0) {
    return { err: null, value: null, type: 'text' };
  }
  if (len > MAX_STRING_BYTES) {
    return { err: null, value: null, type: 'string' };
  }
  if (pad.length === 0) {
    return { err: null, value: '', type: 'string' };
  }
  if (str.length >= len) {
    return { err: null, value: str.substring(0, len), type: 'string' };
  }
  const padLen = len - str.length;
  const fullPads = Math.floor(padLen / pad.length);
  const remainder = padLen % pad.length;
  return {
    err: null,
    value: pad.repeat(fullPads) + pad.substring(0, remainder) + str,
    type: 'string',
  };
}
export function rpad(expr: Function, state: EvaluationState): EvaluationResult {
  assertArgCount(expr, 3);
  const str_result = getValue(expr.args.value[0], state);
  const len_result = getValue(expr.args.value[1], state);
  const pad_result = getValue(expr.args.value[2], state);
  const err = str_result.err ?? len_result.err ?? pad_result.err ?? null;
  if (
    err ||
    str_result.value === null ||
    len_result.value === null ||
    pad_result.value === null
  ) {
    return { err, value: null, type: 'string' };
  }
  const str = String(str_result.value);
  const len = Math.round(convertNum(len_result.value) ?? 0);
  const pad = String(pad_result.value);
  if (len < 0) {
    return { err: null, value: null, type: 'text' };
  }
  if (len > MAX_STRING_BYTES) {
    return { err: null, value: null, type: 'string' };
  }
  if (pad.length === 0) {
    return { err: null, value: '', type: 'string' };
  }
  if (str.length >= len) {
    return { err: null, value: str.substring(0, len), type: 'string' };
  }
  const padLen = len - str.length;
  const fullPads = Math.floor(padLen / pad.length);
  const remainder = padLen % pad.length;
  return {
    err: null,
    value: str + pad.repeat(fullPads) + pad.substring(0, remainder),
    type: 'string',
  };
}
function foldChar(ch: string, caseInsensitive: boolean): string {
  const folded = ch.toUpperCase();
  return caseInsensitive && Array.from(folded).length === 1 ? folded : ch;
}
function findCodePoints(
  haystack: string,
  needle: string,
  start: number,
  caseInsensitive: boolean
): number {
  const hay = Array.from(haystack, (ch) => foldChar(ch, caseInsensitive));
  const target = Array.from(needle, (ch) => foldChar(ch, caseInsensitive));
  for (let i = start - 1; i + target.length <= hay.length; i++) {
    if (target.every((ch, j) => ch === hay[i + j])) {
      return i + 1;
    }
  }
  return 0;
}
export function locate(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 2, 3);
  const substr_result = getValue(expr.args.value[0], state);
  const str_result = getValue(expr.args.value[1], state);
  const pos_result = getValue(expr.args.value[2], state);
  const err = substr_result.err ?? str_result.err ?? pos_result.err ?? null;
  if (err || substr_result.value === null || str_result.value === null) {
    return { err, value: null, type: 'longlong' };
  }
  const substr =
    convertString({
      value: substr_result.value,
      decimals: substr_result.decimals,
      timeZone: state.session.timeZone,
    }) ?? '';
  const str =
    convertString({
      value: str_result.value,
      decimals: str_result.decimals,
      timeZone: state.session.timeZone,
    }) ?? '';
  const pos = pos_result.value === undefined ? 1 : convertNum(pos_result.value);
  if (pos === null) {
    return { err: null, value: null, type: 'longlong' };
  }
  const posInt = Math.round(pos);
  if (posInt < 1) {
    return { err: null, value: 0, type: 'longlong' };
  }
  const caseInsensitive = isCaseInsensitive(
    getExprCollation(expr.args.value[1], state)
  );
  const index = findCodePoints(str, substr, posInt, caseInsensitive);
  return { err: null, value: index, type: 'longlong' };
}
export function instr(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 2);
  const str_result = getValue(expr.args.value[0], state);
  const substr_result = getValue(expr.args.value[1], state);
  const err = str_result.err ?? substr_result.err ?? null;
  if (err || str_result.value === null || substr_result.value === null) {
    return { err, value: null, type: 'longlong' };
  }
  const str = String(str_result.value);
  const substr = String(substr_result.value);
  const caseInsensitive = isCaseInsensitive(
    getExprCollation(expr.args.value[0], state)
  );
  const index = findCodePoints(str, substr, 1, caseInsensitive);
  return { err: null, value: index, type: 'longlong' };
}
export function strcmp(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 2);
  const str1_result = getValue(expr.args.value[0], state);
  const str2_result = getValue(expr.args.value[1], state);
  const err = str1_result.err ?? str2_result.err ?? null;
  if (err || str1_result.value === null || str2_result.value === null) {
    return { err, value: null, type: 'longlong' };
  }
  const str1 =
    convertString({
      value: str1_result.value,
      decimals: str1_result.decimals,
      timeZone: state.session.timeZone,
    }) ?? '';
  const str2 =
    convertString({
      value: str2_result.value,
      decimals: str2_result.decimals,
      timeZone: state.session.timeZone,
    }) ?? '';

  if (str1 < str2) {
    return { err: null, value: -1, type: 'longlong' };
  } else if (str1 > str2) {
    return { err: null, value: 1, type: 'longlong' };
  } else {
    return { err: null, value: 0, type: 'longlong' };
  }
}

export function substring_index(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 3);
  const str_result = getValue(expr.args.value[0], state);
  const delim_result = getValue(expr.args.value[1], state);
  const count_result = getValue(expr.args.value[2], state);

  const err = str_result.err ?? delim_result.err ?? count_result.err ?? null;
  if (err) {
    return { err, value: null, type: 'string' };
  }

  let value = null;
  if (
    str_result.value !== null &&
    delim_result.value !== null &&
    count_result.value !== null
  ) {
    const str =
      convertString({
        value: str_result.value,
        decimals: str_result.decimals,
        timeZone: state.session.timeZone,
      }) ?? '';
    const delim =
      convertString({
        value: delim_result.value,
        decimals: delim_result.decimals,
        timeZone: state.session.timeZone,
      }) ?? '';
    const count = Math.round(convertNum(count_result.value) ?? 0);

    if (count === 0 || delim === '') {
      value = '';
    } else if (count > 0) {
      const parts = str.split(delim);
      value = parts.slice(0, count).join(delim);
    } else {
      const parts = str.split(delim);
      value = parts.slice(count).join(delim);
    }
  }

  return { err: null, value, type: 'string' };
}

export function insert_func(
  expr: Function,
  state: EvaluationState
): EvaluationResult {
  assertArgCount(expr, 4);
  const str_result = getValue(expr.args.value[0], state);
  const pos_result = getValue(expr.args.value[1], state);
  const len_result = getValue(expr.args.value[2], state);
  const newstr_result = getValue(expr.args.value[3], state);

  const err =
    str_result.err ??
    pos_result.err ??
    len_result.err ??
    newstr_result.err ??
    null;
  if (err) {
    return { err, value: null, type: 'string' };
  }

  let value = null;
  if (
    str_result.value !== null &&
    pos_result.value !== null &&
    len_result.value !== null &&
    newstr_result.value !== null
  ) {
    const str = String(str_result.value);
    const pos = Math.round(convertNum(pos_result.value) ?? 0);
    const len = Math.round(convertNum(len_result.value) ?? 0);
    const newstr = String(newstr_result.value);

    if (pos < 1 || pos > str.length) {
      value = str;
    } else {
      const start = pos - 1;
      value = str.substring(0, start) + newstr + str.substring(start + len);
    }
  }

  return { err, value, type: 'string' };
}
