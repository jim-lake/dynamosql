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
  Binary,
  Case,
  Function as FunctionExpr,
} from 'node-sql-parser/build/mysql';

function coerceResult(
  arm: GetValueResult,
  from: MysqlTypeInfo | null,
  to: MysqlTypeInfo,
  timeZone: string
): GetValueResult {
  if (
    !from ||
    (from.type === to.type &&
      (to.type !== 'DECIMAL' || from.scale === to.scale))
  ) {
    return arm;
  }
  if (arm.kind === 'static') {
    return {
      kind: 'static',
      value: coerceValue(arm.value, from, to, timeZone),
    };
  }
  const { func } = arm;
  if (arm.kind === 'row') {
    return {
      kind: 'row',
      func: (runState, row) =>
        coerceValue(func(runState, row), from, to, timeZone),
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) =>
      coerceValue(await func(runState, row), from, to, timeZone),
  };
}

function compileArm(
  armExpr: unknown,
  state: CompileState,
  to: MysqlTypeInfo
): GetValueResult {
  return coerceResult(
    getValueAsync(armExpr, state),
    getExprMysqlType(armExpr, state),
    to,
    state.session.timeZone
  );
}

function compileEquals(
  leftExpr: unknown,
  rightExpr: unknown,
  collation: ReturnType<typeof getExprCollation>,
  state: CompileState
): (a: unknown, b: unknown) => boolean {
  const numeric = [leftExpr, rightExpr].some((operand) => {
    const info = getExprMysqlType(operand, state);
    const family = info ? FAMILY_BY_MYSQL_TYPE[info.type] : undefined;
    return family !== undefined && NUMERIC_FAMILIES.has(family);
  });
  if (numeric) {
    return (a, b) => {
      const num = convertNum(a);
      return num !== null && num === convertNum(b);
    };
  }
  return (a, b) => stringCompare(String(a), String(b), collation) === 0;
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

interface SearchResults {
  leftNull: unknown;
  found: (position: number) => unknown;
  missing: unknown;
  missingAfterNull: unknown;
}

interface SearchItem {
  func: RowFunc | AsyncFunc;
  equals: (a: unknown, b: unknown) => boolean;
  position: number;
}

function compileSearch(
  leftExpr: unknown,
  itemExprs: unknown[],
  state: CompileState,
  results: SearchResults
): GetValueResult {
  const left = getValueAsync(leftExpr, state);
  if (left.kind === 'static' && left.value === null) {
    return { kind: 'static', value: results.leftNull };
  }
  const collation = getExprCollation(
    [leftExpr, ...itemExprs] as ExprArgument[],
    state
  );
  const items: SearchItem[] = [];
  let sawNull = false;
  let isAsync = left.kind === 'async';
  for (const [index, itemExpr] of itemExprs.entries()) {
    const item = getValueAsync(itemExpr, state);
    const equals = compileEquals(leftExpr, itemExpr, collation, state);
    const position = index + 1;
    if (item.kind !== 'static') {
      isAsync ||= item.kind === 'async';
      items.push({ func: item.func, equals, position });
      continue;
    }
    const { value } = item;
    if (value === null) {
      sawNull = true;
      continue;
    }
    if (left.kind === 'static') {
      if (!equals(left.value, value)) {
        continue;
      }
      if (items.length === 0) {
        return { kind: 'static', value: results.found(position) };
      }
      items.push({ func: () => value, equals, position });
      break;
    }
    items.push({ func: () => value, equals, position });
  }
  if (left.kind === 'static' && items.length === 0) {
    return {
      kind: 'static',
      value: sawNull ? results.missingAfterNull : results.missing,
    };
  }
  const leftFunc: RowFunc | AsyncFunc =
    left.kind === 'static' ? () => left.value : left.func;
  if (!isAsync) {
    return {
      kind: 'row',
      func: (runState, row) => {
        const leftValue = leftFunc(runState, row);
        if (leftValue === null) {
          return results.leftNull;
        }
        let sawRowNull = sawNull;
        for (const item of items) {
          const value = item.func(runState, row);
          if (value === null) {
            sawRowNull = true;
          } else if (item.equals(leftValue, value)) {
            return results.found(item.position);
          }
        }
        return sawRowNull ? results.missingAfterNull : results.missing;
      },
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) => {
      const leftResult: unknown = leftFunc(runState, row);
      const leftValue: unknown =
        leftResult instanceof Promise ? await leftResult : leftResult;
      if (leftValue === null) {
        return results.leftNull;
      }
      let sawRowNull = sawNull;
      for (const item of items) {
        const result: unknown = item.func(runState, row);
        const value: unknown =
          result instanceof Promise ? await result : result;
        if (value === null) {
          sawRowNull = true;
        } else if (item.equals(leftValue, value)) {
          return results.found(item.position);
        }
      }
      return sawRowNull ? results.missingAfterNull : results.missing;
    },
  };
}

function inHandler(
  expr: Binary,
  state: CompileState,
  negate: boolean
): GetValueResult {
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const list: unknown = expr.right;
  const itemExprs =
    typeof list === 'object' &&
    list !== null &&
    'value' in list &&
    Array.isArray(list.value)
      ? (list.value as unknown[])
      : [];
  return compileSearch(expr.left, itemExprs, state, {
    leftNull: null,
    found: () => (negate ? 0 : 1),
    missing: negate ? 1 : 0,
    missingAfterNull: null,
  });
}

export function inOperator(expr: Binary, state: CompileState): GetValueResult {
  return inHandler(expr, state, false);
}

export function notInOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return inHandler(expr, state, true);
}

function fieldHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 2, Infinity);
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const [searchExpr, ...itemExprs] = expr.args.value;
  return compileSearch(searchExpr, itemExprs, state, {
    leftNull: 0n,
    found: (position) => BigInt(position),
    missing: 0n,
    missingAfterNull: 0n,
  });
}

function logicOperator(
  expr: Binary,
  state: CompileState,
  decisive: 0 | 1
): GetValueResult {
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  function combine(left: number | null, right: number | null): number | null {
    if (right === decisive) {
      return decisive;
    }
    return left === null || right === null ? null : 1 - decisive;
  }
  const left = getValueAsync(expr.left, state);
  if (left.kind === 'static') {
    const leftTruth = convertTruthValue(left.value);
    if (leftTruth === decisive) {
      return { kind: 'static', value: decisive };
    }
    const right = getValueAsync(expr.right, state);
    if (right.kind === 'static') {
      return {
        kind: 'static',
        value: combine(leftTruth, convertTruthValue(right.value)),
      };
    }
    const { func } = right;
    if (right.kind === 'row') {
      return {
        kind: 'row',
        func: (runState, row) =>
          combine(leftTruth, convertTruthValue(func(runState, row))),
      };
    }
    return {
      kind: 'async',
      func: async (runState, row) =>
        combine(leftTruth, convertTruthValue(await func(runState, row))),
    };
  }
  const right = getValueAsync(expr.right, state);
  const rightFunc: RowFunc | AsyncFunc =
    right.kind === 'static' ? () => right.value : right.func;
  const leftFunc = left.func;
  if (left.kind === 'row' && right.kind !== 'async') {
    return {
      kind: 'row',
      func: (runState, row) => {
        const leftTruth = convertTruthValue(leftFunc(runState, row));
        return leftTruth === decisive
          ? decisive
          : combine(leftTruth, convertTruthValue(rightFunc(runState, row)));
      },
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) => {
      const leftResult: unknown = leftFunc(runState, row);
      const leftTruth = convertTruthValue(
        leftResult instanceof Promise ? await leftResult : leftResult
      );
      if (leftTruth === decisive) {
        return decisive;
      }
      const rightResult: unknown = rightFunc(runState, row);
      return combine(
        leftTruth,
        convertTruthValue(
          rightResult instanceof Promise ? await rightResult : rightResult
        )
      );
    },
  };
}

