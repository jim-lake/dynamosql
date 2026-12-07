import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import { dateFormat } from '../../helpers/date_format';
import {
  convertDateTime,
  convertDateTimeOrDate,
  convertNum,
  convertString,
} from '../../helpers/sql_conversion';
import { createSQLDate } from '../../types/sql_date';
import { createSQLInterval } from '../../types/sql_interval';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { SQLDate } from '../../types/sql_date';
import type { SQLDateTime } from '../../types/sql_datetime';
import type { SQLInterval } from '../../types/sql_interval';
import type { SQLTime } from '../../types/sql_time';
import type { MysqlValue } from '../../types/value_type';
import type { GetValueResult, RowFunc } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

const DAY_MS = 86400000;
const TEMPORAL_TYPES = ['DATE', 'DATETIME', 'TIMESTAMP', 'TIME'];
const TIMESTAMP_UNIT_MICROS = new Map<string, bigint>([
  ['microsecond', 1n],
  ['second', 1000000n],
  ['minute', 60000000n],
  ['hour', 3600000000n],
  ['day', 86400000000n],
  ['week', 604800000000n],
]);
const TIMESTAMP_UNIT_MONTHS = new Map<string, number>([
  ['month', 1],
  ['quarter', 3],
  ['year', 12],
]);

interface Operand {
  expr: unknown;
  convert: (value: MysqlValue) => MysqlValue;
}

interface RowOperand {
  index: number;
  func: RowFunc;
  convert: (value: MysqlValue) => MysqlValue;
}

function roundedIntegerOperand(expr: unknown): Operand {
  return {
    expr,
    convert: (value) =>
      value === null ? null : Math.round(convertNum(value) ?? 0),
  };
}

function dateOperand(expr: unknown, timeZone: string): Operand {
  return { expr, convert: (value) => convertDateTime({ value, timeZone }) };
}

function dayNumber(year: number, month: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return Math.floor(date.getTime() / DAY_MS);
}

function wallDay(date: SQLDateTime, timeZone: string): number {
  return Math.floor(date.toDate(timeZone).getTime() / DAY_MS);
}

function wallMicros(date: SQLDateTime, timeZone: string): bigint {
  return (
    BigInt(date.toDate(timeZone).getTime()) * 1000n +
    BigInt(Math.round(date.getFraction() * 1000000))
  );
}

function weekStartDay(year: number, mode: number): number {
  const jan1 = dayNumber(year, 0, 1);
  const jan1Weekday = new Date(jan1 * DAY_MS).getUTCDay();
  const mondayFirst = mode & 1;
  const lead = (jan1Weekday - mondayFirst + 7) % 7;
  const firstWeekdayRule = mondayFirst ? (mode & 4) !== 0 : (mode & 4) === 0;
  if (firstWeekdayRule) {
    return jan1 + ((7 - lead) % 7);
  }
  return lead > 3 ? jan1 - lead + 7 : jan1 - lead;
}

function weekOf(day: number, mode: number): { year: number; week: number } {
  const year = new Date(day * DAY_MS).getUTCFullYear();
  const yearAware = (mode & 2) !== 0;
  const start = weekStartDay(year, mode);
  if (day < start) {
    if (!yearAware) {
      return { year, week: 0 };
    }
    const previousStart = weekStartDay(year - 1, mode);
    return { year: year - 1, week: Math.floor((day - previousStart) / 7) + 1 };
  }
  if (yearAware && day >= weekStartDay(year + 1, mode)) {
    return { year: year + 1, week: 1 };
  }
  return { year, week: Math.floor((day - start) / 7) + 1 };
}

function compileOperands(
  expr: FunctionExpr,
  state: CompileState,
  operands: Operand[],
  compute: (values: MysqlValue[]) => MysqlValue
): GetValueResult {
  getExprMysqlType(expr, state);
  const values: MysqlValue[] = [];
  const rowOperands: RowOperand[] = [];
  let hasStaticNull = false;
  for (const [index, operand] of operands.entries()) {
    const result = getValue(operand.expr, state);
    if (result.kind === 'static') {
      const value = operand.convert(result.value);
      hasStaticNull ||= value === null;
      values.push(value);
    } else {
      values.push(null);
      rowOperands.push({ index, func: result.func, convert: operand.convert });
    }
  }
  if (hasStaticNull) {
    return { kind: 'static', value: null };
  }
  if (rowOperands.length === 0) {
    try {
      return { kind: 'static', value: compute(values) };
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
      const current = [...values];
      for (const { index, func, convert } of rowOperands) {
        current[index] = convert(func(runState, row));
      }
      return current.includes(null) ? null : compute(current);
    },
  };
}

function dateFormatHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2);
  const { timeZone } = state.session;
  const [dateExpr, formatExpr] = expr.args.value;
  return compileOperands(
    expr,
    state,
    [
      dateOperand(dateExpr, timeZone),
      {
        expr: formatExpr,
        convert: (value) => convertString({ value, timeZone }),
      },
    ],
    ([date, format]) =>
      dateFormat(
        (date as SQLDateTime).toDate(timeZone),
        String(format),
        (date as SQLDateTime).getFraction()
      )
  );
}

function dateDiffHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2);
  const { timeZone } = state.session;
  const [first, second] = expr.args.value;
  return compileOperands(
    expr,
    state,
    [dateOperand(first, timeZone), dateOperand(second, timeZone)],
    ([a, b]) =>
      wallDay(a as SQLDateTime, timeZone) - wallDay(b as SQLDateTime, timeZone)
  );
}

function dateArithmeticHandler(
  expr: FunctionExpr,
  state: CompileState,
  sign: 1 | -1,
  dayDefault: boolean
): GetValueResult {
  assertArgCount(expr, 2);
  const info = getExprMysqlType(expr, state);
  const [dateExpr, second] = expr.args.value;
  if (second === undefined) {
    throw new SQLError({ err: 'ER_PARSE_ERROR' });
  }
  const interval =
    'type' in second && second.type === 'interval' ? second : null;
  if (!interval && !dayDefault) {
    throw new SQLError({ err: 'ER_PARSE_ERROR' });
  }
  const unit = interval ? interval.unit : 'day';
  const amountExpr = interval ? interval.expr : second;
  const { timeZone } = state.session;
  const baseType = getExprMysqlType(dateExpr, state).type;
  const isTemporalBase = TEMPORAL_TYPES.includes(baseType);
  const isString = info.type === 'CHAR' || info.type === 'VARCHAR';
  return compileOperands(
    expr,
    state,
    [
      {
        expr: dateExpr,
        convert: isTemporalBase
          ? (value) => value
          : (value) =>
              value === null
                ? null
                : convertDateTimeOrDate({ value, timeZone }),
      },
      {
        expr: amountExpr,
        convert: (value) =>
          value === null ? null : createSQLInterval(value, unit),
      },
    ],
    ([base, amount]) => {
      const result = (amount as SQLInterval).add(
        base as SQLDateTime | SQLDate | SQLTime,
        timeZone,
        sign
      );
      return isString ? convertString({ value: result, timeZone }) : result;
    }
  );
}

function timestampDiffHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 3);
  const { timeZone } = state.session;
  const unitNode = expr.args.value[0] as { type?: string; value?: unknown };
  const unit =
    unitNode.type === 'origin' ? String(unitNode.value).toLowerCase() : '';
  const microDivisor = TIMESTAMP_UNIT_MICROS.get(unit);
  const monthDivisor = TIMESTAMP_UNIT_MONTHS.get(unit);
  let compute: (values: MysqlValue[]) => MysqlValue;
  if (microDivisor !== undefined) {
    compute = (values) => {
      const [start, end] = values as [SQLDateTime, SQLDateTime];
      return (
        (wallMicros(end, timeZone) - wallMicros(start, timeZone)) / microDivisor
      );
    };
  } else if (monthDivisor !== undefined) {
    compute = (values) => {
      const [start, end] = values as [SQLDateTime, SQLDateTime];
      const startDate = start.toDate(timeZone);
      const endDate = end.toDate(timeZone);
      let months =
        (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 +
        (endDate.getUTCMonth() - startDate.getUTCMonth());
      const startTail =
        wallMicros(start, timeZone) -
        BigInt(
          Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1)
        ) *
          1000n;
      const endTail =
        wallMicros(end, timeZone) -
        BigInt(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1)) *
          1000n;
      if (months > 0 && endTail < startTail) {
        months--;
      }
      if (months < 0 && endTail > startTail) {
        months++;
      }
      return BigInt(Math.trunc(months / monthDivisor));
    };
  } else {
    throw new SQLError({ err: 'ER_PARSE_ERROR' });
  }
  const [, startExpr, endExpr] = expr.args.value;
  return compileOperands(
    expr,
    state,
    [dateOperand(startExpr, timeZone), dateOperand(endExpr, timeZone)],
    compute
  );
}

