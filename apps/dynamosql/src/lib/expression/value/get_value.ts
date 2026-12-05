import { toBigInt } from '@/tools/safe_convert';

import { SQLError } from '../../../error';
import { getFunctionName } from '../../helpers/ast_helper';
import { unescapeLiteral } from '../evaluate';
import { getExprMysqlType } from '../mysql_type';

import { AggregateFunctions } from './aggregates';
import { isWindowOver } from './frame';
import { FunctionHandlers } from './functions';
import { OperatorHandlers } from './operators';
import { compileWindow } from './windows';

import type { SourceRow } from '../../handler_types';
import type { EvaluationState, GetValueResult } from '../evaluate';
import type { AsyncOperand, CompileState, SyncGetValueResult } from './types';
import type {
  AggrFunc,
  Binary,
  ColumnRefItem,
  Function as FunctionExpr,
} from 'node-sql-parser/build/mysql';

async function resolveOperands(
  operands: AsyncOperand[],
  state: EvaluationState,
  row: SourceRow
): Promise<void> {
  const values: unknown[] = [];
  for (const operand of operands) {
    values.push(await operand.func(state, row));
  }
  operands.forEach((operand, index) => {
    operand.slot.value = values[index];
  });
}

export function feedAccumulator<
  T extends { add(state: EvaluationState, row: SourceRow): void },
>(
  operands: AsyncOperand[]
): (
  accumulator: T,
  state: EvaluationState,
  row: SourceRow
) => void | Promise<void> {
  if (operands.length === 0) {
    return (accumulator, state, row) => {
      accumulator.add(state, row);
    };
  }
  return async (accumulator, state, row) => {
    await resolveOperands(operands, state, row);
    accumulator.add(state, row);
  };
}

export function compileAsync(
  expr: unknown,
  state: EvaluationState
): GetValueResult {
  return getValueAsync(expr, { ...state, operands: [], scope: null });
}

function compileNode(expr: unknown, state: CompileState): GetValueResult {
  if (typeof expr !== 'object' || expr === null || !('type' in expr)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  switch (expr.type) {
    case 'null':
      return { kind: 'static', value: null };
    case 'bool':
      return { kind: 'static', value: 'value' in expr && expr.value ? 1 : 0 };
    case 'single_quote_string':
    case 'double_quote_string': {
      const quote = expr.type === 'single_quote_string' ? "'" : '"';
      return {
        kind: 'static',
        value: unescapeLiteral(
          String('value' in expr ? expr.value : ''),
          quote
        ),
      };
    }
    case 'bigint': {
      const value = toBigInt('value' in expr ? expr.value : null);
      if (value === null) {
        throw new SQLError({
          err: 'ER_ILLEGAL_VALUE_FOR_TYPE',
          args: ['value' in expr ? expr.value : null],
        });
      }
      return { kind: 'static', value };
    }
    case 'number': {
      const info = getExprMysqlType(expr, state);
      if (!info || !('value' in expr)) {
        throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
      }
      return {
        kind: 'static',
        value:
          info.type === 'BIGINT'
            ? BigInt(String(expr.value))
            : Number(expr.value),
      };
    }
    case 'column_ref': {
      const column = expr as ColumnRefItem;
      const name = String(column.column);
      const refInfo = state.columnRefMap?.get(column);
      const resultIndex = refInfo?.resultIndex;
      if (resultIndex !== undefined && resultIndex >= 0) {
        return {
          kind: 'row',
          func: (_state, row) => row.result?.[resultIndex] ?? null,
        };
      }
      const info = getExprMysqlType(column, state);
      const from = refInfo?.from;
      if (!info || !from) {
        throw new SQLError({ err: 'column_not_found', args: [name] });
      }
      const columnName =
        state.tableInfoMap?.get(from)?.isCaseSensitive === false
          ? name.toLowerCase()
          : name;
      if (info.type === 'BIGINT') {
        return {
          kind: 'row',
          func: (_state, row) => {
            const value = row.source.get(from)?.[columnName]?.value;
            return typeof value === 'number' ? BigInt(value) : (value ?? null);
          },
        };
      }
      return {
        kind: 'row',
        func: (_state, row) =>
          row.source.get(from)?.[columnName]?.value ?? null,
      };
    }
    case 'function': {
      const func = expr as FunctionExpr;
      if (isWindowOver((func as { over?: unknown }).over)) {
        return compileWindow(func, state);
      }
      const handler =
        FunctionHandlers[getFunctionName(func.name).toLowerCase()];
      if (!handler) {
        throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
      }
      return handler(func, state);
    }
    case 'binary_expr': {
      const binary = expr as Binary;
      const handler = OperatorHandlers[binary.operator.toUpperCase()];
      if (!handler) {
        throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
      }
      return handler(binary, state);
    }
    case 'aggr_func': {
      const aggr = expr as AggrFunc;
      if (isWindowOver((aggr as { over?: unknown }).over)) {
        return compileWindow(aggr, state);
      }
      const { aggregates } = state;
      if (!aggregates || state.scope === 'aggregate') {
        throw new SQLError({ err: 'ER_INVALID_GROUP_FUNC_USE' });
      }
      const compile = AggregateFunctions[aggr.name.toLowerCase()];
      if (!compile) {
        throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
      }
      const inner: CompileState = {
        ...state,
        operands: [],
        scope: 'aggregate',
      };
      const create = compile(aggr, inner);
      const slot = aggregates.length;
      aggregates.push({
        node: aggr,
        create,
        add: feedAccumulator(inner.operands),
      });
      return { kind: 'row', func: (_state, row) => row.aggValues?.[slot] };
    }
    default:
      throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
}

export function getValueAsync(
  expr: unknown,
  state: CompileState
): GetValueResult {
  const outerOperands = state.operands;
  state.operands = [];
  const result = compileNode(expr, state);
  const operands = state.operands;
  state.operands = outerOperands;
  if (operands.length === 0) {
    return result;
  }
  if (result.kind === 'static') {
    const { value } = result;
    return {
      kind: 'async',
      func: async (runState, row) => {
        await resolveOperands(operands, runState, row);
        return value;
      },
    };
  }
  const { func } = result;
  return {
    kind: 'async',
    func: async (runState, row) => {
      await resolveOperands(operands, runState, row);
      return func(runState, row);
    },
  };
}

export function getValue(
  expr: unknown,
  state: CompileState
): SyncGetValueResult {
  const result = getValueAsync(expr, state);
  if (result.kind !== 'async') {
    return result;
  }
  const slot: { value: unknown } = { value: undefined };
  state.operands.push({ func: result.func, slot });
  return { kind: 'row', func: () => slot.value };
}
