import {
  MAX_PACKET_BYTES,
  MAX_STRING_BYTES,
} from '../../../constants/string_limits';
import { isParsableDateTimeString } from '../../helpers/sql_conversion';

import {
  SUB_DAY_UNITS,
  getExprMysqlType,
  isNullLiteral,
  targetMysqlType,
} from './mysql_type_expression';

import type { MysqlType } from '../../types/value_type';
import type { EvaluationState } from '../evaluate';
import type { CastTarget, MysqlTypeInfo } from './mysql_type_expression';

export type FunctionRule = (
  args: unknown[],
  state: EvaluationState,
  returning?: CastTarget
) => MysqlTypeInfo | null;

type Family =
  | 'int'
  | 'bigint'
  | 'year'
  | 'bool'
  | 'decimal'
  | 'double'
  | 'char'
  | 'varchar'
  | 'binary'
  | 'text'
  | 'json'
  | 'date'
  | 'datetime'
  | 'time';

const familyByMysqlType: Record<string, Family> = {
  TINYINT: 'int',
  SMALLINT: 'int',
  MEDIUMINT: 'int',
  INT: 'int',
  INTEGER: 'int',
  BIGINT: 'bigint',
  YEAR: 'year',
  BOOL: 'bool',
  BOOLEAN: 'bool',
  DECIMAL: 'decimal',
  NUMERIC: 'decimal',
  DOUBLE: 'double',
  CHAR: 'char',
  VARCHAR: 'varchar',
  VARBINARY: 'binary',
  TEXT: 'text',
  JSON: 'json',
  DATE: 'date',
  DATETIME: 'datetime',
  TIME: 'time',
};

const INTEGER_FAMILIES = new Set<Family>(['int', 'bigint', 'year', 'bool']);
const EXACT_FAMILIES = new Set<Family>([...INTEGER_FAMILIES, 'decimal']);
const NUMERIC_FAMILIES = new Set<Family>([...EXACT_FAMILIES, 'double']);
const TEMPORAL_FAMILIES = new Set<Family>(['date', 'datetime', 'time']);
const STRING_FAMILIES = new Set<Family>([
  'char',
  'varchar',
  'binary',
  'text',
  'json',
]);

const NULLIF_RESULT: Record<Family, MysqlType> = {
  int: 'INT',
  bigint: 'BIGINT',
  year: 'VARCHAR',
  bool: 'TINYINT',
  decimal: 'DECIMAL',
  double: 'DOUBLE',
  char: 'CHAR',
  varchar: 'VARCHAR',
  binary: 'VARCHAR',
  text: 'TEXT',
  json: 'JSON',
  date: 'VARCHAR',
  datetime: 'VARCHAR',
  time: 'VARCHAR',
};

function familyOf(expr: unknown, state: EvaluationState): Family | undefined {
  const info = getExprMysqlType(expr, state);
  return info ? familyByMysqlType[info.type] : undefined;
}

function familiesOf(args: unknown[], state: EvaluationState): Family[] | null {
  const families = args.map((arg) => familyOf(arg, state));
  return families.every((f): f is Family => f !== undefined) ? families : null;
}

function preserveNumericRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  if (isNullLiteral(args[0])) {
    return { type: 'DOUBLE' };
  }
  const info = getExprMysqlType(args[0], state);
  if (!info) {
    return null;
  }
  const family = familyByMysqlType[info.type];
  if (family === 'decimal') {
    return { type: 'DECIMAL', precision: info.precision, scale: info.scale };
  }
  return {
    type: family && INTEGER_FAMILIES.has(family) ? 'BIGINT' : 'DOUBLE',
    length: info.length,
  };
}

function roundRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  const info = preserveNumericRule(args, state);
  return info?.type === 'BIGINT' ? { type: 'BIGINT', length: 21 } : info;
}

function integerResultRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  if (isNullLiteral(args[0])) {
    return { type: 'DOUBLE' };
  }
  const family = familyOf(args[0], state);
  if (!family) {
    return null;
  }
  return { type: EXACT_FAMILIES.has(family) ? 'BIGINT' : 'DOUBLE', length: 21 };
}

function coalesceRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  const families = familiesOf(
    args.filter((arg) => (arg as { type?: string }).type !== 'null'),
    state
  );
  if (!families) {
    return null;
  }
  if (families.length === 0) {
    return { type: 'NULL' };
  }
  if (families.includes('json')) {
    return families.every((f) => f === 'json')
      ? { type: 'JSON', length: MAX_JSON_BYTES }
      : { type: 'LONGTEXT', length: MAX_LONGBLOB_BYTES };
  }
  if (families.includes('text')) {
    return { type: 'TEXT' };
  }
  if (families.every((f) => NUMERIC_FAMILIES.has(f))) {
    if (families.includes('double')) {
      return { type: 'DOUBLE' };
    }
    if (families.includes('decimal')) {
      const infos = args.map((arg) => getExprMysqlType(arg, state));
      const intDigits = Math.max(
        0,
        ...infos.map((info) =>
          info?.type === 'DECIMAL'
            ? (info.precision ?? 0) - (info.scale ?? 0)
            : (info?.precision ?? info?.length ?? 0)
        )
      );
      const scale = Math.max(0, ...infos.map((info) => info?.scale ?? 0));
      return {
        type: 'DECIMAL',
        length: Math.max(1, intDigits) + (scale > 0 ? scale + 1 : 0) + 1,
      };
    }
    const length = Math.max(
      0,
      ...args.map((arg) => getExprMysqlType(arg, state)?.length ?? 0)
    );
    if (families.includes('bigint')) {
      return { type: 'BIGINT', length };
    }
    if (families.includes('int')) {
      return { type: 'INT', length };
    }
    return { type: families.every((f) => f === 'year') ? 'YEAR' : 'TINYINT' };
  }
  if (families.every((f) => TEMPORAL_FAMILIES.has(f))) {
    if (families.every((f) => f === 'time')) {
      return { type: 'TIME' };
    }
    return { type: families.every((f) => f === 'date') ? 'DATE' : 'DATETIME' };
  }
  const hasVarchar = families.some((f) => f === 'varchar' || f === 'binary');
  const mixesNumericAndTemporal =
    families.some((f) => NUMERIC_FAMILIES.has(f)) &&
    families.some((f) => TEMPORAL_FAMILIES.has(f));
  const length = Math.max(
    0,
    ...args.map((arg) => concatPartLength(getExprMysqlType(arg, state)) ?? 0)
  );
  return {
    type: hasVarchar || mixesNumericAndTemporal ? 'VARCHAR' : 'CHAR',
    length,
  };
}

export const aggregateRules: Record<string, FunctionRule> = {
  count: bigintRule(21),
  sum: (args, state) => {
    if (isNullLiteral(args[0])) {
      return { type: 'DOUBLE' };
    }
    const family = familyOf(args[0], state);
    if (!family) {
      return null;
    }
    return {
      type:
        EXACT_FAMILIES.has(family) || TEMPORAL_FAMILIES.has(family)
          ? 'DECIMAL'
          : 'DOUBLE',
    };
  },
  avg: (args, state) => {
    if (isNullLiteral(args[0])) {
      return { type: 'DOUBLE' };
    }
    const family = familyOf(args[0], state);
    if (!family) {
      return null;
    }
    return { type: EXACT_FAMILIES.has(family) ? 'DECIMAL' : 'DOUBLE' };
  },
  max: sameAsFirstArg,
  min: sameAsFirstArg,
  bit_and: bigintRule(21),
  bit_or: bigintRule(21),
  bit_xor: bigintRule(21),
  std: returnsDouble,
  stddev: returnsDouble,
  stddev_pop: returnsDouble,
  stddev_samp: returnsDouble,
  variance: returnsDouble,
  var_pop: returnsDouble,
  var_samp: returnsDouble,
  json_arrayagg: returnsJson,
  json_objectagg: returnsJson,
};

