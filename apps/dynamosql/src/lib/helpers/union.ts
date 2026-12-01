import { MAX_LONGBLOB_BYTES } from '../../constants/mysql_type';
import { SQLError } from '../../error';
import { Types } from '../../types';
import { unionType, unionValue } from '../expression/func_comp';
import { getExprMysqlType } from '../expression/mysql_type';
import {
  mysqlStringToValueType,
  valueTypeToMysqlType,
} from '../types/value_type';

import { isColumnRef } from './ast_helper';
import { createConvertKeyNullable } from './convert_key_nullable';
import { createHashDistinctMakeKey } from './hash_distinct_index';
import { getKeyTypes } from './key_type_convert';
import { mergeTypes } from './merge_types';
import { columnDefs, dedupRows, makeLimit } from './row_pipeline';
import { sort } from './sort';
import { convertDateTime } from './sql_conversion';

import type { ColumnDef } from '../engine';
import type { SourceRow, SourceRowResult } from '../handler_types';
import type { InternalQueryParams, IterQueryResults } from '../select_handler';
import type { MysqlType, ValueType } from '../types/value_type';
import type { OrderBy, Select } from 'node-sql-parser/build/mysql';

const MAX_UNION_VARCHAR_BYTES = 2048;
const BLOB_TEXT_TYPES: ReadonlySet<MysqlType> = new Set<MysqlType>([
  'TINYTEXT',
  'TEXT',
  'MEDIUMTEXT',
  'LONGTEXT',
  'JSON',
]);

const RUNTIME_UNION_TYPE: Partial<Record<ValueType, ValueType>> = {
  long: 'longlong',
  char: 'string',
};

