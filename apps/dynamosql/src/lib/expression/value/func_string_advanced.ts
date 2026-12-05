import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import { stringCompare } from '../../helpers/collation';
import { convertNum, roundDecimalText } from '../../helpers/sql_conversion';
import { getExprCollation } from '../collation';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { GetValueResult, RowFunc } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

const INT64_MIN = -(2n ** 63n);
const UINT64_MAX = 2n ** 64n - 1n;
const MAX_FORMAT_DECIMALS = 30;

function clampBits(value: unknown): bigint {
  const num = Math.round(convertNum(value) ?? 0);
  if (num >= 2 ** 64) {
    return UINT64_MAX;
  }
  if (num < -(2 ** 63)) {
    return INT64_MIN;
  }
  return BigInt(num);
}

function compileOperands(
  expr: FunctionExpr,
  state: CompileState,
  compute: (values: unknown[]) => unknown
): GetValueResult {
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const operands = (expr.args?.value ?? []).map((arg) => getValue(arg, state));
  const staticValues = operands.flatMap((operand) =>
    operand.kind === 'static' ? [operand.value] : []
  );
  if (staticValues.length === operands.length) {
    try {
      return { kind: 'static', value: compute(staticValues) };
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
  const readers = operands.map((operand): RowFunc => {
    if (operand.kind === 'static') {
      const { value } = operand;
      return () => value;
    }
    return operand.func;
  });
  return {
    kind: 'row',
    func: (runState, row) =>
      compute(readers.map((read) => read(runState, row))),
  };
}

function findInSetHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2);
  const collation = getExprCollation(expr.args.value, state);
  return compileOperands(expr, state, ([search, list]) => {
    if (search === null || list === null) {
      return null;
    }
    const needle = String(search);
    const index = String(list)
      .split(',')
      .findIndex((item) => stringCompare(needle, item, collation) === 0);
    return BigInt(index + 1);
  });
}

function makeSetHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2, Infinity);
  return compileOperands(expr, state, ([bitsValue, ...elements]) => {
    if (bitsValue === null) {
      return null;
    }
    const bits = BigInt.asUintN(64, clampBits(bitsValue));
    const parts: string[] = [];
    elements.forEach((element, index) => {
      if (element !== null && ((bits >> BigInt(index)) & 1n) === 1n) {
        parts.push(String(element));
      }
    });
    return parts.join(',');
  });
}

function exportSetHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 3, 5);
  return compileOperands(
    expr,
    state,
    ([bitsValue, onValue, offValue, separator = ',', bitCount = 64]) => {
      if (
        bitsValue === null ||
        onValue === null ||
        offValue === null ||
        separator === null ||
        bitCount === null
      ) {
        return null;
      }
      const bits = BigInt.asUintN(64, clampBits(bitsValue));
      const count = Math.round(convertNum(bitCount) ?? 0);
      const exported = count < 0 ? 64 : Math.min(count, 64);
      const parts: string[] = [];
      for (let i = 0; i < exported; i++) {
        const isSet = ((bits >> BigInt(i)) & 1n) === 1n;
        parts.push(String(isSet ? onValue : offValue));
      }
      return parts.join(String(separator));
    }
  );
}

function formatHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2, 3);
  if (expr.args.value.length === 3) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  return compileOperands(expr, state, ([numValue, decimalsValue]) => {
    if (numValue === null || decimalsValue === null) {
      return null;
    }
    const decimals = Math.min(
      MAX_FORMAT_DECIMALS,
      Math.max(0, Math.round(convertNum(decimalsValue) ?? 0))
    );
    const rounded = roundDecimalText(convertNum(numValue) ?? 0, decimals);
    const [integerPart = '', fraction] = rounded.toFixed(decimals).split('.');
    const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return fraction === undefined ? grouped : `${grouped}.${fraction}`;
  });
}

function charHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1, Infinity);
  return compileOperands(expr, state, (values) => {
    const parts: Buffer[] = [];
    for (const value of values) {
      if (value !== null) {
        const bytes = Buffer.alloc(4);
        bytes.writeUInt32BE(Number(BigInt.asUintN(32, clampBits(value))));
        const first = bytes.findIndex((byte) => byte !== 0);
        parts.push(first === -1 ? bytes.subarray(3) : bytes.subarray(first));
      }
    }
    return Buffer.concat(parts);
  });
}

export const StringAdvancedFunctions: Record<string, FunctionHandler> = {
  find_in_set: findInSetHandler,
  make_set: makeSetHandler,
  export_set: exportSetHandler,
  format: formatHandler,
  char: charHandler,
};