function sameAsFirstArg(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  return getExprMysqlType(args[0], state);
}

function returnsBigint(): MysqlTypeInfo {
  return { type: 'BIGINT' };
}

function bigintRule(length: number): FunctionRule {
  return () => ({ type: 'BIGINT', length });
}

function _isLiteralCount(arg: { type?: string } | undefined): boolean {
  return (
    arg?.type === 'number' ||
    arg?.type === 'bool' ||
    arg?.type === 'double_quote_string' ||
    arg?.type === 'single_quote_string'
  );
}

const MAX_LONGBLOB_BYTES = 4294967295;
export const MAX_JSON_BYTES = 4294967292;

function returnsPaddedString(args: unknown[]): MysqlTypeInfo {
  const count = args[1] as { type?: string; value?: unknown };
  if (!isNullLiteral(args[0])) {
    return { type: 'VARCHAR', length: paddedCountBytes(count) };
  }
  if (_isLiteralCount(count) && Math.round(Number(count.value) || 0) >= 0) {
    return { type: 'VARCHAR', length: Math.round(Number(count.value) || 0) };
  }
  return { type: 'VARCHAR', length: 4194304, wire: 'LONG_BLOB' };
}

function returnsSpace(args: unknown[]): MysqlTypeInfo {
  if (isNullLiteral(args[0])) {
    return { type: 'VARCHAR', length: 0 };
  }
  const count = args[0] as { type?: string; value?: unknown };
  if (_isLiteralCount(count) && Number(count.value) < 0) {
    return { type: 'VARCHAR', length: 0 };
  }
  return { type: 'VARCHAR', length: paddedCountBytes(count) };
}

function paddedCountBytes(count: { type?: string; value?: unknown }): number {
  if (!_isLiteralCount(count)) {
    return MAX_PACKET_BYTES;
  }
  const n = Math.round(Number(count.value) || 0);
  if (n < 0) {
    return MAX_PACKET_BYTES / 4;
  }
  return Math.min(n * 4, MAX_STRING_BYTES);
}

function hexRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  if (isNullLiteral(args[0])) {
    return { type: 'VARCHAR', length: 0 };
  }
  const info = getExprMysqlType(args[0], state);
  if (!info) {
    return returnsVarchar();
  }
  const family = familyByMysqlType[info.type];
  if (info.type === 'JSON') {
    return { type: 'VARCHAR', length: MAX_LONGBLOB_BYTES };
  }
  if (family && TEMPORAL_FAMILIES.has(family)) {
    return { type: 'VARCHAR', length: HEX_TEMPORAL_LENGTH[info.type] };
  }
  if (family && NUMERIC_FAMILIES.has(family)) {
    return { type: 'VARCHAR', length: 64 };
  }
  return info.length === undefined
    ? returnsVarchar()
    : { type: 'VARCHAR', length: info.length * 8 };
}

const HEX_TEMPORAL_LENGTH: Partial<Record<MysqlType, number>> = {
  DATE: 80,
  DATETIME: 152,
  TIME: 80,
};

function returnsVarchar(): MysqlTypeInfo {
  return { type: 'VARCHAR' };
}

function returnsDouble(): MysqlTypeInfo {
  return { type: 'DOUBLE' };
}

function returnsJson(): MysqlTypeInfo {
  return { type: 'JSON', length: MAX_JSON_BYTES };
}

function valueSelectRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  const info = coalesceRule(args, state);
  return info?.type === 'TINYINT' ? { type: 'INT' } : info;
}

function greatestLeastRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  if (args.every((arg) => isNullLiteral(arg))) {
    return { type: 'NULL' };
  }
  const info = valueSelectRule(args, state);
  return info?.type === 'JSON'
    ? { type: 'VARCHAR', length: MAX_JSON_BYTES, wire: 'VAR_STRING' }
    : info;
}

const DATETIME_PREFIX =
  /^(\d{4}-\d{1,2}-\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)(\.\d+)?/;
const TIME_INTEGER = /^\d+:\d{2}:\d{2}(?:$|[^\d.]|\.\d0*$|\.\d\D)/;

const DATE_ARITHMETIC_CHAR: MysqlTypeInfo = {
  type: 'CHAR',
  length: 116,
  wire: 'STRING',
};

function dateArithmeticRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  if (isNullLiteral(args[0])) {
    return DATE_ARITHMETIC_CHAR;
  }
  const info = getExprMysqlType(args[0], state);
  if (!info) {
    return null;
  }
  const interval = args[1] as { type?: string; unit?: string } | undefined;
  const subDay =
    interval?.type === 'interval' && SUB_DAY_UNITS.has(interval.unit ?? '');
  if (info.type === 'TIME') {
    return subDay ? { type: 'TIME' } : { type: 'DATETIME' };
  }
  if (info.type === 'DATE') {
    return subDay ? { type: 'DATETIME' } : { type: 'DATE' };
  }
  if (info.type === 'DATETIME') {
    return { type: 'DATETIME' };
  }
  return DATE_ARITHMETIC_CHAR;
}

const BLOB_TEXT_TYPES = new Set<MysqlType>([
  'TEXT',
  'MEDIUMTEXT',
  'LONGTEXT',
  'JSON',
]);

const NUMERIC_TEXT_TYPES = new Set<MysqlType>(['INT', 'BIGINT', 'DECIMAL']);

