import type { MysqlType as ParserMysqlType } from 'node-sql-parser/build/mysql';

export type MysqlType = ParserMysqlType | 'NULL' | 'INTERVAL';
