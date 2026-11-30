import GlobalSettings from '../../../global_settings';
import { getFunctionName } from '../../helpers/ast_helper';
import { valueTypeToMysqlType } from '../../types/value_type';

import { MAX_JSON_BYTES, aggregateRules, functionRules } from './functions';

import type { MysqlType, ValueType } from '../../types/value_type';
import type { EvaluationState } from '../evaluate';
import type {
  AggrFunc,
  Binary,
  Case,
  Cast,
  ColumnRef,
  Function as FunctionExpr,
  Interval,
  Var,
} from 'node-sql-parser/build/mysql';

export const SUB_DAY_UNITS = new Set([
  'microsecond',
  'second',
  'minute',
  'hour',
]);

const TEMPORAL_TYPES = new Set<MysqlType>(['DATE', 'DATETIME', 'TIME']);

const ARITHMETIC_OPERATORS = new Set(['+', '-', '*', '/', '%', 'MOD']);

const SIGNED_BIGINT_MIN = BigInt('-9223372036854775808');

const SIGNED_BIGINT_MAX = BigInt('9223372036854775807');

const BITWISE_OPERATORS = new Set(['&', '|', '^', '<<', '>>']);

const MAX_LONGBLOB_BYTES = 4294967295;

function integerLiteralLength(text: string): number {
  const digits = text.replace('-', '').length;
  const value = BigInt(text);
  return value >= SIGNED_BIGINT_MIN && value <= SIGNED_BIGINT_MAX
    ? digits + 1
    : digits;
}

function isOversizedBigintLiteral(expr: unknown): boolean {
  const literal = expr as { type?: string; value?: unknown };
  return (
    literal.type === 'bigint' &&
    BigInt(String(literal.value)) > SIGNED_BIGINT_MAX
  );
}

const STRING_TYPES = new Set<MysqlType>([
  'CHAR',
  'VARCHAR',
  'TEXT',
  'LONGTEXT',
  'JSON',
  'DATE',
  'DATETIME',
  'TIME',
]);

export interface MysqlTypeInfo {
  type: MysqlType;
  length?: number;
  precision?: number;
  scale?: number;
  wire?: 'MEDIUM_BLOB' | 'LONG_BLOB' | 'VAR_STRING' | 'STRING';
}

export interface CastTarget {
  dataType: string;
  length?: number;
  scale?: number;
}

export function getExprMysqlType(
  expr: unknown,
  state: EvaluationState
): MysqlTypeInfo | null {
  const info = _exprMysqlType(expr, state);
  const collate = (expr as { collate?: unknown } | null)?.collate;
  return info?.type === 'JSON' && collate
    ? { type: 'LONGTEXT', length: MAX_LONGBLOB_BYTES }
    : info;
}

