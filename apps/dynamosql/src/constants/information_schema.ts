import type { QueryTableInfo } from '../lib/engine';
import type { MysqlType } from '../lib/types/value_type';

type ColumnSpec = [name: string, mysqlType: MysqlType, nullable?: boolean];

function tableInfo(specs: ColumnSpec[]): QueryTableInfo {
  return {
    isCaseSensitive: false,
    is_open: true,
    columns: specs.map(([name, mysqlType, nullable]) => ({
      name,
      name_lc: name.toLowerCase(),
      mysqlType,
      nullable,
    })),
  };
}

export const CHARACTER_SETS_INFO = tableInfo([
  ['CHARACTER_SET_NAME', 'VARCHAR'],
  ['DEFAULT_COLLATE_NAME', 'VARCHAR'],
  ['DESCRIPTION', 'VARCHAR'],
  ['MAXLEN', 'INT'],
]);

export const COLLATIONS_INFO = tableInfo([
  ['COLLATION_NAME', 'VARCHAR'],
  ['CHARACTER_SET_NAME', 'VARCHAR'],
  ['ID', 'BIGINT'],
  ['IS_DEFAULT', 'VARCHAR'],
  ['IS_COMPILED', 'VARCHAR'],
  ['SORTLEN', 'INT'],
  ['PAD_ATTRIBUTE', 'CHAR'],
]);

export const VIEWS_INFO = tableInfo([
  ['TABLE_CATALOG', 'VARCHAR'],
  ['TABLE_SCHEMA', 'VARCHAR'],
  ['TABLE_NAME', 'VARCHAR'],
  ['VIEW_DEFINITION', 'LONGTEXT', true],
  ['CHECK_OPTION', 'VARCHAR', true],
  ['IS_UPDATABLE', 'VARCHAR', true],
  ['DEFINER', 'VARCHAR', true],
  ['SECURITY_TYPE', 'VARCHAR', true],
  ['CHARACTER_SET_CLIENT', 'VARCHAR'],
  ['COLLATION_CONNECTION', 'VARCHAR'],
]);

export const ROUTINES_INFO = tableInfo([
  ['SPECIFIC_NAME', 'VARCHAR'],
  ['ROUTINE_CATALOG', 'VARCHAR'],
  ['ROUTINE_SCHEMA', 'VARCHAR'],
  ['ROUTINE_NAME', 'VARCHAR'],
  ['ROUTINE_TYPE', 'CHAR'],
  ['DATA_TYPE', 'LONGTEXT', true],
  ['CHARACTER_MAXIMUM_LENGTH', 'BIGINT', true],
  ['CHARACTER_OCTET_LENGTH', 'BIGINT', true],
  ['NUMERIC_PRECISION', 'INT', true],
  ['NUMERIC_SCALE', 'INT', true],
  ['DATETIME_PRECISION', 'INT', true],
  ['CHARACTER_SET_NAME', 'VARCHAR', true],
  ['COLLATION_NAME', 'VARCHAR', true],
  ['DTD_IDENTIFIER', 'LONGTEXT', true],
  ['ROUTINE_BODY', 'VARCHAR'],
  ['ROUTINE_DEFINITION', 'LONGTEXT', true],
  ['EXTERNAL_NAME', 'VARCHAR', true],
  ['EXTERNAL_LANGUAGE', 'VARCHAR'],
  ['PARAMETER_STYLE', 'VARCHAR'],
  ['IS_DETERMINISTIC', 'VARCHAR'],
  ['SQL_DATA_ACCESS', 'VARCHAR'],
  ['SQL_PATH', 'VARCHAR', true],
  ['SECURITY_TYPE', 'VARCHAR'],
  ['CREATED', 'DATETIME'],
  ['LAST_ALTERED', 'DATETIME'],
  ['SQL_MODE', 'VARCHAR'],
  ['ROUTINE_COMMENT', 'TEXT'],
  ['DEFINER', 'VARCHAR'],
  ['CHARACTER_SET_CLIENT', 'VARCHAR'],
  ['COLLATION_CONNECTION', 'VARCHAR'],
  ['DATABASE_COLLATION', 'VARCHAR'],
]);