function dateNameHandler(
  expr: FunctionExpr,
  state: CompileState,
  format: '%W' | '%M'
): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileOperands(
    expr,
    state,
    [dateOperand(expr.args.value[0], timeZone)],
    ([date]) => dateFormat((date as SQLDateTime).toDate(timeZone), format)
  );
}

function weekHandler(
  expr: FunctionExpr,
  state: CompileState,
  yearWeek: boolean
): GetValueResult {
  assertArgCount(expr, 1, 2);
  const { timeZone } = state.session;
  const [dateExpr, modeExpr] = expr.args.value;
  const operands: Operand[] = [dateOperand(dateExpr, timeZone)];
  if (modeExpr !== undefined) {
    operands.push({
      expr: modeExpr,
      convert: (value) => Math.round(convertNum(value) ?? 0),
    });
  }
  return compileOperands(expr, state, operands, (values) => {
    const mode = values.length > 1 ? (values[1] as number) & 7 : 0;
    const week = weekOf(
      wallDay(values[0] as SQLDateTime, timeZone),
      yearWeek ? mode | 2 : mode
    );
    return yearWeek ? week.year * 100 + week.week : week.week;
  });
}

function weekOfYearHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileOperands(
    expr,
    state,
    [dateOperand(expr.args.value[0], timeZone)],
    ([date]) => weekOf(wallDay(date as SQLDateTime, timeZone), 3).week
  );
}

function lastDayHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileOperands(
    expr,
    state,
    [dateOperand(expr.args.value[0], timeZone)],
    ([date]) => {
      const wall = (date as SQLDateTime).toDate(timeZone);
      const last = dayNumber(wall.getUTCFullYear(), wall.getUTCMonth() + 1, 0);
      return createSQLDate({ time: last * 86400, timeZone });
    }
  );
}

function makeDateHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 2);
  const { timeZone } = state.session;
  const [yearExpr, dayExpr] = expr.args.value;
  return compileOperands(
    expr,
    state,
    [roundedIntegerOperand(yearExpr), roundedIntegerOperand(dayExpr)],
    ([yearValue, dayValue]) => {
      const year = yearValue as number;
      const dayOfYear = dayValue as number;
      if (year < 0 || dayOfYear <= 0) {
        return null;
      }
      const fullYear =
        year < 70 ? year + 2000 : year < 100 ? year + 1900 : year;
      const day = dayNumber(fullYear, 0, dayOfYear);
      if (new Date(day * DAY_MS).getUTCFullYear() > 9999) {
        return null;
      }
      return createSQLDate({ time: day * 86400, timeZone });
    }
  );
}

export const DateCalcFunctions: Record<string, FunctionHandler> = {
  date_format: dateFormatHandler,
  datediff: dateDiffHandler,
  adddate: (expr, state) => dateArithmeticHandler(expr, state, 1, true),
  date_add: (expr, state) => dateArithmeticHandler(expr, state, 1, false),
  date_sub: (expr, state) => dateArithmeticHandler(expr, state, -1, false),
  subdate: (expr, state) => dateArithmeticHandler(expr, state, -1, true),
  timestampdiff: timestampDiffHandler,
  dayname: (expr, state) => dateNameHandler(expr, state, '%W'),
  monthname: (expr, state) => dateNameHandler(expr, state, '%M'),
  week: (expr, state) => weekHandler(expr, state, false),
  yearweek: (expr, state) => weekHandler(expr, state, true),
  weekofyear: weekOfYearHandler,
  last_day: lastDayHandler,
  makedate: makeDateHandler,
};
