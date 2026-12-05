import { SQLError } from '../../../error';
import {
  convertBigInt,
  convertNum,
  roundDecimalText,
} from '../../helpers/sql_conversion';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { SourceRow } from '../../handler_types';
import type { AccumulatorFactory, EvaluationState } from '../evaluate';
import type { AggregateFunction, CompileState } from './types';
import type { AggrFunc } from 'node-sql-parser/build/mysql';

function sum(expr: AggrFunc, state: CompileState): AccumulatorFactory {
  if (expr.args.distinct || expr.args.orderby) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const info = getExprMysqlType(expr, state);
  if (!info) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const arg = getValue(expr.args.expr, state);
  if (getExprMysqlType(expr.args.expr, state)?.type === 'BIGINT') {
    const constantInt = arg.kind === 'static' ? convertBigInt(arg.value) : null;
    const readInt: (
      runState: EvaluationState,
      row: SourceRow
    ) => bigint | null =
      arg.kind === 'static'
        ? () => constantInt
        : (runState, row) => convertBigInt(arg.func(runState, row));
    return () => {
      let total = 0n;
      let count = 0;
      return {
        add(runState, row) {
          const value = readInt(runState, row);
          if (value !== null) {
            total += value;
            count++;
          }
        },
        result() {
          return count === 0 ? null : Number(total);
        },
      };
    };
  }
  const scale = info.type === 'DECIMAL' ? info.scale : undefined;
  const constant = arg.kind === 'static' ? convertNum(arg.value) : null;
  const readArg: (runState: EvaluationState, row: SourceRow) => number | null =
    arg.kind === 'static'
      ? () => constant
      : (runState, row) => convertNum(arg.func(runState, row));
  return () => {
    let total = 0;
    let count = 0;
    return {
      add(runState, row) {
        const value = readArg(runState, row);
        if (value !== null) {
          total += value;
          count++;
        }
      },
      result() {
        if (count === 0) {
          return null;
        }
        return scale === undefined ? total : roundDecimalText(total, scale);
      },
    };
  };
}

export const AggregateFunctions: Record<string, AggregateFunction> = { sum };
