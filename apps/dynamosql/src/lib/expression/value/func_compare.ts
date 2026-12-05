import {
  NUMERIC_FAMILIES,
  FAMILY_BY_MYSQL_TYPE,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import { stringCompare } from '../../helpers/collation';
import { convertNum, convertTruthValue } from '../../helpers/sql_conversion';
import { getExprCollation } from '../collation';
import { getExprMysqlType } from '../mysql_type';

import { coerceValue } from './convert';
import { getValueAsync } from './get_value';

import type { SourceRow } from '../../handler_types';
import type { ExprArgument } from '../collation';
import type {
  AsyncFunc,
  EvaluationState,
  GetValueResult,
  RowFunc,
} from '../evaluate';
import type { MysqlTypeInfo } from '../mysql_type';
import type { CompileState, FunctionHandler } from './types';
import type {
  Case,
  Function as FunctionExpr,
} from 'node-sql-parser/build/mysql';

function compileArm(
  armExpr: unknown,
  state: CompileState,
  to: MysqlTypeInfo
): GetValueResult {
  const arm = getValueAsync(armExpr, state);
  const from = getExprMysqlType(armExpr, state);
  if (
    !from ||
    (from.type === to.type &&
      (to.type !== 'DECIMAL' || from.scale === to.scale))
  ) {
    return arm;
  }
  if (arm.kind === 'static') {
    return { kind: 'static', value: coerceValue(arm.value, from, to) };
  }
  const { func } = arm;
  if (arm.kind === 'row') {
    return {
      kind: 'row',
      func: (runState, row) => coerceValue(func(runState, row), from, to),
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) =>
      coerceValue(await func(runState, row), from, to),
  };
}

function firstNonNull(
  argExprs: unknown[],
  state: CompileState,
  to: MysqlTypeInfo
): GetValueResult {
  const funcs: (RowFunc | AsyncFunc)[] = [];
  let isAsync = false;
  for (const argExpr of argExprs) {
    const arm = compileArm(argExpr, state, to);
    if (arm.kind === 'static') {
      if (arm.value === null) {
        continue;
      }
      if (funcs.length === 0) {
        return arm;
      }
      const { value } = arm;
      funcs.push(() => value);
      break;
    }
    funcs.push(arm.func);
    isAsync ||= arm.kind === 'async';
  }
  if (funcs.length === 0) {
    return { kind: 'static', value: null };
  }
  if (!isAsync) {
    const rowFuncs = funcs as RowFunc[];
    return {
      kind: 'row',
      func: (runState, row) => {
        for (const func of rowFuncs) {
          const value = func(runState, row);
          if (value !== null) {
            return value;
          }
        }
        return null;
      },
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) => {
      for (const func of funcs) {
        const result: unknown = func(runState, row);
        const value: unknown =
          result instanceof Promise ? await result : result;
        if (value !== null) {
          return value;
        }
      }
      return null;
    },
  };
}

function ifHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 3);
  const [condExpr, thenExpr, elseExpr] = expr.args.value;
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const cond = getValueAsync(condExpr, state);
  if (cond.kind === 'static') {
    return compileArm(
      convertTruthValue(cond.value) === 1 ? thenExpr : elseExpr,
      state,
      to
    );
  }
  const thenArm = compileArm(thenExpr, state, to);
  const elseArm = compileArm(elseExpr, state, to);
  const condFunc = cond.func;
  const thenFunc =
    thenArm.kind === 'static' ? () => thenArm.value : thenArm.func;
  const elseFunc =
    elseArm.kind === 'static' ? () => elseArm.value : elseArm.func;
  if (
    cond.kind === 'row' &&
    thenArm.kind !== 'async' &&
    elseArm.kind !== 'async'
  ) {
    return {
      kind: 'row',
      func: (runState, row) =>
        convertTruthValue(condFunc(runState, row)) === 1
          ? thenFunc(runState, row)
          : elseFunc(runState, row),
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) =>
      convertTruthValue(await condFunc(runState, row)) === 1
        ? thenFunc(runState, row)
        : elseFunc(runState, row),
  };
}

function ifnullHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2);
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  return firstNonNull(expr.args.value, state, to);
}

function coalesceHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 1, Infinity);
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  return firstNonNull(expr.args.value, state, to);
}

type WhenArg = Extract<Case['args'][number], { type: 'when' }>;
type ElseArg = Extract<Case['args'][number], { type: 'else' }>;
type Match = (
  operandValue: unknown,
  state: EvaluationState,
  row: SourceRow
) => boolean | Promise<boolean>;

