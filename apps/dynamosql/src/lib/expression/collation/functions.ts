import { CHARSETS, COLLATIONS } from '../../../constants/mysql';
import {
  CHARSET_DEFAULT_COLLATION_MAP,
  getCharset,
} from '../../helpers/charset';
import {
  getExprMysqlType,
  getUsingCharset,
} from '../mysql_type/mysql_type_expression';

import { COERCIBILITY } from './types';

import type { EvaluationState } from '../evaluate';
import type { CollateArgs, ExprArgument, ExprResult } from './types';

export type FunctionRule = (
  args: ExprArgument[],
  state: EvaluationState,
  collate: CollateArgs
) => ExprResult;

const BINARY_NUMERIC: ExprResult = [COLLATIONS.BINARY, COERCIBILITY.NUMERIC];

function numeric(): ExprResult {
  return BINARY_NUMERIC;
}

function constant(
  collation: COLLATIONS,
  coercibility: COERCIBILITY
): FunctionRule {
  return () => [collation, coercibility];
}

const jsonColumn = constant(COLLATIONS.UTF8MB4_BIN, COERCIBILITY.COLUMN_TYPE);
const jsonString = constant(COLLATIONS.UTF8MB4_BIN, COERCIBILITY.STRING);

function connectionCollation(
  _args: ExprArgument[],
  state: EvaluationState
): ExprResult {
  return [state.session.collationConnection, COERCIBILITY.STRING];
}

// Result takes the collation of the string arguments; falls back to the connection collation.
function stringResult(
  args: ExprArgument[],
  state: EvaluationState,
  collate: CollateArgs
): ExprResult {
  const [coll, coer] = collate(args, state);
  if (coer === COERCIBILITY.NUMERIC) {
    return connectionCollation(args, state);
  }
  return [coll, coer];
}

function quoteResult(
  args: ExprArgument[],
  state: EvaluationState,
  collate: CollateArgs
): ExprResult {
  const [coll, coer] = stringResult(args, state, collate);
  return coer === COERCIBILITY.IGNORABLE
    ? [state.session.collationConnection, coer]
    : [coll, coer];
}

// Result takes the collation of all arguments combined (MySQL aggregation).
function aggregateResult(
  args: ExprArgument[],
  state: EvaluationState,
  collate: CollateArgs
): ExprResult {
  return collate(args, state);
}

// Position-returning functions: the result is a number, but MySQL reports the string coercibility.
function positionResult(
  args: ExprArgument[],
  state: EvaluationState,
  collate: CollateArgs
): ExprResult {
  const [, coer] = collate(args, state);
  const coercibility =
    coer === COERCIBILITY.IGNORABLE || coer === COERCIBILITY.NUMERIC
      ? COERCIBILITY.STRING
      : coer;
  return [COLLATIONS.BINARY, coercibility];
}

// CONVERT(x USING cs) takes the default collation of cs; CONVERT(x, type) acts like CAST(x AS type).
const CONVERT_USING_COLLATION: Partial<Record<CHARSETS, COLLATIONS>> = {
  [CHARSETS.LATIN1]: COLLATIONS.LATIN1_SWEDISH_CI,
  [CHARSETS.UTF8MB4]: COLLATIONS.UTF8MB4_0900_AI_CI,
};

function convertResult(
  args: ExprArgument[],
  state: EvaluationState
): ExprResult {
  const [value, target] = args;
  const charset = getUsingCharset(value);
  if (charset) {
    const charsetId = getCharset(charset);
    return [
      CONVERT_USING_COLLATION[charsetId] ??
        CHARSET_DEFAULT_COLLATION_MAP[charsetId],
      COERCIBILITY.COLUMN_TYPE,
    ];
  }
  const dataType = target && 'dataType' in target ? target.dataType : undefined;
  switch (dataType?.toUpperCase()) {
    case 'CHAR':
      return [state.session.collationConnection, COERCIBILITY.COLUMN_TYPE];
    case 'BINARY':
      return [COLLATIONS.BINARY, COERCIBILITY.COLUMN_TYPE];
    case 'JSON':
      return [COLLATIONS.UTF8MB4_BIN, COERCIBILITY.COLUMN_TYPE];
    default:
      return BINARY_NUMERIC;
  }
}

