import {
  FAMILY_BY_MYSQL_TYPE,
  INTEGER_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import {
  convertBigInt,
  convertNum,
  roundDecimalText,
} from '../../helpers/sql_conversion';

import type { MysqlTypeInfo } from '../mysql_type';

export function coerceValue(
  value: unknown,
  from: MysqlTypeInfo,
  to: MysqlTypeInfo
): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (to.type === 'BIGINT') {
    return convertBigInt(value);
  }
  const family = FAMILY_BY_MYSQL_TYPE[to.type];
  if (family && INTEGER_FAMILIES.has(family)) {
    return convertNum(value);
  }
  switch (family) {
    case 'decimal': {
      const num = convertNum(value);
      return num === null || to.scale === undefined
        ? num
        : roundDecimalText(num, to.scale);
    }
    case 'double':
      return convertNum(value);
    case 'char':
    case 'varchar':
    case 'text':
      return typeof value === 'number' &&
        FAMILY_BY_MYSQL_TYPE[from.type] === 'decimal' &&
        from.scale !== undefined
        ? value.toFixed(from.scale)
        : String(value);
    default:
      throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
}
