import {
  FAMILY_BY_MYSQL_TYPE,
  NUMERIC_FAMILIES,
  TEMPORAL_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import { isCaseInsensitive, stringCompare } from '../../helpers/collation';
import { jsonCompare } from '../../helpers/json_compare';
import { TEXT_FAMILIES } from '../../helpers/json_helper';
import { likeToRegExp } from '../../helpers/like_helper';
import {
  convertBooleanValue,
  convertDateTimeOrDate,
  convertNum,
  convertString,
  convertTime,
  convertTruthValue,
} from '../../helpers/sql_conversion';
import { SQLJson } from '../../types/sql_json';
import { getExprCollation } from '../collation';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';
import { numericOperandValue } from './leaf_values';

import type { SQLDate } from '../../types/sql_date';
import type { SQLDateTime } from '../../types/sql_datetime';
import type { MysqlValue } from '../../types/value_type';
import type { ExprArgument } from '../collation';
import type { GetValueResult } from '../evaluate';
import type { CompileState, SyncGetValueResult } from './types';
import type { Binary } from 'node-sql-parser/build/mysql';

type Compare = (a: MysqlValue, b: MysqlValue) => number | null;
type Family = (typeof FAMILY_BY_MYSQL_TYPE)[string];
type Apply = (left: MysqlValue, right: MysqlValue) => MysqlValue;

const COMPARE_FAMILY_BY_TYPE: Record<string, Family> = {
  ...FAMILY_BY_MYSQL_TYPE,
  FLOAT: 'double',
};

function familyOf(expr: ExprArgument, state: CompileState): Family | 'null' {
  const info = getExprMysqlType(expr, state);
  if (info.type === 'NULL') {
    return 'null';
  }
  const family = COMPARE_FAMILY_BY_TYPE[info.type];
  if (family === undefined) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  return family;
}

function toUTC(value: SQLDateTime | SQLDate): number {
  return value.getTime() + value.getFraction();
}

function sign(difference: number): number {
  return difference < 0 ? -1 : difference > 0 ? 1 : 0;
}

function chooseTemporalCompare(
  leftFamily: Family,
  rightFamily: Family,
  collation: ReturnType<typeof getExprCollation>,
  timeZone: string,
  timeColumnScale: number | undefined
): Compare {
  const leftTime = leftFamily === 'time';
  const rightTime = rightFamily === 'time';
  const leftDate = leftFamily === 'date' || leftFamily === 'datetime';
  const rightDate = rightFamily === 'date' || rightFamily === 'datetime';
  if ((leftTime || rightTime) && !leftDate && !rightDate) {
    if (leftTime && rightTime) {
      return (a, b) => {
        const left = convertTime({ value: a });
        const right = convertTime({ value: b });
        if (left === null || right === null) {
          return null;
        }
        return sign(
          left.getTime() +
            left.getFraction() -
            right.getTime() -
            right.getFraction()
        );
      };
    }
    function compareAsText(a: MysqlValue, b: MysqlValue): number | null {
      const left = convertString({ value: a, timeZone });
      const right = convertString({ value: b, timeZone });
      return left === null || right === null
        ? null
        : stringCompare(left, right, collation);
    }
    if (timeColumnScale === undefined) {
      return compareAsText;
    }
    return (a, b) => {
      const left = convertTime({ value: a, decimals: timeColumnScale });
      const right = convertTime({ value: b, decimals: timeColumnScale });
      if (left === null || right === null) {
        return compareAsText(a, b);
      }
      return sign(
        left.getTime() +
          left.getFraction() -
          right.getTime() -
          right.getFraction()
      );
    };
  }
  return (a, b) => {
    const left = convertDateTimeOrDate({ value: a, timeZone });
    const right = convertDateTimeOrDate({ value: b, timeZone });
    if (left === null || right === null) {
      return null;
    }
    return sign(toUTC(left) - toUTC(right));
  };
}

function _jsonNode(value: unknown): unknown {
  return value instanceof SQLJson ? value.node : value;
}

export function chooseCompare(
  leftExpr: ExprArgument,
  rightExpr: ExprArgument,
  state: CompileState
): Compare {
  const leftFamily = familyOf(leftExpr, state);
  const rightFamily = familyOf(rightExpr, state);
  if (leftFamily === 'null' || rightFamily === 'null') {
    return () => null;
  }
  if (leftFamily === 'json' || rightFamily === 'json') {
    if (TEXT_FAMILIES.has(leftFamily) || TEXT_FAMILIES.has(rightFamily)) {
      getExprCollation([leftExpr, rightExpr], state);
    }
    function toBoolean(value: MysqlValue): boolean {
      return convertBooleanValue(value) === 1;
    }
    const toLeft = getExprMysqlType(leftExpr, state).isBoolean
      ? toBoolean
      : _jsonNode;
    const toRight = getExprMysqlType(rightExpr, state).isBoolean
      ? toBoolean
      : _jsonNode;
    return (a, b) => jsonCompare(toLeft(a), toRight(b));
  }
  if (NUMERIC_FAMILIES.has(leftFamily) || NUMERIC_FAMILIES.has(rightFamily)) {
    return (a, b) => {
      const left = convertNum(a);
      const right = convertNum(b);
      return left === null || right === null ? null : sign(left - right);
    };
  }
  const collation = getExprCollation([leftExpr, rightExpr], state);
  if (TEMPORAL_FAMILIES.has(leftFamily) || TEMPORAL_FAMILIES.has(rightFamily)) {
    const timeColumn =
      leftFamily === 'time' &&
      (leftExpr as { type?: string }).type === 'column_ref'
        ? leftExpr
        : rightFamily === 'time' &&
            (rightExpr as { type?: string }).type === 'column_ref'
          ? rightExpr
          : null;
    const timeColumnScale =
      timeColumn === null
        ? undefined
        : getExprMysqlType(timeColumn, state).scale;
    return chooseTemporalCompare(
      leftFamily,
      rightFamily,
      collation,
      state.session.timeZone,
      timeColumnScale
    );
  }
  return (a, b) => stringCompare(String(a), String(b), collation);
}

function compileOperands(
  expr: Binary,
  state: CompileState,
  apply: Apply,
  readOperand: (
    expr: unknown,
    state: CompileState
  ) => SyncGetValueResult = getValue
): GetValueResult {
  const left = readOperand(expr.left, state);
  const right = readOperand(expr.right, state);
  if (left.kind === 'static' && right.kind === 'static') {
    return { kind: 'static', value: apply(left.value, right.value) };
  }
  if (left.kind === 'static') {
    const leftValue = left.value;
    const rightFunc = right.kind === 'row' ? right.func : () => null;
    return {
      kind: 'row',
      func: (runState, row) => apply(leftValue, rightFunc(runState, row)),
    };
  }
  const leftFunc = left.func;
  if (right.kind === 'static') {
    const rightValue = right.value;
    return {
      kind: 'row',
      func: (runState, row) => apply(leftFunc(runState, row), rightValue),
    };
  }
  const rightFunc = right.func;
  return {
    kind: 'row',
    func: (runState, row) =>
      apply(leftFunc(runState, row), rightFunc(runState, row)),
  };
}

function operandReader(expr: Binary, state: CompileState): typeof getValue {
  const leftFamily = familyOf(expr.left, state);
  const rightFamily = familyOf(expr.right, state);
  const isNumeric =
    (leftFamily !== 'null' && NUMERIC_FAMILIES.has(leftFamily)) ||
    (rightFamily !== 'null' && NUMERIC_FAMILIES.has(rightFamily));
  return isNumeric ? numericOperandValue : getValue;
}

function compileComparison(
  expr: Binary,
  state: CompileState,
  decide: (order: number) => number | null
): GetValueResult {
  const compare = chooseCompare(expr.left, expr.right, state);
  return compileOperands(
    expr,
    state,
    (left, right) => {
      if (left === null || right === null) {
        return null;
      }
      const order = compare(left, right);
      return order === null ? null : decide(order);
    },
    operandReader(expr, state)
  );
}

export function equalsOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileComparison(expr, state, (order) => (order === 0 ? 1 : 0));
}

