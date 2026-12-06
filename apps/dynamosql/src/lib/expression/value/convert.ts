import {
  FAMILY_BY_MYSQL_TYPE,
  INTEGER_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import {
  convertDate,
  convertDateTime,
  convertNum,
  convertString,
  convertTime,
  roundDecimalText,
} from '../../helpers/sql_conversion';

import type { MysqlTypeInfo } from '../mysql_type';

export function coerceValue(
  value: unknown,
  from: MysqlTypeInfo,
  to: MysqlTypeInfo,
  timeZone: string
): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  const family =
    FAMILY_BY_MYSQL_TYPE[to.type] ??
    (to.type === 'MEDIUMTEXT' || to.type === 'LONGTEXT' ? 'text' : undefined);
  if (family && INTEGER_FAMILIES.has(family)) {
    return typeof value === 'bigint' ? value : convertNum(value);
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
      return convertString({
        value,
        decimals:
          FAMILY_BY_MYSQL_TYPE[from.type] === 'decimal'
            ? from.scale
            : undefined,
        timeZone,
      });
    case 'datetime':
      return convertDateTime({ value, decimals: to.scale, timeZone });
    case 'date':
      return convertDate({ value, timeZone });
    case 'time':
      return convertTime({ value, decimals: to.scale, timeZone });
    default:
      throw new SQLError({ err: 'ER_NOT_SUPPORTED_YET' });
  }
}