const TEMPORAL_TYPES = new Set<string>([
  'DATE',
  'DATETIME',
  'TIMESTAMP',
  'TIME',
]);

function dateArithmeticResult(
  args: ExprArgument[],
  state: EvaluationState
): ExprResult {
  if (TEMPORAL_TYPES.has(getExprMysqlType(args[0], state).type)) {
    return numeric();
  }
  return connectionCollation(args, state);
}

export const functionRules: Record<string, FunctionRule | undefined> = {
  length: numeric,
  octet_length: numeric,
  char_length: numeric,
  character_length: numeric,
  bit_length: numeric,
  ascii: numeric,
  ord: numeric,
  strcmp: numeric,
  crc32: numeric,
  bit_count: numeric,
  find_in_set: numeric,
  abs: numeric,
  ceil: numeric,
  ceiling: numeric,
  floor: numeric,
  round: numeric,
  mod: numeric,
  pow: numeric,
  power: numeric,
  sqrt: numeric,
  sign: numeric,
  pi: numeric,
  degrees: numeric,
  radians: numeric,
  exp: numeric,
  ln: numeric,
  log: numeric,
  log2: numeric,
  log10: numeric,
  acos: numeric,
  asin: numeric,
  atan: numeric,
  atan2: numeric,
  cos: numeric,
  sin: numeric,
  tan: numeric,
  cot: numeric,
  truncate: numeric,
  rand: numeric,
  now: numeric,
  sysdate: numeric,
  localtime: numeric,
  localtimestamp: numeric,
  current_timestamp: numeric,
  curdate: numeric,
  current_date: numeric,
  curtime: numeric,
  current_time: numeric,
  utc_date: numeric,
  utc_time: numeric,
  utc_timestamp: numeric,
  from_unixtime: numeric,
  convert_tz: numeric,
  str_to_date: numeric,
  unix_timestamp: numeric,
  year: numeric,
  month: numeric,
  day: numeric,
  dayofmonth: numeric,
  hour: numeric,
  minute: numeric,
  second: numeric,
  dayofweek: numeric,
  dayofyear: numeric,
  weekday: numeric,
  quarter: numeric,
  microsecond: numeric,
  time_to_sec: numeric,
  to_days: numeric,
  to_seconds: numeric,
  period_add: numeric,
  period_diff: numeric,
  datediff: numeric,
  timestampdiff: numeric,
  connection_id: numeric,
  inet_aton: numeric,
  collation: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.STRING),
  coercibility: numeric,
  bin: connectionCollation,
  format_bytes: connectionCollation,
  format_pico_time: connectionCollation,
  oct: connectionCollation,
  conv: connectionCollation,
  space: connectionCollation,
  format: connectionCollation,
  quote: quoteResult,
  soundex: stringResult,
  inet_ntoa: connectionCollation,
  sha: connectionCollation,
  convert: convertResult,
  any_value: aggregateResult,
  name_const: (args, state, collate) => collate(args.slice(1), state),
  values: aggregateResult,
  database: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  schema: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  user: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  current_user: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  current_role: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  last_insert_id: numeric,
  row_count: numeric,
  benchmark: numeric,
  session_user: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  system_user: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  adddate: dateArithmeticResult,
  date_add: dateArithmeticResult,
  date_sub: dateArithmeticResult,
  subdate: dateArithmeticResult,
  addtime: dateArithmeticResult,
  subtime: dateArithmeticResult,
  timediff: numeric,
  timestamp: numeric,
  timestampadd: (args, state) => dateArithmeticResult(args.slice(2), state),
  date: numeric,
  time: numeric,
  last_day: numeric,
  makedate: numeric,
  maketime: numeric,
  sec_to_time: numeric,
  from_days: numeric,
  week: numeric,
  weekofyear: numeric,
  yearweek: numeric,
  isnull: numeric,
  not: numeric,
  sleep: numeric,
  row_number: numeric,
  rank: numeric,
  dense_rank: numeric,
  percent_rank: numeric,
  cume_dist: numeric,
  ntile: numeric,
  first_value: (args, state, collate) => collate(args.slice(0, 1), state),
  last_value: (args, state, collate) => collate(args.slice(0, 1), state),
  nth_value: (args, state, collate) => collate(args.slice(0, 1), state),
  lag: (args, state, collate) =>
    collate(
      args.filter((_arg, index) => index !== 1),
      state
    ),
  lead: (args, state, collate) =>
    collate(
      args.filter((_arg, index) => index !== 1),
      state
    ),
  get_lock: numeric,
  release_lock: numeric,
  is_free_lock: numeric,
  is_used_lock: numeric,
  release_all_locks: numeric,
  is_uuid: numeric,
  regexp_like: numeric,
  regexp_instr: numeric,
  regexp_substr: stringResult,
  regexp_replace: stringResult,
  locate: positionResult,
  position: positionResult,
  instr: positionResult,
  field: positionResult,
  interval: positionResult,
  concat: stringResult,
  concat_ws: stringResult,
  left: stringResult,
  right: stringResult,
  lower: stringResult,
  lcase: stringResult,
  upper: stringResult,
  ucase: stringResult,
  trim: stringResult,
  ltrim: stringResult,
  rtrim: stringResult,
  reverse: stringResult,
  repeat: stringResult,
  substring: stringResult,
  substr: stringResult,
  mid: stringResult,
  replace: stringResult,
  lpad: stringResult,
  rpad: stringResult,
  substring_index: stringResult,
  insert: stringResult,
  elt: stringResult,
  make_set: stringResult,
  export_set: stringResult,
  coalesce: aggregateResult,
  ifnull: aggregateResult,
  nullif: aggregateResult,
  greatest: aggregateResult,
  least: aggregateResult,
  if: (args, state, collate) => aggregateResult(args.slice(1), state, collate),
  date_format: connectionCollation,
  time_format: connectionCollation,
  dayname: connectionCollation,
  monthname: connectionCollation,
  md5: connectionCollation,
  sha1: connectionCollation,
  sha2: connectionCollation,
  to_base64: connectionCollation,
  hex: connectionCollation,
  char: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  unhex: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  from_base64: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  uuid: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.STRING),
  uuid_to_bin: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  bin_to_uuid: constant(COLLATIONS.UTF8MB4_GENERAL_CI, COERCIBILITY.STRING),
  uuid_short: numeric,
  random_bytes: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  compress: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  uncompress: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  uncompressed_length: numeric,
  aes_encrypt: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  aes_decrypt: constant(COLLATIONS.BINARY, COERCIBILITY.STRING),
  version: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.SYSTEM),
  charset: constant(COLLATIONS.UTF8_GENERAL_CI, COERCIBILITY.STRING),
  json_array: jsonColumn,
  json_object: jsonColumn,
  json_extract: jsonColumn,
  json_keys: jsonColumn,
  json_set: jsonColumn,
  json_insert: jsonColumn,
  json_replace: jsonColumn,
  json_remove: jsonColumn,
  json_array_append: jsonColumn,
  json_array_insert: jsonColumn,
  json_merge: jsonColumn,
  json_merge_patch: jsonColumn,
  json_merge_preserve: jsonColumn,
  json_search: jsonColumn,
  json_schema_validation_report: jsonColumn,
  json_unquote: jsonString,
  json_quote: jsonString,
  json_type: jsonString,
  json_pretty: jsonString,
  json_value: constant(COLLATIONS.UTF8MB4_0900_BIN, COERCIBILITY.STRING),
  json_contains: numeric,
  json_contains_path: numeric,
  json_depth: numeric,
  json_length: numeric,
  json_overlaps: numeric,
  json_schema_valid: numeric,
  json_storage_free: numeric,
  json_storage_size: numeric,
  json_valid: numeric,
};

export const aggregateRules: Record<string, FunctionRule | undefined> = {
  count: numeric,
  sum: numeric,
  avg: numeric,
  stddev_pop: numeric,
  std: numeric,
  stddev: numeric,
  stddev_samp: numeric,
  var_pop: numeric,
  variance: numeric,
  var_samp: numeric,
  bit_and: numeric,
  bit_or: numeric,
  bit_xor: numeric,
  min: aggregateResult,
  max: aggregateResult,
  group_concat: stringResult,
  json_arrayagg: jsonColumn,
  json_objectagg: jsonColumn,
};