export function notEqualsOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileComparison(expr, state, (order) => (order === 0 ? 0 : 1));
}

export function lessOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileComparison(expr, state, (order) => (order < 0 ? 1 : 0));
}

export function lessEqualOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileComparison(expr, state, (order) => (order <= 0 ? 1 : 0));
}

export function greaterOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileComparison(expr, state, (order) => (order > 0 ? 1 : 0));
}

export function greaterEqualOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileComparison(expr, state, (order) => (order >= 0 ? 1 : 0));
}

export function nullSafeEqualsOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  const compare = chooseCompare(expr.left, expr.right, state);
  return compileOperands(
    expr,
    state,
    (left, right) => {
      if (left === null || right === null) {
        return left === right ? 1 : 0;
      }
      return compare(left, right) === 0 ? 1 : 0;
    },
    operandReader(expr, state)
  );
}

export function xorOperator(expr: Binary, state: CompileState): GetValueResult {
  return compileOperands(expr, state, (left, right) => {
    const leftTruth = convertTruthValue(left);
    const rightTruth = convertTruthValue(right);
    if (leftTruth === null || rightTruth === null) {
      return null;
    }
    return leftTruth === rightTruth ? 0 : 1;
  });
}

export function likeOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileLike(expr, state, false);
}