function _exprMysqlType(
  expr: unknown,
  state: EvaluationState
): MysqlTypeInfo | null {
  if (typeof expr !== 'object' || expr === null || !('type' in expr)) {
    return null;
  }
  switch (expr.type) {
    case 'column_ref':
      return _columnRefMysqlType(expr as ColumnRef, state);
    case 'number': {
      const text = 'value' in expr ? String(expr.value) : '';
      const [int_part = '', frac = ''] = text.replace('-', '').split('.');
      if (/e/i.test(text)) {
        return { type: 'DOUBLE', length: text.length };
      }
      if (text.includes('.')) {
        return {
          type: 'DECIMAL',
          precision: Math.max(1, int_part.length) + frac.length,
          scale: frac.length,
        };
      }
      return {
        type: 'BIGINT',
        length: integerLiteralLength(text),
        precision: int_part.length,
        scale: 0,
      };
    }
    case 'bigint':
      return {
        type: 'BIGINT',
        length: integerLiteralLength('value' in expr ? String(expr.value) : ''),
      };
    case 'bool':
      return { type: 'BIGINT', length: 1 };
    case 'single_quote_string':
    case 'double_quote_string':
      return {
        type: 'VARCHAR',
        length:
          'value' in expr
            ? Array.from(String(expr.value)).length * 4
            : undefined,
      };
    case 'binary_expr':
      return _binaryMysqlType(expr as Binary, state);
    case 'unary_expr': {
      const { operator, expr: operand } = expr as {
        operator?: string;
        expr?: unknown;
      };
      if (operator === 'NOT' || operator === '!') {
        return { type: 'BIGINT', length: 1 };
      }
      const info = getExprMysqlType(operand, state);
      if (operator !== '-') {
        return info;
      }
      if (!info || info.type === 'NULL' || STRING_TYPES.has(info.type)) {
        return { type: 'DOUBLE' };
      }
      if (info.type === 'INT' || info.type === 'BIGINT') {
        return { type: 'BIGINT', length: info.length };
      }
      return info;
    }
    case 'null':
      return { type: 'NULL' };
    case 'hex_string':
    case 'full_hex_string':
      return {
        type: 'VARCHAR',
        length: String((expr as { value?: unknown }).value ?? '').length / 2,
        wire: 'VAR_STRING',
      };
    case 'var': {
      const { prefix, members, name } = expr as Var;
      if (prefix === '@' && members.length === 0) {
        const value = state.session.getVariable(name);
        if (!value) {
          return { type: 'VARCHAR', length: 16383 * 4 };
        }
        return _userVariableType(value.type);
      }
      if (prefix !== '@@') {
        return null;
      }
      const scope = members.length > 0 ? name.toLowerCase() : '';
      const varName = members[0] ?? name;
      const value =
        scope === 'session'
          ? state.session.getSessionVariable(varName)
          : scope === 'global'
            ? GlobalSettings.getGlobalVariable(varName)
            : (state.session.getSessionVariable(varName) ??
              GlobalSettings.getGlobalVariable(varName));
      return value ? { type: valueTypeToMysqlType(value.type) } : null;
    }
    case 'case': {
      const results = (expr as Case).args
        .map((arg) => arg.result)
        .filter((result) => !isNullLiteral(result));
      if (results.length === 0) {
        return { type: 'NULL' };
      }
      const types = results.map((result) => getExprMysqlType(result, state));
      if (types.some((info) => !info)) {
        return null;
      }
      const names = types.map((info) => info?.type ?? 'VARCHAR');
      const [first] = types;
      if (results.every(isOversizedBigintLiteral)) {
        return { type: 'BIGINT' };
      }
      if (
        names.every((t) => t === names[0]) &&
        !results.some(isOversizedBigintLiteral)
      ) {
        return first ?? null;
      }
      if (names.every((t) => TEMPORAL_TYPES.has(t))) {
        return { type: 'DATETIME' };
      }
      if (names.some((t) => STRING_TYPES.has(t))) {
        return { type: 'VARCHAR' };
      }
      if (names.includes('DOUBLE')) {
        return { type: 'DOUBLE' };
      }
      if (results.some(isOversizedBigintLiteral) || names.includes('DECIMAL')) {
        return { type: 'DECIMAL' };
      }
      return { type: 'BIGINT' };
    }
    case 'assign':
      return getExprMysqlType((expr as { right?: unknown }).right, state);
    case 'cast': {
      const cast = expr as Cast;
      const target = cast.target[0] as CastTarget | undefined;
      if (target?.dataType.toUpperCase() !== 'CHAR') {
        return targetMysqlType(target);
      }
      const operand = getExprMysqlType(cast.expr, state);
      if (target.length !== undefined) {
        return { type: 'VARCHAR', length: target.length * 4 };
      }
      if (operand?.type === 'JSON') {
        return { type: 'LONGTEXT', length: MAX_LONGBLOB_BYTES };
      }
      if (operand?.type === 'DOUBLE') {
        return { type: 'VARCHAR', length: MAX_DOUBLE_CHARS * 4 };
      }
      if (
        operand?.type === 'DECIMAL' &&
        operand.precision !== undefined &&
        operand.scale !== undefined
      ) {
        const width = operand.precision + 1 + (operand.scale > 0 ? 1 : 0);
        return { type: 'VARCHAR', length: width * 4 };
      }
      if (
        operand?.type !== undefined &&
        INTEGER_COLUMN_LENGTH[operand.type] !== undefined &&
        operand.length !== undefined
      ) {
        return { type: 'VARCHAR', length: operand.length * 4 };
      }
      const isStringOperand =
        operand?.type === 'VARCHAR' || operand?.type === 'CHAR';
      return {
        type: 'VARCHAR',
        length: isStringOperand ? operand.length : undefined,
      };
    }
    case 'function': {
      const fn = expr as FunctionExpr & { returning?: CastTarget };
      const rule = functionRules[getFunctionName(fn.name).toLowerCase()];
      return rule ? rule(fn.args?.value ?? [], state, fn.returning) : null;
    }
    case 'aggr_func': {
      const aggr = expr as AggrFunc;
      const rule = aggregateRules[getFunctionName(aggr.name).toLowerCase()];
      return rule ? rule([aggr.args.expr], state) : null;
    }
    default:
      return null;
  }
}

