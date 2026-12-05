import { userInfo } from 'node:os';

import {
  FAMILY_BY_MYSQL_TYPE,
  INTEGER_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import { assertArgCount, assertArgCountParse } from '../../helpers/arg_count';
import { stringCompare } from '../../helpers/collation';
import {
  convertBigInt,
  convertNum,
  convertString,
  roundDecimalText,
} from '../../helpers/sql_conversion';
import * as Lock from '../../lock';
import { getExprCollation } from '../collation';
import { getExprMysqlType } from '../mysql_type';

import { getValue } from './get_value';

import type { EvaluationState, GetValueResult, RowFunc } from '../evaluate';
import type { CompileState, FunctionHandler } from './types';
import type { Function as FunctionExpr } from 'node-sql-parser/build/mysql';

function databaseHandler(expr: FunctionExpr): GetValueResult {
  assertArgCountParse(expr, 0);
  return {
    kind: 'row',
    func: (runState) => runState.session.getCurrentDatabase(),
  };
}

function userHandler(expr: FunctionExpr): GetValueResult {
  assertArgCountParse(expr, 0);
  return { kind: 'static', value: `${userInfo().username}@localhost` };
}

function versionHandler(expr: FunctionExpr): GetValueResult {
  assertArgCountParse(expr, 0);
  return { kind: 'static', value: '8.4.0-dynamosql' };
}

function connectionIdHandler(expr: FunctionExpr): GetValueResult {
  assertArgCountParse(expr, 0);
  return { kind: 'row', func: (runState) => runState.session.threadId };
}

function isnullHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  assertArgCount(expr, 1);
  const arg = getValue(expr.args.value[0], state);
  if (arg.kind === 'static') {
    return { kind: 'static', value: arg.value === null ? 1 : 0 };
  }
  const { func } = arg;
  return {
    kind: 'row',
    func: (runState, row) => (func(runState, row) === null ? 1 : 0),
  };
}

function notHandler(expr: FunctionExpr, state: CompileState): GetValueResult {
  assertArgCount(expr, 1);
  const arg = getValue(expr.args.value[0], state);
  if (arg.kind === 'static') {
    const num = convertNum(arg.value);
    return { kind: 'static', value: num === null ? null : num ? 0 : 1 };
  }
  const { func } = arg;
  return {
    kind: 'row',
    func: (runState, row) => {
      const num = convertNum(func(runState, row));
      return num === null ? null : num ? 0 : 1;
    },
  };
}

function lockHandler(
  expr: FunctionExpr,
  state: CompileState,
  argCount: number,
  run: (
    session: EvaluationState['session'],
    args: unknown[]
  ) => Promise<unknown>
): GetValueResult {
  assertArgCount(expr, argCount, argCount);
  const args = expr.args.value.map((arg) => getValue(arg, state));
  const readers: RowFunc[] = args.map((arg) =>
    arg.kind === 'static' ? () => arg.value : arg.func
  );
  return {
    kind: 'async',
    func: async (runState, row) => {
      const values = readers.map((read) => read(runState, row));
      return run(runState.session, values);
    },
  };
}

function getLockHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  return lockHandler(expr, state, 2, async (session, args) => {
    const name = Lock.normalizeLockName(String(args[0]));
    const timeout = Number(args[1] ?? 0);
    const got = await Lock.acquire(
      session,
      name,
      timeout < 0 ? Infinity : timeout
    );
    return got ? 1 : 0;
  });
}

function releaseLockHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  return lockHandler(expr, state, 1, async (session, args) => {
    const name = Lock.normalizeLockName(String(args[0]));
    const released = await Lock.release(session, name);
    return released === null ? null : released ? 1 : 0;
  });
}

function isFreeLockHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  return lockHandler(expr, state, 1, async (session, args) => {
    const name = Lock.normalizeLockName(String(args[0]));
    return (await Lock.holder(session, name)) === null ? 1 : 0;
  });
}

function isUsedLockHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  return lockHandler(expr, state, 1, async (session, args) => {
    const name = Lock.normalizeLockName(String(args[0]));
    const owner = await Lock.holder(session, name);
    return owner === null ? null : Number(owner.split('-').pop());
  });
}

function releaseAllLocksHandler(
  expr: FunctionExpr,
  state: CompileState
): GetValueResult {
  return lockHandler(expr, state, 0, (session) => Lock.releaseAll(session));
}

function greatestLeastHandler(
  expr: FunctionExpr,
  state: CompileState,
  pickGreater: boolean
): GetValueResult {
  assertArgCount(expr, 2, Infinity);
  const to = getExprMysqlType(expr, state);
  if (!to) {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
  const family = FAMILY_BY_MYSQL_TYPE[to.type];
  const argExprs = expr.args.value;
  const collation = getExprCollation(argExprs, state);
  const timeZone = state.session.timeZone;
  const decimals = to.type === 'DECIMAL' ? to.scale : undefined;

  let convert: (value: unknown) => unknown;
  let better: (candidate: unknown, best: unknown) => boolean;
  if (family === 'char' || family === 'varchar' || family === 'text') {
    convert = (value) => convertString({ value, timeZone });
    better = (candidate, best) => {
      const cmp = stringCompare(candidate as string, best as string, collation);
      return pickGreater ? cmp > 0 : cmp < 0;
    };
  } else if (family && INTEGER_FAMILIES.has(family)) {
    convert = (value) => convertBigInt(value);
    better = (candidate, best) =>
      pickGreater
        ? (candidate as bigint) > (best as bigint)
        : (candidate as bigint) < (best as bigint);
  } else if (family === 'decimal' || family === 'double') {
    convert = (value) => convertNum(value);
    better = (candidate, best) =>
      pickGreater
        ? (candidate as number) > (best as number)
        : (candidate as number) < (best as number);
  } else {
    throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }

  const operands = argExprs.map((arg) => getValue(arg, state));
  function pick(values: unknown[]): unknown {
    let best: unknown = null;
    for (const raw of values) {
      const value = convert(raw);
      if (value === null) {
        return null;
      }
      if (best === null || better(value, best)) {
        best = value;
      }
    }
    return decimals === undefined || best === null
      ? best
      : roundDecimalText(best as number, decimals);
  }

  const staticValues: unknown[] = [];
  const rowReaders: { index: number; func: RowFunc }[] = [];
  for (const [index, operand] of operands.entries()) {
    if (operand.kind === 'static') {
      staticValues.push(operand.value);
    } else {
      staticValues.push(undefined);
      rowReaders.push({ index, func: operand.func });
    }
  }
  if (rowReaders.length === 0) {
    try {
      return { kind: 'static', value: pick(staticValues) };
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
      const current = [...staticValues];
      for (const { index, func } of rowReaders) {
        current[index] = func(runState, row);
      }
      return pick(current);
    },
  };
}

export const MiscFunctions: Record<string, FunctionHandler> = {
  database: databaseHandler,
  schema: databaseHandler,
  isnull: isnullHandler,
  not: notHandler,
  user: userHandler,
  current_user: userHandler,
  session_user: userHandler,
  system_user: userHandler,
  version: versionHandler,
  connection_id: connectionIdHandler,
  get_lock: getLockHandler,
  release_lock: releaseLockHandler,
  is_free_lock: isFreeLockHandler,
  is_used_lock: isUsedLockHandler,
  release_all_locks: releaseAllLocksHandler,
  greatest: (expr, state) => greatestLeastHandler(expr, state, true),
  least: (expr, state) => greatestLeastHandler(expr, state, false),
};
