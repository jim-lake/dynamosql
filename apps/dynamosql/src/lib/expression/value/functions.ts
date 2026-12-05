import { setTimeout as sleepTimer } from 'node:timers/promises';

import { SQLError } from '../../../error';
import { assertArgCount } from '../../helpers/arg_count';
import { convertNum } from '../../helpers/sql_conversion';

import { CompareFunctions } from './func_compare';
import { getValue } from './get_value';

import type { EvaluationState, GetValueResult } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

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
  ...CompareFunctions,
  sleep: sleepHandler,
};
