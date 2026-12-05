import { SQLError } from '../../error';
import { getExprMysqlType } from '../expression/mysql_type';
import { compileAsync } from '../expression/value';
import { mysqlStringToValueType } from '../types/value_type';

import type { CellValue } from '../engine';
import type { EvaluationState } from '../expression';
import type { SourceRow } from '../handler_types';

const EMPTY_ROW: SourceRow = { source: new Map(), group: null, result: null };

export async function evaluateCell(
  expr: unknown,
  state: EvaluationState,
  row: SourceRow = EMPTY_ROW
): Promise<CellValue> {
  const compiled = compileAsync(expr, state);
  const value =
    compiled.kind === 'static'
      ? compiled.value
      : compiled.kind === 'row'
        ? compiled.func(state, row)
        : await compiled.func(state, row);
  const info = getExprMysqlType(expr, state);
  return {
    value: value ?? null,
    type: info ? mysqlStringToValueType(info.type) : 'null',
  };
}

export function staticCell(
  expr: unknown,
  state: EvaluationState
): CellValue | null {
  try {
    const result = compileAsync(expr, state);
    const info = getExprMysqlType(expr, state);
    return result.kind === 'static'
      ? {
          value: result.value,
          type: info ? mysqlStringToValueType(info.type) : 'null',
        }
      : null;
  } catch (err) {
    if (err instanceof SQLError) {
      return null;
    }
    throw err;
  }
}