export function andOperator(expr: Binary, state: CompileState): GetValueResult {
  return logicOperator(expr, state, 0);
}

export function orOperator(expr: Binary, state: CompileState): GetValueResult {
  return logicOperator(expr, state, 1);
}

function nullifHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2);
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const [leftExpr, rightExpr] = expr.args.value;
  const collation = getExprCollation(expr.args.value, state);
  const equals = compileEquals(leftExpr, rightExpr, collation, state);
  const left = getValueAsync(leftExpr, state);
  const right = getValueAsync(rightExpr, state);
  const from = getExprMysqlType(leftExpr, state);
  function pick(leftValue: unknown, rightValue: unknown): unknown {
    return leftValue === null ||
      (rightValue !== null && equals(leftValue, rightValue))
      ? null
      : leftValue;
  }
  const leftFunc: RowFunc | AsyncFunc =
    left.kind === 'static' ? () => left.value : left.func;
  const rightFunc: RowFunc | AsyncFunc =
    right.kind === 'static' ? () => right.value : right.func;
  if (left.kind === 'static' && right.kind === 'static') {
    return coerceResult(
      { kind: 'static', value: pick(left.value, right.value) },
      from,
      to,
      state.session.timeZone
    );
  }
  if (left.kind !== 'async' && right.kind !== 'async') {
    return coerceResult(
      {
        kind: 'row',
        func: (runState, row) =>
          pick(leftFunc(runState, row), rightFunc(runState, row)),
      },
      from,
      to,
      state.session.timeZone
    );
  }
  return coerceResult(
    {
      kind: 'async',
      func: async (runState, row) => {
        const leftResult: unknown = leftFunc(runState, row);
        const leftValue: unknown =
          leftResult instanceof Promise ? await leftResult : leftResult;
        const rightResult: unknown = rightFunc(runState, row);
        return pick(
          leftValue,
          rightResult instanceof Promise ? await rightResult : rightResult
        );
      },
    },
    from,
    to,
    state.session.timeZone
  );
}

function eltHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 2, Infinity);
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const [indexExpr, ...armExprs] = expr.args.value;
  const index = getValueAsync(indexExpr, state);
  if (index.kind === 'static') {
    const position = convertNum(index.value);
    const selected =
      position === null ? undefined : armExprs[Math.round(position) - 1];
    return selected === undefined
      ? { kind: 'static', value: null }
      : compileArm(selected, state, to);
  }
  const arms = armExprs.map((armExpr) => compileArm(armExpr, state, to));
  const armFuncs: (RowFunc | AsyncFunc)[] = arms.map((arm) =>
    arm.kind === 'static' ? () => arm.value : arm.func
  );
  const indexFunc = index.func;
  const isAsync =
    index.kind === 'async' || arms.some((arm) => arm.kind === 'async');
  if (!isAsync) {
    return {
      kind: 'row',
      func: (runState, row) => {
        const position = convertNum(indexFunc(runState, row));
        const arm =
          position === null ? undefined : armFuncs[Math.round(position) - 1];
        return arm === undefined ? null : arm(runState, row);
      },
    };
  }
  return {
    kind: 'async',
    func: async (runState, row) => {
      const position = convertNum(await indexFunc(runState, row));
      const arm =
        position === null ? undefined : armFuncs[Math.round(position) - 1];
      if (arm === undefined) {
        return null;
      }
      const result: unknown = arm(runState, row);
      const value: unknown = result instanceof Promise ? await result : result;
      return value;
    },
  };
}

export const CompareFunctions: Record<string, FunctionHandler> = {
  if: ifHandler,
  ifnull: ifnullHandler,
  coalesce: coalesceHandler,
  nullif: nullifHandler,
  elt: eltHandler,
  field: fieldHandler,
};