export function notLikeOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileLike(expr, state, true);
}

function compileLike(
  expr: Binary,
  state: CompileState,
  negate: boolean
): GetValueResult {
  const caseInsensitive = isCaseInsensitive(
    getExprCollation([expr.left, expr.right], state)
  );
  return compileOperands(expr, state, (subject, pattern) => {
    if (subject === null || pattern === null) {
      return null;
    }
    const regex = likeToRegExp(String(pattern), caseInsensitive);
    return regex.test(String(subject)) !== negate ? 1 : 0;
  });
}

function betweenBounds(expr: Binary): [ExprArgument, ExprArgument] {
  const list = expr.right as { type?: string; value?: ExprArgument[] };
  if (
    list.type !== 'expr_list' ||
    !Array.isArray(list.value) ||
    list.value.length !== 2
  ) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const [minExpr, maxExpr] = list.value;
  if (minExpr === undefined || maxExpr === undefined) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  return [minExpr, maxExpr];
}

function compileBetween(
  expr: Binary,
  state: CompileState,
  negate: boolean
): GetValueResult {
  const [minExpr, maxExpr] = betweenBounds(expr);
  const value = getValue(expr.left, state);
  const min = getValue(minExpr, state);
  const max = getValue(maxExpr, state);
  const lowerCompare = chooseCompare(expr.left, minExpr, state);
  const upperCompare = chooseCompare(expr.left, maxExpr, state);
  function test(v: MysqlValue, lo: MysqlValue, hi: MysqlValue): number | null {
    if (v === null || lo === null || hi === null) {
      return null;
    }
    const low = lowerCompare(v, lo);
    const high = upperCompare(v, hi);
    if (low === null || high === null) {
      return null;
    }
    const inside = low >= 0 && high <= 0;
    return inside !== negate ? 1 : 0;
  }
  if (
    value.kind === 'static' &&
    min.kind === 'static' &&
    max.kind === 'static'
  ) {
    return { kind: 'static', value: test(value.value, min.value, max.value) };
  }
  return {
    kind: 'row',
    func: (runState, row) => {
      const v =
        value.kind === 'static' ? value.value : value.func(runState, row);
      const lo = min.kind === 'static' ? min.value : min.func(runState, row);
      const hi = max.kind === 'static' ? max.value : max.func(runState, row);
      return test(v, lo, hi);
    },
  };
}

export function betweenOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileBetween(expr, state, false);
}

export function notBetweenOperator(
  expr: Binary,
  state: CompileState
): GetValueResult {
  return compileBetween(expr, state, true);
}