export function caseHandler(expr: Case, state: CompileState): GetValueResult {
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const whenArgs = expr.args.filter(
    (arg): arg is WhenArg => arg.type === 'when'
  );
  const elseArg = expr.args.find((arg): arg is ElseArg => arg.type === 'else');
  const operandExpr: unknown = expr.expr;
  const operand =
    operandExpr === null ? null : getValueAsync(operandExpr, state);
  const operandInfo =
    operandExpr === null ? null : getExprMysqlType(operandExpr, state);
  const collation =
    operandExpr === null
      ? null
      : getExprCollation(
          [
            operandExpr as ExprArgument,
            ...whenArgs.map((arg) => arg.cond as ExprArgument),
          ],
          state
        );
  const operandValue = operand?.kind === 'static' ? operand.value : null;
  const operandStatic = operand === null || operand.kind === 'static';

  const arms: { match: Match; result: RowFunc | AsyncFunc }[] = [];
  let isAsync = operand?.kind === 'async';
  let decided: GetValueResult | null = null;
  for (const whenArg of operand?.kind === 'static' && operandValue === null
    ? []
    : whenArgs) {
    let key: (value: unknown) => unknown;
    let compare: (a: unknown, b: unknown) => boolean;
    if (operandExpr === null) {
      key = convertTruthValue;
      compare = (_a, b) => b === 1;
    } else {
      const whenInfo = getExprMysqlType(whenArg.cond, state);
      const numeric = [operandInfo, whenInfo].some((info) => {
        const family = info ? FAMILY_BY_MYSQL_TYPE[info.type] : undefined;
        return family !== undefined && NUMERIC_FAMILIES.has(family);
      });
      if (numeric) {
        key = convertNum;
        compare = (a, b) => b !== null && a !== null && convertNum(a) === b;
      } else {
        key = (value) => (value === null ? null : String(value));
        compare = (a, b) =>
          b !== null &&
          a !== null &&
          stringCompare(String(a), b as string, collation) === 0;
      }
    }
    const test = getValueAsync(whenArg.cond, state);
    let match: Match;
    if (test.kind === 'static') {
      const testKey = key(test.value);
      if (testKey === null) {
        continue;
      }
      if (operandStatic) {
        if (compare(operandValue, testKey)) {
          decided = compileArm(whenArg.result, state, to);
          break;
        }
        continue;
      }
      match = (a) => compare(a, testKey);
    } else if (test.kind === 'row') {
      const { func } = test;
      match = (a, runState, row) => compare(a, key(func(runState, row)));
    } else {
      const { func } = test;
      isAsync = true;
      match = async (a, runState, row) =>
        compare(a, key(await func(runState, row)));
    }
    const result = compileArm(whenArg.result, state, to);
    isAsync ||= result.kind === 'async';
    arms.push({
      match,
      result: result.kind === 'static' ? () => result.value : result.func,
    });
  }
  const fallback: GetValueResult =
    decided ??
    (elseArg
      ? compileArm(elseArg.result, state, to)
      : { kind: 'static', value: null });
  if (arms.length === 0) {
    return fallback;
  }
  isAsync ||= fallback.kind === 'async';
  const readOperand: RowFunc | AsyncFunc =
    operand === null || operand.kind === 'static'
      ? () => operandValue
      : operand.func;
  const fallbackFunc: RowFunc | AsyncFunc =
    fallback.kind === 'static' ? () => fallback.value : fallback.func;
  if (!isAsync) {
    return {
      kind: 'row',
      func: (runState, row) => {
        const a = readOperand(runState, row);
        for (const arm of arms) {
          if (arm.match(a, runState, row)) {
            return arm.result(runState, row);
          }
        }
        return fallbackFunc(runState, row);
      },
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) => {
      const operandResult: unknown = readOperand(runState, row);
      const a: unknown =
        operandResult instanceof Promise ? await operandResult : operandResult;
      for (const arm of arms) {
        const matched = arm.match(a, runState, row);
        if (matched instanceof Promise ? await matched : matched) {
          return arm.result(runState, row);
        }
      }
      return fallbackFunc(runState, row);
    },
  };
}

export const CompareFunctions: Record<string, FunctionHandler> = {
  if: ifHandler,
  ifnull: ifnullHandler,
  coalesce: coalesceHandler,
};