function _binaryMysqlType(
  expr: Binary,
  state: EvaluationState
): MysqlTypeInfo | null {
  const op = expr.operator.toUpperCase();
  if (op === '->') {
    return { type: 'JSON', length: MAX_JSON_BYTES };
  }
  if (op === '->>') {
    return { type: 'LONGTEXT', length: MAX_LONGBLOB_BYTES };
  }
  if (BOOLEAN_OPERATORS.has(op) || op === 'IS') {
    return { type: 'BIGINT', length: 1 };
  }
  const left = getExprMysqlType(expr.left, state);
  const right = getExprMysqlType(expr.right, state);
  if (BITWISE_OPERATORS.has(op)) {
    return { type: 'BIGINT', length: 21 };
  }
  if (!ARITHMETIC_OPERATORS.has(op)) {
    return { type: 'BIGINT', length: _integerOperatorLength(op, left, right) };
  }
  if (isNullLiteral(expr.left) || isNullLiteral(expr.right)) {
    return { type: 'DOUBLE' };
  }
  if (isIntervalExpr(expr.right)) {
    return _intervalArithmeticType(expr.right, left);
  }
  if (!left || !right) {
    return null;
  }
  const types = [left.type, right.type];
  const scale = _arithmeticScale(op, left, right);
  if (types.some((t) => STRING_TYPES.has(t)) || types.includes('DOUBLE')) {
    return { type: 'DOUBLE', scale, length: COMPUTED_DOUBLE_LENGTH };
  }
  if (op === '/' && !types.includes('DOUBLE')) {
    return { type: 'DECIMAL', scale };
  }
  if (types.includes('DECIMAL') && op !== '/') {
    const lp = left.precision ?? INTEGER_PRECISION[left.type];
    const rp = right.precision ?? INTEGER_PRECISION[right.type];
    const ls = left.scale ?? 0;
    const rs = right.scale ?? 0;
    const precision =
      lp === undefined || rp === undefined
        ? undefined
        : op === '*'
          ? lp + rp
          : Math.max(lp - ls, rp - rs) + Math.max(ls, rs) + 1;
    return { type: 'DECIMAL', precision, scale };
  }
  if (types.includes('DECIMAL')) {
    return { type: 'DECIMAL', scale };
  }
  return { type: 'BIGINT', length: _integerOperatorLength(op, left, right) };
}

function _integerOperatorLength(
  op: string,
  left: MysqlTypeInfo | null,
  right: MysqlTypeInfo | null
): number | undefined {
  if (left?.length === undefined || right?.length === undefined) {
    return undefined;
  }
  if (op === '*') {
    return left.length + right.length - 1;
  }
  if (op === '+' || op === '-') {
    return Math.max(left.length, right.length) + 1;
  }
  return Math.max(left.length, right.length);
}

function _userVariableType(valueType: ValueType): MysqlTypeInfo {
  switch (valueType) {
    case 'bool':
    case 'long':
    case 'longlong':
      return { type: 'BIGINT', length: 21 };
    case 'double':
      return { type: valueTypeToMysqlType(valueType) };
    case 'number':
      return { type: 'DECIMAL', precision: 65, scale: 30 };
    case 'null':
      return { type: 'TEXT', length: 16777215 };
    case 'datetime':
    case 'date':
    case 'time':
    case 'interval':
      return { type: 'TEXT', length: 16777215, wire: 'MEDIUM_BLOB' };
    default:
      return { type: 'LONGTEXT', length: 67108860 };
  }
}

function isIntervalExpr(expr: unknown): expr is Interval {
  return (
    typeof expr === 'object' &&
    expr !== null &&
    'type' in expr &&
    expr.type === 'interval'
  );
}

function _intervalArithmeticType(
  interval: Interval,
  base: MysqlTypeInfo | null
): MysqlTypeInfo | null {
  if (!base) {
    return null;
  }
  if (base.type === 'DATE' && SUB_DAY_UNITS.has(interval.unit)) {
    return { type: 'DATETIME' };
  }
  if (base.type === 'TIME' && !SUB_DAY_UNITS.has(interval.unit)) {
    return { type: 'DATETIME' };
  }
  return TEMPORAL_TYPES.has(base.type) ? { type: base.type } : { type: 'CHAR' };
}