export async function iterUnion(
  params: InternalQueryParams & { ast: Select },
  runQuery: (params: InternalQueryParams) => Promise<IterQueryResults>
): Promise<IterQueryResults> {
  const { ast } = params;
  const branches: Select[] = [];
  const setOps: string[] = [];
  for (let node: Select | undefined = ast; node; node = node._next) {
    branches.push(node);
    if (node._next) {
      setOps.push(node.set_op ?? 'union');
    }
  }
  const isParenthesized = ast.parentheses_symbol === true;
  const last = branches.length - 1;
  const lastBranch = branches[last];
  const orderby = isParenthesized ? ast._orderby : lastBranch?.orderby;
  const limit = isParenthesized ? ast._limit : lastBranch?.limit;

  const results: IterQueryResults[] = [];
  for (const [index, branch] of branches.entries()) {
    const ownsOuterClauses = index === last && !isParenthesized;
    const branchAst: Select = {
      ...branch,
      _next: undefined,
      set_op: undefined,
      _orderby: undefined,
      _limit: undefined,
      orderby: ownsOuterClauses ? null : branch.orderby,
      limit: ownsOuterClauses ? null : branch.limit,
    };
    results.push(await runQuery({ ...params, ast: branchAst }));
  }
  const [first, ...others] = results;
  if (!first) {
    throw new SQLError('ER_WRONG_NUMBER_OF_COLUMNS_IN_SELECT');
  }
  for (const other of others) {
    if (other.queryColumns.length !== first.queryColumns.length) {
      throw new SQLError('ER_WRONG_NUMBER_OF_COLUMNS_IN_SELECT');
    }
  }

  const unionColumns: ColumnDef[] = first.queryColumns.map((column, index) => {
    const defs = results.flatMap((result) => {
      const branchColumn = result.queryColumns[index];
      const isNull =
        !branchColumn ||
        ('type' in branchColumn.expr && branchColumn.expr.type === 'null');
      return isNull ? [] : columnDefs([branchColumn], result.state);
    });
    const scales = defs.map((def) => def.scale ?? 0);
    const maxScale = Math.max(0, ...scales);
    const hasDecimal = defs.some((def) => def.mysqlType === 'DECIMAL');
    const intDigits = Math.max(
      0,
      ...defs.map((def) =>
        def.mysqlType === 'DECIMAL'
          ? (def.precision ?? 0) - (def.scale ?? 0)
          : (def.length ?? 0) - 1
      )
    );
    const textWidth = Math.max(
      0,
      ...defs.map((def) => {
        if (def.mysqlType === 'DECIMAL') {
          return (def.precision ?? 0) + 1 + ((def.scale ?? 0) > 0 ? 1 : 0);
        }
        if (def.mysqlType === 'DATETIME') {
          return 19 + ((def.scale ?? 0) > 0 ? (def.scale ?? 0) + 1 : 0);
        }
        if (def.mysqlType === 'DATE') {
          return 10;
        }
        return def.mysqlType === 'VARCHAR' || def.mysqlType === 'CHAR'
          ? Math.round((def.length ?? 0) / 4)
          : (def.length ?? 0);
      })
    );
    const type = unionType(
      defs.map((def) => ({
        type: RUNTIME_UNION_TYPE[def.type] ?? def.type,
        value: null,
        err: null,
      }))
    ).type;
    const textBytes = defs.map((def) =>
      BLOB_TEXT_TYPES.has(def.mysqlType)
        ? (def.length ?? MAX_LONGBLOB_BYTES)
        : def.mysqlType === 'VARCHAR' || def.mysqlType === 'CHAR'
          ? (def.length ?? 0)
          : 0
    );
    const maxTextBytes = Math.max(0, ...textBytes);
    if (
      (type === 'string' || type === 'text') &&
      maxTextBytes > MAX_UNION_VARCHAR_BYTES
    ) {
      column.result.computedTextWire = Types.BLOB;
      column.result.length = maxTextBytes;
    }
    return {
      name: column.result.name ?? '',
      type,
      mysqlType:
        type === 'longlong' &&
        defs.some((def) => (def.wireType ?? def.mysqlType) === 'BIGINT')
          ? 'BIGINT'
          : (defs[0]?.mysqlType ?? 'VARCHAR'),
      precision: hasDecimal ? intDigits + maxScale : undefined,
      length: type === 'string' || !hasDecimal ? textWidth : undefined,
      scale: defs.some((def) => def.scale !== undefined) ? maxScale : undefined,
      fsp: Math.max(0, ...defs.map((def) => def.scale ?? 0)),
      collation: defs.find((def) => def.collation)?.collation,
    };
  });
  for (const [index, column] of first.queryColumns.entries()) {
    const branchInfos = results.map((result) => {
      const branchColumn = result.queryColumns[index];
      const info = branchColumn
        ? getExprMysqlType(branchColumn.expr, result.state)
        : null;
      return info
        ? { ...info, type: info.wireType ?? info.type, wireType: undefined }
        : null;
    });
    const merged = mergeTypes(branchInfos, true);
    column.result.wireType = undefined;
    column.result.unionType = merged
      ? {
          ...merged,
          nullable: branchInfos.some((info) => info?.nullable !== false),
        }
      : undefined;
    if (unionColumns[index]?.mysqlType === 'BIGINT') {
      column.result.mysqlType = 'BIGINT';
    }
  }
  const keyTypes = getKeyTypes(unionColumns);
  const convertKey = createConvertKeyNullable(unionColumns, keyTypes);
  const makeKey = createHashDistinctMakeKey(keyTypes);

  const branchIters = results.map((result) =>
    (async function* () {
      for await (const batch of result.resultIter) {
        for (const row of batch) {
          for (const [index, cell] of row.result.entries()) {
            const type = unionColumns[index]?.type;
            if (
              type &&
              type !== 'null' &&
              type !== 'json' &&
              cell.type !== type
            ) {
              const value =
                type === 'datetime'
                  ? convertDateTime({
                      value: cell.value,
                      decimals: unionColumns[index]?.fsp,
                      timeZone: result.state.session.timeZone,
                    })
                  : cell.value;
              row.result[index] = {
                ...cell,
                type,
                value: unionValue(value, type),
              };
            }
          }
        }
        yield batch;
      }
    })()
  );
  let dedupCount = 0;
  for (const [index, op] of setOps.entries()) {
    if (op === 'union' || op === 'union distinct') {
      dedupCount = index + 2;
    }
  }
  async function* concatIters(
    iters: AsyncIterable<SourceRow[]>[]
  ): AsyncIterable<SourceRow[]> {
    for (const iter of iters) {
      yield* iter;
    }
  }
  let resultIter: AsyncIterable<SourceRow[]> = concatIters(
    branchIters.slice(0, dedupCount)
  );
  if (dedupCount > 1) {
    resultIter = dedupRows(resultIter, (row) =>
      makeKey(convertKey(row.result ?? []))
    );
  }
  resultIter = concatIters([resultIter, ...branchIters.slice(dedupCount)]);
  if (orderby) {
    const positional = orderby.map((order): OrderBy => {
      const { expr } = order;
      if (
        'type' in expr &&
        expr.type === 'number' &&
        typeof expr.value === 'number' &&
        (expr.value < 1 || expr.value > first.queryColumns.length)
      ) {
        throw new SQLError({
          err: 'column_not_found',
          args: [`${expr.value}' in 'order clause`],
        });
      }
      if (!isColumnRef(expr) || typeof expr.column !== 'string') {
        return order;
      }
      const name = expr.column.toLowerCase();
      const index = first.queryColumns.findIndex((column) => {
        const columnName =
          column.as ??
          column.result.name ??
          (isColumnRef(column.expr) ? column.expr.column : undefined);
        return (
          typeof columnName === 'string' && columnName.toLowerCase() === name
        );
      });
      if (index < 0) {
        throw new SQLError({
          err: 'column_not_found',
          args: [`${expr.column}' in 'order clause`],
        });
      }
      return { ...order, expr: { type: 'number', value: index + 1 } };
    });
    resultIter = sort({
      iter: resultIter,
      orderby: positional,
      queryColumns: first.queryColumns,
      state: first.state,
    });
  }
  if (limit) {
    resultIter = makeLimit(resultIter, limit);
  }
  const outIter = (async function* () {
    for await (const batch of resultIter) {
      for (const [index, column] of first.queryColumns.entries()) {
        const type = unionColumns[index]?.type ?? 'null';
        column.result.type = type === 'null' ? 'string' : type;
        const merged = unionColumns[index];
        if (
          merged?.length !== undefined &&
          column.result.computedTextWire !== Types.BLOB
        ) {
          column.result.length = merged.length;
        }
        if (merged?.fsp !== undefined) {
          column.result.fsp = merged.fsp;
        }
        if (merged?.precision !== undefined) {
          column.result.precision = merged.precision;
          column.result.scale = merged.scale;
          column.result.mysqlType = 'DECIMAL';
        }
        if (merged?.mysqlType === 'BIGINT') {
          column.result.mysqlType = 'BIGINT';
        }
        const declared = column.result.mysqlType;
        const declaredType = declared
          ? mysqlStringToValueType(declared)
          : undefined;
        if (
          declaredType &&
          (RUNTIME_UNION_TYPE[declaredType] ?? declaredType) !==
            column.result.type
        ) {
          column.result.mysqlType = valueTypeToMysqlType(column.result.type);
        }
        if (batch.some((row) => row.result?.[index]?.value === null)) {
          column.result.nullable = true;
        }
      }
      yield batch as SourceRowResult[];
    }
  })();
  return {
    resultIter: outIter,
    queryColumns: first.queryColumns,
    columnRefMap: first.columnRefMap,
    state: first.state,
  };
}
