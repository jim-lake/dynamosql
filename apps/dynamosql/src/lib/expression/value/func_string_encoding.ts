import { createHash, randomUUID } from 'node:crypto';

import { COLLATIONS } from '../../../constants/mysql';
import {
  FAMILY_BY_MYSQL_TYPE,
  INTEGER_FAMILIES,
  NUMERIC_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import {
  convertBigInt,
  convertNum,
  convertString,
} from '../../helpers/sql_conversion';
import { getExprCoercibility, getExprCollation } from '../collation';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { ExprArgument } from '../collation/types';
import type { GetValueResult, RowFunc } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

const UUID_BODY =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const UUID_PATTERN = new RegExp(`^(${UUID_BODY}|\\{${UUID_BODY}\\})$`, 'i');

const COLLATION_NAMES: Partial<Record<COLLATIONS, string>> = {
  [COLLATIONS.UTF8_GENERAL_CI]: 'utf8mb3_general_ci',
};

const QUOTE_ESCAPES: Partial<Record<string, string>> = {
  '\0': '\\0',
  '\\': '\\\\',
  "'": "\\'",
  '\x1a': '\\Z',
};

const SHA2_ALGORITHMS: Partial<Record<number, string>> = {
  0: 'sha256',
  224: 'sha224',
  256: 'sha256',
  384: 'sha384',
  512: 'sha512',
};

const SOUNDEX_CODES: Partial<Record<string, string>> = {
  B: '1',
  F: '1',
  P: '1',
  V: '1',
  C: '2',
  G: '2',
  J: '2',
  K: '2',
  Q: '2',
  S: '2',
  X: '2',
  Z: '2',
  D: '3',
  T: '3',
  L: '4',
  M: '5',
  N: '5',
  R: '6',
};

function staticOrThrow(compute: () => unknown): GetValueResult {
  try {
    return { kind: 'static', value: compute() };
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

function requireMysqlType(expr: unknown, state: CompileState): void {
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
}

function bytesOf(
  expr: unknown,
  state: CompileState
): (value: unknown) => Buffer | null {
  const info = getExprMysqlType(expr, state);
  const { timeZone } = state.session;
  if (info && FAMILY_BY_MYSQL_TYPE[info.type] === 'binary') {
    return (value) => (value === null ? null : Buffer.from(value as string));
  }
  const decimals = info?.type === 'DECIMAL' ? info.scale : undefined;
  return (value) => {
    const text = convertString({ value, decimals, timeZone });
    return text === null ? null : Buffer.from(text, 'utf8');
  };
}

function compileUnary(
  expr: FunctionExpr,
  state: CompileState,
  convert: (value: unknown) => unknown
): GetValueResult {
  assertArgCount(expr, 1);
  requireMysqlType(expr, state);
  const arg = getValue(expr.args.value[0], state);
  if (arg.kind === 'static') {
    return { kind: 'static', value: convert(arg.value) };
  }
  return {
    kind: 'row',
    func: (runState, row) => convert(arg.func(runState, row)),
  };
}

function digest(
  expr: FunctionExpr,
  state: CompileState,
  algorithm: string
): GetValueResult {
  assertArgCount(expr, 1);
  const toBytes = bytesOf(expr.args.value[0], state);
  return compileUnary(expr, state, (value) => {
    const bytes = toBytes(value);
    return bytes === null
      ? null
      : createHash(algorithm).update(bytes).digest('hex');
  });
}

function hex(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const operand = getExprMysqlType(expr.args.value[0], state);
  const family = operand && FAMILY_BY_MYSQL_TYPE[operand.type];
  if (family && NUMERIC_FAMILIES.has(family)) {
    const toInteger = INTEGER_FAMILIES.has(family)
      ? convertBigInt
      : (value: unknown): bigint | null => {
          const num = convertNum(value);
          return num === null
            ? null
            : BigInt(Math.sign(num) * Math.round(Math.abs(num)));
        };
    return compileUnary(expr, state, (value) => {
      const integer = toInteger(value);
      return integer === null
        ? null
        : (integer < 0n ? (1n << 64n) + integer : integer)
            .toString(16)
            .toUpperCase();
    });
  }
  const toBytes = bytesOf(expr.args.value[0], state);
  return compileUnary(
    expr,
    state,
    (value) => toBytes(value)?.toString('hex').toUpperCase() ?? null
  );
}

function unhex(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileUnary(expr, state, (value) => {
    const text = convertString({ value, timeZone });
    if (text === null || !/^[0-9A-Fa-f]*$/.test(text)) {
      return null;
    }
    return Buffer.from(text.length % 2 === 1 ? `0${text}` : text, 'hex');
  });
}

function operandCollationName(
  operand: ExprArgument,
  state: CompileState
): string {
  if (getExprMysqlType(operand, state)?.type === 'JSON') {
    return 'binary';
  }
  const coll = getExprCollation(operand, state);
  if (coll === null) {
    return 'binary';
  }
  return COLLATION_NAMES[coll] ?? COLLATIONS[coll].toLowerCase();
}

function charset(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  requireMysqlType(expr, state);
  const operand = expr.args.value[0];
  return staticOrThrow(() =>
    operandCollationName(operand, state).replace(/_.*/, '')
  );
}

function collation(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  requireMysqlType(expr, state);
  const operand = expr.args.value[0];
  return staticOrThrow(() => operandCollationName(operand, state));
}

function coercibility(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  requireMysqlType(expr, state);
  return staticOrThrow(() =>
    BigInt(getExprCoercibility(expr.args.value[0], state))
  );
}

function bitLength(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const toBytes = bytesOf(expr.args.value[0], state);
  return compileUnary(expr, state, (value) => {
    const bytes = toBytes(value);
    return bytes === null ? null : BigInt(bytes.length * 8);
  });
}

function soundex(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileUnary(expr, state, (value) => {
    const text = convertString({ value, timeZone });
    if (text === null) {
      return null;
    }
    const letters = text.toUpperCase().replace(/[^A-Z]/g, '');
    const first = letters[0];
    if (first === undefined) {
      return '';
    }
    let result = first;
    let prev = SOUNDEX_CODES[first] ?? '';
    for (const letter of letters.slice(1)) {
      const code = SOUNDEX_CODES[letter];
      if (code && code !== prev) {
        result += code;
        prev = code;
      }
    }
    return result.padEnd(4, '0');
  });
}

function quote(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  const info = getExprMysqlType(expr.args.value[0], state);
  const decimals = info?.type === 'DECIMAL' ? info.scale : undefined;
  return compileUnary(expr, state, (value) => {
    const text = convertString({ value, decimals, timeZone });
    if (text === null) {
      return 'NULL';
    }
    const escaped = text.replace(
      /[\0\\'\x1a]/g,
      (char) => QUOTE_ESCAPES[char] ?? char
    );
    return `'${escaped}'`;
  });
}

function sha2(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 2);
  requireMysqlType(expr, state);
  const toBytes = bytesOf(expr.args.value[0], state);
  const text = getValue(expr.args.value[0], state);
  const bits = getValue(expr.args.value[1], state);
  if (text.kind === 'static' && bits.kind === 'static') {
    return { kind: 'static', value: hash(text.value, bits.value) };
  }
  const readText: RowFunc =
    text.kind === 'static' ? () => text.value : text.func;
  const readBits: RowFunc =
    bits.kind === 'static' ? () => bits.value : bits.func;
  return {
    kind: 'row',
    func: (runState, row) =>
      hash(readText(runState, row), readBits(runState, row)),
  };
  function hash(value: unknown, bitsValue: unknown): unknown {
    const bytes = toBytes(value);
    const bitCount = convertNum(bitsValue);
    if (bytes === null || bitCount === null) {
      return null;
    }
    const algorithm = SHA2_ALGORITHMS[Math.round(bitCount)];
    return algorithm === undefined
      ? null
      : createHash(algorithm).update(bytes).digest('hex');
  }
}

function crc32(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const toBytes = bytesOf(expr.args.value[0], state);
  return compileUnary(expr, state, (value) => {
    const bytes = toBytes(value);
    if (bytes === null) {
      return null;
    }
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let j = 0; j < 8; j++) {
        crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
      }
    }
    return BigInt((crc ^ 0xffffffff) >>> 0);
  });
}

function toBase64(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const toBytes = bytesOf(expr.args.value[0], state);
  return compileUnary(expr, state, (value) => {
    const bytes = toBytes(value);
    return bytes === null
      ? null
      : bytes.toString('base64').replace(/(.{76})(?=.)/g, '$1\n');
  });
}

function fromBase64(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileUnary(expr, state, (value) => {
    const text = convertString({ value, timeZone });
    if (text === null) {
      return null;
    }
    const clean = text.replace(/\s/g, '');
    return /^[A-Za-z0-9+/]*={0,2}$/.test(clean) && clean.length % 4 === 0
      ? Buffer.from(clean, 'base64')
      : null;
  });
}

function uuid(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 0);
  requireMysqlType(expr, state);
  return { kind: 'row', func: () => randomUUID() };
}