export function isNullLiteral(expr: unknown): boolean {
  return (
    typeof expr === 'object' &&
    expr !== null &&
    'type' in expr &&
    expr.type === 'null'
  );
}

const BOOLEAN_OPERATORS = new Set([
  '=',
  '<>',
  '!=',
  '<',
  '<=',
  '>',
  '>=',
  '<=>',
  'LIKE',
  'NOT LIKE',
  'IN',
  'NOT IN',
  'BETWEEN',
  'NOT BETWEEN',
  'AND',
  'OR',
  'XOR',
  '&&',
  '||',
  'IS NOT',
  'MEMBER OF',
]);

const INTEGER_COLUMN_LENGTH: Record<string, number | undefined> = {
  INT: 11,
  TINYINT: 4,
  BOOL: 4,
  BOOLEAN: 4,
  SMALLINT: 6,
  MEDIUMINT: 9,
  BIGINT: 20,
  YEAR: 4,
};

const MAX_DOUBLE_CHARS = 22;

const COMPUTED_DOUBLE_LENGTH = 23;

const INTEGER_PRECISION: Partial<Record<MysqlType, number>> = {
  INT: 11,
  BIGINT: 20,
};

function _arithmeticScale(
  op: string,
  left: MysqlTypeInfo,
  right: MysqlTypeInfo
): number | undefined {
  if (left.scale === undefined || right.scale === undefined) {
    return undefined;
  }
  return op === '*'
    ? left.scale + right.scale
    : Math.max(left.scale, right.scale);
}

function _columnRefMysqlType(
  expr: ColumnRef,
  state: EvaluationState
): MysqlTypeInfo | null {
  const refInfo = state.columnRefMap?.get(expr);
  if (!refInfo?.from) {
    return null;
  }
  const info = state.tableInfoMap?.get(refInfo.from);
  const columnName = info?.isCaseSensitive
    ? String(expr.column)
    : String(expr.column).toLowerCase();
  const column = info?.columns.find((c) =>
    info.isCaseSensitive ? c.name === columnName : c.name_lc === columnName
  );
  const isJsonCollated =
    expr.collate && (column?.mysqlType ?? 'JSON') === 'JSON';
  const isCharColumn =
    column !== undefined &&
    (column.mysqlType === 'CHAR' || column.mysqlType === 'VARCHAR');
  const length =
    isCharColumn && column.length !== undefined
      ? column.length * 4
      : (column?.displayLength ??
        column?.length ??
        INTEGER_COLUMN_LENGTH[column?.mysqlType ?? '']);
  const columnType =
    column?.mysqlType === 'NUMERIC'
      ? 'DECIMAL'
      : column?.mysqlType === 'REAL'
        ? 'DOUBLE'
        : column?.mysqlType;
  return {
    type: isJsonCollated ? 'LONGTEXT' : (columnType ?? 'JSON'),
    length: isJsonCollated ? 4294967295 : length,
    precision: column?.precision,
    scale:
      column?.scale ??
      column?.fsp ??
      (column?.mysqlType === 'INT' ? 0 : undefined),
  };
}

export function targetMysqlType(
  target: CastTarget | undefined
): MysqlTypeInfo | null {
  const dataType = target?.dataType.toUpperCase();
  switch (dataType) {
    case 'CHAR':
    case 'VARCHAR':
      return { type: 'VARCHAR' };
    case 'JSON':
      return { type: 'JSON', length: MAX_JSON_BYTES };
    case 'SIGNED':
    case 'UNSIGNED':
      return { type: 'BIGINT', length: 21 };
    case 'DECIMAL':
      return {
        type: 'DECIMAL',
        precision: target?.length ?? 10,
        scale: target?.scale ?? 0,
      };
    case 'DOUBLE':
    case 'FLOAT':
    case 'REAL':
      return { type: 'DOUBLE', length: COMPUTED_DOUBLE_LENGTH };
    case 'DATE':
      return { type: 'DATE' };
    case 'DATETIME':
      return { type: 'DATETIME', scale: target?.length ?? 0 };
    case 'TIME':
      return { type: 'TIME' };
    default:
      return null;
  }
}