function sameLengthVarchar(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo {
  const info = getExprMysqlType(args[0], state);
  if (info && BLOB_TEXT_TYPES.has(info.type)) {
    const bytes = info.length ?? MAX_LONGBLOB_BYTES;
    return { type: 'LONGTEXT', length: bytes };
  }
  return { type: 'VARCHAR', length: info?.length };
}

function substringRule(
  args: unknown[],
  state: EvaluationState,
  countIndex: number
): MysqlTypeInfo {
  const info = sameLengthVarchar(args, state);
  const count = args[countIndex] as { type?: string; value?: unknown };
  if (!_isLiteralCount(count) || info.length === undefined) {
    return info;
  }
  const bytes = Math.max(Math.round(Number(count.value) || 0), 0) * 4;
  return bytes < info.length ? { type: 'VARCHAR', length: bytes } : info;
}

function concatPartLength(info: MysqlTypeInfo | null): number | undefined {
  if (info?.length === undefined) {
    return undefined;
  }
  return NUMERIC_TEXT_TYPES.has(info.type) ? info.length * 4 : info.length;
}

function concatRule(
  args: unknown[],
  state: EvaluationState,
  separated: boolean
): MysqlTypeInfo {
  const infos = args.map((arg) => getExprMysqlType(arg, state));
  const values = separated ? infos.slice(1) : infos;
  const separatorBytes = separated
    ? (concatPartLength(infos[0] ?? null) ?? 0) * Math.max(values.length - 1, 0)
    : 0;
  const hasBlob = values.some((info) => info && BLOB_TEXT_TYPES.has(info.type));
  if (hasBlob) {
    const total = values.reduce<number>((sum, info) => {
      const bytes =
        info && BLOB_TEXT_TYPES.has(info.type)
          ? (info.length ?? MAX_LONGBLOB_BYTES)
          : (concatPartLength(info) ?? 0);
      return sum + bytes;
    }, separatorBytes);
    return { type: 'LONGTEXT', length: total };
  }
  const lengths = values.map(concatPartLength);
  if (lengths.some((len) => len === undefined)) {
    return { type: 'VARCHAR', length: undefined };
  }
  const total = lengths.reduce<number>(
    (sum, len) => sum + (len ?? 0),
    separatorBytes
  );
  return { type: 'VARCHAR', length: total };
}

function lagLeadRule(
  args: unknown[],
  state: EvaluationState
): MysqlTypeInfo | null {
  if (args.length < 3) {
    const info = getExprMysqlType(args[0], state);
    return info?.type === 'INT'
      ? { type: 'BIGINT', length: info.length }
      : info;
  }
  return coalesceRule([args[0], args[2]], state);
}

export const functionRules: Record<string, FunctionRule> = {
  lower: sameLengthVarchar,
  lcase: sameLengthVarchar,
  upper: sameLengthVarchar,
  ucase: sameLengthVarchar,
  date: () => ({ type: 'DATE' }),
  date_add: dateArithmeticRule,
  date_sub: dateArithmeticRule,
  adddate: dateArithmeticRule,
  subdate: dateArithmeticRule,
  time: () => ({ type: 'TIME' }),
  unix_timestamp: (args, state) => {
    const arg = args[0] as { type?: string; value?: unknown } | undefined;
    const isStringArg =
      arg?.type === 'single_quote_string' ||
      arg?.type === 'double_quote_string';
    const argInfo = getExprMysqlType(arg, state);
    if (isStringArg) {
      const text = String(arg.value ?? '');
      const datetime = DATETIME_PREFIX.exec(text);
      if (datetime && isParsableDateTimeString(datetime[1] ?? '')) {
        const fraction = datetime[2];
        if (!fraction) {
          return { type: 'BIGINT', length: 21 };
        }
        const scale = Math.min(fraction.length - 1, 6);
        return { type: 'DECIMAL', precision: 11 + scale, scale };
      }
      if (TIME_INTEGER.test(text)) {
        return { type: 'BIGINT', length: 21 };
      }
      return { type: 'DECIMAL', precision: 17, scale: 6 };
    }
    const isScaledDecimal =
      argInfo?.type === 'DECIMAL' && (argInfo.scale ?? 0) > 0;
    const isFractionalDatetime =
      argInfo?.type === 'DATETIME' && (argInfo.scale ?? 0) > 0;
    const isDecimal =
      isFractionalDatetime || isScaledDecimal || argInfo?.type === 'JSON';
    return isDecimal ? { type: 'DECIMAL' } : { type: 'BIGINT', length: 21 };
  },
  bit_length: bigintRule(10),
  bit_count: bigintRule(21),
  crc32: bigintRule(10),
  find_in_set: bigintRule(3),
  field: bigintRule(3),
  inet_aton: returnsBigint,
  is_uuid: returnsBigint,
  to_days: bigintRule(8),
  to_seconds: returnsBigint,
  time_to_sec: bigintRule(10),
  sleep: returnsBigint,
  makedate: () => ({ type: 'DATE' }),
  from_days: () => ({ type: 'DATE' }),
  sec_to_time: () => ({ type: 'TIME' }),
  maketime: () => ({ type: 'TIME' }),
  length: bigintRule(10),
  char_length: bigintRule(10),
  character_length: bigintRule(10),
  row_number: returnsBigint,
  lag: lagLeadRule,
  lead: lagLeadRule,
  rank: returnsBigint,
  dense_rank: returnsBigint,
  concat: (args, state) => concatRule(args, state, false),
  concat_ws: (args, state) => concatRule(args, state, true),
  left: (args, state) => substringRule(args, state, 1),
  right: (args, state) => substringRule(args, state, 1),
  trim: sameLengthVarchar,
  reverse: sameLengthVarchar,
  replace: sameLengthVarchar,
  substring: (args, state) => substringRule(args, state, 2),
  lpad: returnsPaddedString,
  repeat: (args, state) => {
    const count = args[1] as { type?: string; value?: unknown } | undefined;
    if (isNullLiteral(args[0])) {
      return _isLiteralCount(count)
        ? { type: 'VARCHAR', length: 0 }
        : returnsPaddedString(args);
    }
    const info = getExprMysqlType(args[0], state);
    const strLength = concatPartLength(info);
    const n = Math.round(Number(count?.value) || 0);
    if (info?.type === 'JSON' && _isLiteralCount(count)) {
      return { type: 'LONGTEXT', length: n === 0 ? 0 : MAX_STRING_BYTES };
    }
    if (!_isLiteralCount(count) || strLength === undefined) {
      return returnsPaddedString(args);
    }
    if (n < 0 && strLength > 0) {
      return returnsPaddedString(args);
    }
    return {
      type: 'VARCHAR',
      length: Math.min(strLength * Math.max(n, 0), MAX_STRING_BYTES),
    };
  },
  abs: preserveNumericRule,
  round: roundRule,
  floor: integerResultRule,
  ceil: integerResultRule,
  ceiling: integerResultRule,
  sqrt: returnsDouble,
  pow: returnsDouble,
  power: returnsDouble,
  exp: returnsDouble,
  ln: returnsDouble,
  degrees: returnsDouble,
  sign: bigintRule(21),
  ascii: bigintRule(3),
  ord: bigintRule(21),
  month: bigintRule(3),
  quarter: bigintRule(2),
  year: () => ({ type: 'YEAR', length: 4 }),
  hex: hexRule,
  oct: returnsVarchar,
  dayname: returnsVarchar,
  monthname: returnsVarchar,
  ltrim: sameLengthVarchar,
  rtrim: sameLengthVarchar,
  bin: returnsVarchar,
  space: returnsSpace,
  rpad: returnsPaddedString,
  substring_index: sameLengthVarchar,
  strcmp: bigintRule(2),
  hour: bigintRule(4),
  minute: bigintRule(3),
  second: bigintRule(3),
  datediff: bigintRule(9),
  day: bigintRule(3),
  dayofweek: bigintRule(2),
  dayofyear: bigintRule(4),
  dayofmonth: bigintRule(3),
  microsecond: bigintRule(21),
  json_valid: bigintRule(21),
  json_depth: bigintRule(21),
  json_length: bigintRule(21),
  json_type: returnsVarchar,
  json_unquote: (args, state) => {
    const arg = getExprMysqlType(args[0], state);
    return arg?.type === 'JSON'
      ? { type: 'LONGTEXT', length: MAX_LONGBLOB_BYTES }
      : { type: 'VARCHAR', length: arg?.length ?? 0 };
  },
  json_quote: returnsVarchar,
  json_array: returnsJson,
  json_object: returnsJson,
  json_extract: returnsJson,
  json_keys: returnsJson,
  json_contains: bigintRule(21),
  json_contains_path: bigintRule(21),
  json_set: returnsJson,
  json_insert: returnsJson,
  json_replace: returnsJson,
  json_remove: returnsJson,
  json_array_append: returnsJson,
  json_array_insert: returnsJson,
  json_merge: returnsJson,
  json_merge_patch: returnsJson,
  json_merge_preserve: returnsJson,
  json_pretty: () => ({ type: 'LONGTEXT', length: 268435456 }),
  json_schema_validation_report: (args) =>
    isNullLiteral(args[0]) ? { type: 'NULL' } : returnsJson(),
  json_search: returnsJson,
  json_overlaps: bigintRule(1),
  json_schema_valid: (args) =>
    isNullLiteral(args[0]) ? { type: 'NULL' } : { type: 'BIGINT', length: 1 },
  json_storage_size: bigintRule(21),
  json_storage_free: bigintRule(21),
  json_value: (args, state, returning) => {
    if (returning?.dataType.toUpperCase() === 'YEAR') {
      return { type: 'YEAR' };
    }
    if (returning?.dataType.toUpperCase() === 'CHAR') {
      return returning.length === undefined
        ? { type: 'LONGTEXT', length: MAX_LONGBLOB_BYTES }
        : { type: 'VARCHAR', length: returning.length * 4 };
    }
    return returning ? targetMysqlType(returning) : returnsVarchar();
  },
  coercibility: returnsBigint,
  collation: returnsVarchar,
  greatest: greatestLeastRule,
  least: greatestLeastRule,
  if: (args, state) => {
    return valueSelectRule(args.slice(1), state);
  },
  weekday: bigintRule(2),
  not: returnsBigint,
  last_day: () => ({ type: 'DATE' }),
  octet_length: bigintRule(10),
  position: bigintRule(11),
  mid: (args, state) => substringRule(args, state, 2),
  date_format: returnsVarchar,
  from_unixtime: () => ({ type: 'DATETIME' }),
  now: () => ({ type: 'DATETIME' }),
  sysdate: () => ({ type: 'DATETIME' }),
  current_timestamp: () => ({ type: 'DATETIME' }),
  localtime: () => ({ type: 'DATETIME' }),
  localtimestamp: () => ({ type: 'DATETIME' }),
  curdate: () => ({ type: 'DATE' }),
  current_date: () => ({ type: 'DATE' }),
  curtime: () => ({ type: 'TIME' }),
  utc_timestamp: () => ({ type: 'DATETIME' }),
  utc_date: () => ({ type: 'DATE' }),
  utc_time: () => ({ type: 'TIME' }),
  current_time: () => ({ type: 'TIME' }),
  substr: (args, state) => substringRule(args, state, 2),
  week: bigintRule(3),
  weekofyear: bigintRule(3),
  yearweek: bigintRule(7),
  timestampdiff: bigintRule(21),
  isnull: bigintRule(1),
  get_lock: bigintRule(1),
  release_lock: bigintRule(1),
  is_free_lock: bigintRule(1),
  is_used_lock: bigintRule(21),
  release_all_locks: bigintRule(21),
  log: returnsDouble,
  cos: returnsDouble,
  sin: returnsDouble,
  tan: returnsDouble,
  acos: returnsDouble,
  asin: returnsDouble,
  atan: returnsDouble,
  atan2: returnsDouble,
  cot: returnsDouble,
  log2: returnsDouble,
  log10: returnsDouble,
  pi: returnsDouble,
  radians: returnsDouble,
  instr: bigintRule(11),
  locate: bigintRule(11),
  mod: (args, state) => {
    if (args.some((arg) => isNullLiteral(arg))) {
      return { type: 'DOUBLE' };
    }
    const families = familiesOf(args, state);
    if (!families) {
      return null;
    }
    if (families.some((f) => f === 'double' || STRING_FAMILIES.has(f))) {
      return { type: 'DOUBLE' };
    }
    return { type: families.includes('decimal') ? 'DECIMAL' : 'BIGINT' };
  },
  truncate: (args, state) => {
    if (isNullLiteral(args[0])) {
      return { type: 'DOUBLE' };
    }
    const families = familiesOf(
      args.filter((arg) => !isNullLiteral(arg)),
      state
    );
    if (!families) {
      return null;
    }
    if (families.some((f) => f === 'double' || STRING_FAMILIES.has(f))) {
      return { type: 'DOUBLE' };
    }
    return { type: families.includes('decimal') ? 'DECIMAL' : 'BIGINT' };
  },
  ifnull: coalesceRule,
  coalesce: coalesceRule,
  nullif: (args, state) => {
    if (isNullLiteral(args[0])) {
      return { type: 'NULL' };
    }
    const info = getExprMysqlType(args[0], state);
    const family = info ? familyByMysqlType[info.type] : undefined;
    return family
      ? {
          type: NULLIF_RESULT[family],
          length:
            family === 'int' || family === 'bigint' ? info?.length : undefined,
        }
      : null;
  },
};