function isUuid(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileUnary(expr, state, (value) => {
    const text = convertString({ value, timeZone });
    return text === null ? null : BigInt(UUID_PATTERN.test(text));
  });
}

function inetAton(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const { timeZone } = state.session;
  return compileUnary(expr, state, (value) => {
    const text = convertString({ value, timeZone });
    if (text === null) {
      return null;
    }
    const parts = text.trim().split('.');
    if (parts.length > 4 || !parts.every((part) => /^\d+$/.test(part))) {
      return null;
    }
    const values = parts.map(Number);
    const last = values.pop() ?? 0;
    if (values.some((part) => part > 255)) {
      return null;
    }
    const shift = 5 - parts.length;
    if (last > 256 ** shift - 1) {
      return null;
    }
    const head = values.reduce((acc, part) => acc * 256 + part, 0);
    return BigInt(head * 256 ** shift + last);
  });
}

function inetNtoa(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  return compileUnary(expr, state, (value) => {
    const num = convertNum(value);
    const n = num === null ? null : Math.round(num);
    if (n === null || n < 0 || n > 4294967295) {
      return null;
    }
    return [n >>> 24, n >>> 16, n >>> 8, n]
      .map((octet) => octet & 0xff)
      .join('.');
  });
}

export const StringEncodingFunctions: Record<string, FunctionHandler> = {
  hex,
  unhex,
  charset,
  collation,
  coercibility,
  bit_length: bitLength,
  soundex,
  quote,
  md5: (expr, state) => digest(expr, state, 'md5'),
  sha1: (expr, state) => digest(expr, state, 'sha1'),
  sha: (expr, state) => digest(expr, state, 'sha1'),
  sha2,
  crc32,
  to_base64: toBase64,
  from_base64: fromBase64,
  uuid,
  is_uuid: isUuid,
  inet_aton: inetAton,
  inet_ntoa: inetNtoa,
};
