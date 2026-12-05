import { setTimeout as sleepTimer } from 'node:timers/promises';

import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import { convertNum, convertTruthValue } from '../../helpers/sql_conversion';
import { getExprMysqlType } from '../mysql_type';

import { coerceValue } from './convert';
import { getValue, getValueAsync } from './get_value';

import type { EvaluationState, GetValueResult } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

function ifHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 3);
  const [condExpr, thenExpr, elseExpr] = expr.args.value;
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  function compileArm(armExpr: unknown): GetValueResult {
    const arm = getValueAsync(armExpr, state);
    const from = getExprMysqlType(armExpr, state);
    if (
      !from ||
      !to ||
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
  const cond = getValueAsync(condExpr, state);
  if (cond.kind === 'static') {
    return compileArm(
      convertTruthValue(cond.value) === 1 ? thenExpr : elseExpr
    );
  }
  const thenArm = compileArm(thenExpr);
  const elseArm = compileArm(elseExpr);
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

function sleepHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const arg = getValue(expr.args.value[0], state);
  async function sleep(
    seconds: number | null,
    runState: EvaluationState
  ): Promise<bigint> {
    const { signal } = runState;
    if (seconds === null || seconds < 0) {
      if (runState.session.strictMode) {
        throw new SQLError({ err: 'ER_WRONG_ARGUMENTS', args: ['sleep'] });
      }
      return 0n;
    }
    try {
      await sleepTimer(seconds * 1000, undefined, { signal });
    } catch (err) {
      throw signal.aborted
        ? new SQLError({ err: 'ER_QUERY_INTERRUPTED' })
        : err;
    }
    return 0n;
  }
  if (arg.kind === 'static') {
    const seconds = convertNum(arg.value);
    return { kind: 'async', func: (runState) => sleep(seconds, runState) };
  }
  const { func } = arg;
  return {
    kind: 'async',
    func: (runState, row) => sleep(convertNum(func(runState, row)), runState),
  };
}

export const FunctionHandlers: Record<string, FunctionHandler> = {
  if: ifHandler,
  sleep: sleepHandler,
};
