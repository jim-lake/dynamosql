import { SQLError } from '../../../error';
import {
  convertBigInt,
  convertNum,
  roundDecimalText,
} from '../../helpers/sql_conversion';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { GetValueResult } from '../evaluate';
import type { CompileState, OperatorHandler } from './types';
import type { Binary } from 'node-sql-parser/build/mysql';

const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;
const UINT64_MAX = 2n ** 64n - 1n;

type Num = bigint | number;

function plus(expr: Binary, state: CompileState): GetValueResult {
  const info = getExprMysqlType(expr, state);
  if (!info) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  let convert: (value: unknown) => Num | null;
  let add: (a: Num, b: Num) => Num;
  if (info.type === 'BIGINT') {
    const min = info.unsigned ? 0n : INT64_MIN;
    const max = info.unsigned ? UINT64_MAX : INT64_MAX;
    convert = convertBigInt;
    add = (a, b) => {
      const sum = (a as bigint) + (b as bigint);
      if (sum < min || sum > max) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return sum;
    };
  } else {
    const scale = info.type === 'DECIMAL' ? info.scale : undefined;
    convert = convertNum;
    add = (a, b) => {
      const sum = (a as number) + (b as number);
      if (!Number.isFinite(sum)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return scale === undefined ? sum : roundDecimalText(sum, scale);
    };
  }

  const left = getValue(expr.left, state);
  const right = getValue(expr.right, state);
  if (left.kind === 'static') {
    const a = convert(left.value);
    if (a === null) {
      return { kind: 'static', value: null };
    }
    if (right.kind === 'static') {
      const b = convert(right.value);
      if (b === null) {
        return { kind: 'static', value: null };
      }
      try {
        return { kind: 'static', value: add(a, b) };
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
    return {
      kind: 'row',
      func: (runState, row) => {
        const b = convert(right.func(runState, row));
        return b === null ? null : add(a, b);
      },
    };
  }
  if (right.kind === 'static') {
    const b = convert(right.value);
    if (b === null) {
      return { kind: 'static', value: null };
    }
    return {
      kind: 'row',
      func: (runState, row) => {
        const a = convert(left.func(runState, row));
        return a === null ? null : add(a, b);
      },
    };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const a = convert(left.func(runState, row));
      const b = convert(right.func(runState, row));
      return a === null || b === null ? null : add(a, b);
    },
  };
}

export const OperatorHandlers: Record<string, OperatorHandler> = { '+': plus };
