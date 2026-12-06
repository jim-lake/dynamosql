import { randomBytes } from 'node:crypto';

import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import { convertNum, convertString } from '../../helpers/sql_conversion';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { GetValueResult, RowFunc } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

const UINT64_LIMIT = 1n << 64n;
const UINT64_MAX = UINT64_LIMIT - 1n;
const INT64_LIMIT = 1n << 63n;
const MIN_BASE = 2;
const MAX_BASE = 36;
const RAND_MODULUS = 0x3fffffff;
const SEED_LIMIT = 2 ** 63;
const UINT32_MAX = 0xffffffff;

interface RandState {
  a: number;
  b: number;
}

function roundHalfAway(num: number): number {
  return Math.sign(num) * Math.round(Math.abs(num));
}

function convertConv(args: unknown[], timeZone: string): string | null {
  const [value, fromValue, toValue] = args;
  const text = convertString({ value, timeZone });
  const fromNum = convertNum(fromValue);
  const toNum = convertNum(toValue);
  if (text === null || text === '' || fromNum === null || toNum === null) {
    return null;
  }
  const fromBase = Math.abs(roundHalfAway(fromNum));
  const toBase = roundHalfAway(toNum);
  const badBase =
    fromBase < MIN_BASE ||
    fromBase > MAX_BASE ||
    Math.abs(toBase) < MIN_BASE ||
    Math.abs(toBase) > MAX_BASE;
  if (badBase) {
    return null;
  }
  const trimmed = text.trimStart();
  const negative = trimmed.startsWith('-');
  let magnitude = 0n;
  let overflow = false;
  for (const char of trimmed.replace(/^[-+]/, '').toLowerCase()) {
    const digit = parseInt(char, MAX_BASE);
    if (!(digit < fromBase)) {
      break;
    }
    magnitude = magnitude * BigInt(fromBase) + BigInt(digit);
    if (magnitude > UINT64_MAX) {
      overflow = true;
      break;
    }
  }
  let unsigned = magnitude;
  if (overflow) {
    unsigned = negative && fromBase === 10 ? 0n : UINT64_MAX;
  } else if (negative) {
    unsigned = (UINT64_LIMIT - magnitude) % UINT64_LIMIT;
  }
  const signed = toBase < 0 && unsigned >= INT64_LIMIT;
  const digits = signed ? UINT64_LIMIT - unsigned : unsigned;
  const sign = signed ? '-' : '';
  return sign + digits.toString(Math.abs(toBase)).toUpperCase();
}

function compileConv(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 3);
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const { timeZone } = state.session;
  const operands = expr.args.value.map((arg) => getValue(arg, state));
  const staticValues = operands.flatMap((operand) =>
    operand.kind === 'static' ? [operand.value] : []
  );
  if (staticValues.length === operands.length) {
    try {
      return { kind: 'static', value: convertConv(staticValues, timeZone) };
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
  const readers: RowFunc[] = operands.map((operand) =>
    operand.kind === 'static' ? () => operand.value : operand.func
  );
  return {
    kind: 'row',
    func: (runState, row) =>
      convertConv(
        readers.map((read) => read(runState, row)),
        timeZone
      ),
  };
}

function seedGenerator(seed: number): RandState {
  const value = BigInt(seed);
  const modulus = BigInt(RAND_MODULUS);
  return {
    a: Number(BigInt.asUintN(32, value * 0x10001n + 55555555n) % modulus),
    b: Number(BigInt.asUintN(32, value * 0x10000001n) % modulus),
  };
}

function nextRandom(state: RandState): number {
  state.a = (state.a * 3 + state.b) % RAND_MODULUS;
  state.b = (state.a + state.b + 33) % RAND_MODULUS;
  return state.a / RAND_MODULUS;
}

function randSeed(value: unknown): number {
  const num = convertNum(value);
  if (num === null) {
    return 0;
  }
  const rounded = roundHalfAway(num);
  if (rounded >= SEED_LIMIT) {
    return UINT32_MAX;
  }
  if (rounded < -SEED_LIMIT) {
    return 0;
  }
  return Number(BigInt.asUintN(32, BigInt(rounded)));
}

function compileRand(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 0, 1);
  if (!getExprMysqlType(expr, state)) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const operands = expr.args.value.map((arg) => getValue(arg, state));
  const [seed] = operands;
  if (!seed) {
    const generator = seedGenerator(randomBytes(4).readUInt32LE());
    return { kind: 'row', func: () => nextRandom(generator) };
  }
  if (seed.kind === 'static') {
    const generator = seedGenerator(randSeed(seed.value));
    return { kind: 'row', func: () => nextRandom(generator) };
  }
  return {
    kind: 'row',
    func: (runState, row) =>
      nextRandom(seedGenerator(randSeed(seed.func(runState, row)))),
  };
}

export const MathExtraFunctions: Record<string, FunctionHandler> = {
  conv: compileConv,
  rand: compileRand,
};
