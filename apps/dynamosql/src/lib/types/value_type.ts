import type { SQLDate } from './sql_date';
import type { SQLDateTime } from './sql_datetime';
import type { SQLInterval } from './sql_interval';
import type { SQLJson } from './sql_json';
import type { SQLTime } from './sql_time';
import type { MysqlType as ParserMysqlType } from 'node-sql-parser/build/mysql';

export type MysqlType = ParserMysqlType | 'NULL' | 'INTERVAL';

export type MysqlValue =
  | null
  | string
  | number
  | bigint
  | Buffer
  | SQLDate
  | SQLDateTime
  | SQLTime
  | SQLInterval
  | SQLJson;