export const EVENTS_INFO = tableInfo([
  ['EVENT_CATALOG', 'VARCHAR'],
  ['EVENT_SCHEMA', 'VARCHAR'],
  ['EVENT_NAME', 'VARCHAR'],
  ['DEFINER', 'VARCHAR'],
  ['TIME_ZONE', 'VARCHAR'],
  ['EVENT_BODY', 'VARCHAR'],
  ['EVENT_DEFINITION', 'LONGTEXT'],
  ['EVENT_TYPE', 'VARCHAR'],
  ['EXECUTE_AT', 'DATETIME', true],
  ['INTERVAL_VALUE', 'VARCHAR', true],
  ['INTERVAL_FIELD', 'VARCHAR', true],
  ['SQL_MODE', 'VARCHAR'],
  ['STARTS', 'DATETIME', true],
  ['ENDS', 'DATETIME', true],
  ['STATUS', 'VARCHAR'],
  ['ON_COMPLETION', 'VARCHAR'],
  ['CREATED', 'DATETIME'],
  ['LAST_ALTERED', 'DATETIME'],
  ['LAST_EXECUTED', 'DATETIME', true],
  ['EVENT_COMMENT', 'VARCHAR'],
  ['ORIGINATOR', 'INT'],
  ['CHARACTER_SET_CLIENT', 'VARCHAR'],
  ['COLLATION_CONNECTION', 'VARCHAR'],
  ['DATABASE_COLLATION', 'VARCHAR'],
]);

export const SCHEMA_PRIVILEGES_INFO = tableInfo([
  ['GRANTEE', 'VARCHAR'],
  ['TABLE_CATALOG', 'VARCHAR'],
  ['TABLE_SCHEMA', 'VARCHAR'],
  ['PRIVILEGE_TYPE', 'VARCHAR'],
  ['IS_GRANTABLE', 'VARCHAR'],
]);

export const TABLE_PRIVILEGES_INFO = tableInfo([
  ['GRANTEE', 'VARCHAR'],
  ['TABLE_CATALOG', 'VARCHAR'],
  ['TABLE_SCHEMA', 'VARCHAR'],
  ['TABLE_NAME', 'VARCHAR'],
  ['PRIVILEGE_TYPE', 'VARCHAR'],
  ['IS_GRANTABLE', 'VARCHAR'],
]);

export const COLUMN_PRIVILEGES_INFO = tableInfo([
  ['GRANTEE', 'VARCHAR'],
  ['TABLE_CATALOG', 'VARCHAR'],
  ['TABLE_SCHEMA', 'VARCHAR'],
  ['TABLE_NAME', 'VARCHAR'],
  ['COLUMN_NAME', 'VARCHAR'],
  ['PRIVILEGE_TYPE', 'VARCHAR'],
  ['IS_GRANTABLE', 'VARCHAR'],
]);

export const USER_PRIVILEGES_INFO = tableInfo([
  ['GRANTEE', 'VARCHAR'],
  ['TABLE_CATALOG', 'VARCHAR'],
  ['PRIVILEGE_TYPE', 'VARCHAR'],
  ['IS_GRANTABLE', 'VARCHAR'],
]);

// Only the charsets and collations DynamoSQL supports. Values match MySQL 8.4.11.
export const CHARACTER_SETS_LIST = [
  {
    character_set_name: 'utf8mb4',
    default_collate_name: 'utf8mb4_0900_ai_ci',
    description: 'UTF-8 Unicode',
    maxlen: 4,
  },
  {
    character_set_name: 'ascii',
    default_collate_name: 'ascii_general_ci',
    description: 'US ASCII',
    maxlen: 1,
  },
] as const;

export const COLLATIONS_LIST = [
  {
    collation_name: 'ascii_bin',
    character_set_name: 'ascii',
    id: 65n,
    is_default: '',
    is_compiled: 'Yes',
    sortlen: 1,
    pad_attribute: 'PAD SPACE',
  },
  {
    collation_name: 'ascii_general_ci',
    character_set_name: 'ascii',
    id: 11n,
    is_default: 'Yes',
    is_compiled: 'Yes',
    sortlen: 1,
    pad_attribute: 'PAD SPACE',
  },
  {
    collation_name: 'utf8mb4_0900_ai_ci',
    character_set_name: 'utf8mb4',
    id: 255n,
    is_default: 'Yes',
    is_compiled: 'Yes',
    sortlen: 0,
    pad_attribute: 'NO PAD',
  },
  {
    collation_name: 'utf8mb4_0900_as_cs',
    character_set_name: 'utf8mb4',
    id: 278n,
    is_default: '',
    is_compiled: 'Yes',
    sortlen: 0,
    pad_attribute: 'NO PAD',
  },
  {
    collation_name: 'utf8mb4_0900_bin',
    character_set_name: 'utf8mb4',
    id: 309n,
    is_default: '',
    is_compiled: 'Yes',
    sortlen: 1,
    pad_attribute: 'NO PAD',
  },
  {
    collation_name: 'utf8mb4_bin',
    character_set_name: 'utf8mb4',
    id: 46n,
    is_default: '',
    is_compiled: 'Yes',
    sortlen: 1,
    pad_attribute: 'PAD SPACE',
  },
] as const;
