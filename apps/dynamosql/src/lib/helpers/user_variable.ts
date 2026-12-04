import { COLLATIONS } from '../../constants/mysql';
import { getExprCollation } from '../expression/collation/collation_expression';

import { convertNum, convertString } from './sql_conversion';

import type { ExprArgument } from '../expression/collation/types';
import type { EvaluationState, EvaluationValue } from '../expression/evaluate';
import type { MysqlType } from '../types/value_type';

export interface UserVariable {
  value: null | string | Buffer | number | bigint;
  collation: COLLATIONS;
  mysqlType: MysqlType;
}

export function toUserVariable(
  expr: ExprArgument,
  result: EvaluationValue & { decimals?: number },
  state: EvaluationState
): UserVariable {
  const { session } = state;
  const { value, type } = result;
  const exprCollation = expr ? getExprCollation(expr, state) : null;
  if (value === null || value === undefined) {
    return {
      value: null,
      collation: exprCollation ?? COLLATIONS.BINARY,
      mysqlType: 'LONGBLOB',
    };
  }
  switch (type) {
    case 'buffer':
      return {
        value: Buffer.isBuffer(value) ? value : Buffer.from(String(value)),
        collation: COLLATIONS.BINARY,
        mysqlType: 'LONGBLOB',
      };
    case 'bool':
    case 'long':
    case 'longlong':
    case 'year':
      return {
        value: typeof value === 'bigint' ? value : Number(value),
        collation: COLLATIONS.BINARY,
        mysqlType: 'BIGINT',
      };
    case 'double':
      return {
        value: convertNum(value),
        collation: COLLATIONS.BINARY,
        mysqlType: 'DOUBLE',
      };
    case 'number':
      return {
        value: convertNum(value),
        collation: COLLATIONS.BINARY,
        mysqlType: 'DECIMAL',
      };
    case 'datetime':
    case 'date':
    case 'time':
    case 'interval':
      return {
        value: convertString({
          value,
          decimals: result.decimals,
          timeZone: session.timeZone,
        }),
        collation: COLLATIONS.LATIN1_SWEDISH_CI,
        mysqlType: 'MEDIUMTEXT',
      };
    default:
      return {
        value: String(value),
        collation: exprCollation ?? session.collationConnection,
        mysqlType: 'LONGTEXT',
      };
  }
}
