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
  if (
    !info ||
    ['DATE', 'DATETIME', 'TIME', 'TIMESTAMP'].includes(info.type) ||
    ('type' in expr.right && expr.right.type === 'interval')
  ) {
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

function minus(expr: Binary, state: CompileState): GetValueResult {
  const info = getExprMysqlType(expr, state);
  if (
    !info ||
    ['DATE', 'DATETIME', 'TIME', 'TIMESTAMP'].includes(info.type) ||
    ('type' in expr.right && expr.right.type === 'interval')
  ) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  let convert: (value: unknown) => Num | null;
  let subtract: (a: Num, b: Num) => Num;
  if (info.type === 'BIGINT') {
    const min = info.unsigned ? 0n : INT64_MIN;
    const max = info.unsigned ? UINT64_MAX : INT64_MAX;
    convert = convertBigInt;
    subtract = (a, b) => {
      const difference = (a as bigint) - (b as bigint);
      if (difference < min || difference > max) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return difference;
    };
  } else {
    const scale = info.type === 'DECIMAL' ? info.scale : undefined;
    convert = convertNum;
    subtract = (a, b) => {
      const difference = (a as number) - (b as number);
      if (!Number.isFinite(difference)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return scale === undefined
        ? difference
        : roundDecimalText(difference, scale);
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
        return { kind: 'static', value: subtract(a, b) };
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
        return b === null ? null : subtract(a, b);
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
        return a === null ? null : subtract(a, b);
      },
    };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const a = convert(left.func(runState, row));
      const b = convert(right.func(runState, row));
      return a === null || b === null ? null : subtract(a, b);
    },
  };
}

function multiply(expr: Binary, state: CompileState): GetValueResult {
  const info = getExprMysqlType(expr, state);
  if (
    !info ||
    ['DATE', 'DATETIME', 'TIME', 'TIMESTAMP'].includes(info.type) ||
    ('type' in expr.right && expr.right.type === 'interval')
  ) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  let convert: (value: unknown) => Num | null;
  let times: (a: Num, b: Num) => Num;
  if (info.type === 'BIGINT') {
    const min = info.unsigned ? 0n : INT64_MIN;
    const max = info.unsigned ? UINT64_MAX : INT64_MAX;
    convert = convertBigInt;
    times = (a, b) => {
      const product = (a as bigint) * (b as bigint);
      if (product < min || product > max) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return product;
    };
  } else {
    const scale = info.type === 'DECIMAL' ? info.scale : undefined;
    convert = convertNum;
    times = (a, b) => {
      const product = (a as number) * (b as number);
      if (!Number.isFinite(product)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return scale === undefined ? product : roundDecimalText(product, scale);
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
        return { kind: 'static', value: times(a, b) };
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
        return b === null ? null : times(a, b);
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
        return a === null ? null : times(a, b);
      },
    };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const a = convert(left.func(runState, row));
      const b = convert(right.func(runState, row));
      return a === null || b === null ? null : times(a, b);
    },
  };
}

function divide(expr: Binary, state: CompileState): GetValueResult {
  const info = getExprMysqlType(expr, state);
  if (
    !info ||
    ['DATE', 'DATETIME', 'TIME', 'TIMESTAMP'].includes(info.type) ||
    ('type' in expr.right && expr.right.type === 'interval')
  ) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const failOnZero = state.isWrite === true && state.session.strictMode;
  const scale = info.type === 'DECIMAL' ? info.scale : undefined;
  function quotientOf(a: Num, b: Num): Num | null {
    if (Number(b) === 0) {
      if (failOnZero) {
        throw new SQLError({ err: 'ER_DIVISION_BY_ZERO' });
      }
      return null;
    }
    const quotient = (a as number) / (b as number);
    if (!Number.isFinite(quotient)) {
      throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
    }
    return scale === undefined ? quotient : roundDecimalText(quotient, scale);
  }

  const left = getValue(expr.left, state);
  const right = getValue(expr.right, state);
  if (left.kind === 'static') {
    const a = convertNum(left.value);
    if (a === null) {
      return { kind: 'static', value: null };
    }
    if (right.kind === 'static') {
      const b = convertNum(right.value);
      if (b === null) {
        return { kind: 'static', value: null };
      }
      try {
        return { kind: 'static', value: quotientOf(a, b) };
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
        const b = convertNum(right.func(runState, row));
        return b === null ? null : quotientOf(a, b);
      },
    };
  }
  if (right.kind === 'static') {
    const b = convertNum(right.value);
    if (b === null) {
      return { kind: 'static', value: null };
    }
    return {
      kind: 'row',
      func: (runState, row) => {
        const a = convertNum(left.func(runState, row));
        return a === null ? null : quotientOf(a, b);
      },
    };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const a = convertNum(left.func(runState, row));
      const b = convertNum(right.func(runState, row));
      return a === null || b === null ? null : quotientOf(a, b);
    },
  };
}

function intDivide(expr: Binary, state: CompileState): GetValueResult {
  const info = getExprMysqlType(expr, state);
  if (
    !info ||
    ['DATE', 'DATETIME', 'TIME', 'TIMESTAMP'].includes(info.type) ||
    ('type' in expr.right && expr.right.type === 'interval')
  ) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const failOnZero = state.isWrite === true && state.session.strictMode;
  let convert: (value: unknown) => Num | null;
  let quotientOf: (a: Num, b: Num) => Num | null;
  const fractionalOperand = [expr.left, expr.right].some((operand) => {
    const type = getExprMysqlType(operand, state)?.type;
    return type === 'DECIMAL' || type === 'DOUBLE';
  });
  if (info.type === 'BIGINT' && fractionalOperand) {
    convert = convertNum;
    quotientOf = (a, b) => {
      if (b === 0) {
        if (failOnZero) {
          throw new SQLError({ err: 'ER_DIVISION_BY_ZERO' });
        }
        return null;
      }
      const quotient = Math.trunc((a as number) / (b as number));
      if (!Number.isFinite(quotient)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return quotient;
    };
  } else if (info.type === 'BIGINT') {
    const min = info.unsigned ? 0n : INT64_MIN;
    const max = info.unsigned ? UINT64_MAX : INT64_MAX;
    convert = convertBigInt;
    quotientOf = (a, b) => {
      if (b === 0n) {
        if (failOnZero) {
          throw new SQLError({ err: 'ER_DIVISION_BY_ZERO' });
        }
        return null;
      }
      const quotient = (a as bigint) / (b as bigint);
      if (quotient < min || quotient > max) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return quotient;
    };
  } else {
    convert = convertNum;
    quotientOf = (a, b) => {
      if (Number(b) === 0) {
        if (failOnZero) {
          throw new SQLError({ err: 'ER_DIVISION_BY_ZERO' });
        }
        return null;
      }
      const quotient = Math.trunc((a as number) / (b as number));
      if (!Number.isFinite(quotient)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return quotient;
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
        return { kind: 'static', value: quotientOf(a, b) };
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
        return b === null ? null : quotientOf(a, b);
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
        return a === null ? null : quotientOf(a, b);
      },
    };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const a = convert(left.func(runState, row));
      const b = convert(right.func(runState, row));
      return a === null || b === null ? null : quotientOf(a, b);
    },
  };
}

function modulo(expr: Binary, state: CompileState): GetValueResult {
  const info = getExprMysqlType(expr, state);
  if (
    !info ||
    ['DATE', 'DATETIME', 'TIME', 'TIMESTAMP'].includes(info.type) ||
    ('type' in expr.right && expr.right.type === 'interval')
  ) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const failOnZero = state.isWrite === true && state.session.strictMode;
  let convert: (value: unknown) => Num | null;
  let remainderOf: (a: Num, b: Num) => Num | null;
  if (info.type === 'BIGINT') {
    convert = convertBigInt;
    remainderOf = (a, b) => {
      if (Number(b) === 0) {
        if (failOnZero) {
          throw new SQLError({ err: 'ER_DIVISION_BY_ZERO' });
        }
        return null;
      }
      return (a as bigint) % (b as bigint);
    };
  } else {
    const scale = info.type === 'DECIMAL' ? info.scale : undefined;
    convert = convertNum;
    remainderOf = (a, b) => {
      if (Number(b) === 0) {
        if (failOnZero) {
          throw new SQLError({ err: 'ER_DIVISION_BY_ZERO' });
        }
        return null;
      }
      const remainder = (a as number) % (b as number);
      if (!Number.isFinite(remainder)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE' });
      }
      return scale === undefined
        ? remainder
        : roundDecimalText(remainder, scale);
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
        return { kind: 'static', value: remainderOf(a, b) };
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
        return b === null ? null : remainderOf(a, b);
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
        return a === null ? null : remainderOf(a, b);
      },
    };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const a = convert(left.func(runState, row));
      const b = convert(right.func(runState, row));
      return a === null || b === null ? null : remainderOf(a, b);
    },
  };
}

export const OperatorHandlers: Record<string, OperatorHandler> = {
  '+': plus,
  '-': minus,
  '*': multiply,
  '/': divide,
  DIV: intDivide,
  MOD: modulo,
  '%': modulo,
};
