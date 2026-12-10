import { deepClone } from '@/tools/clone';

import {
  CHARACTER_SETS_LIST,
  CHARACTER_SETS_INFO,
  COLLATIONS_LIST,
  COLLATIONS_INFO,
  VIEWS_INFO,
  ROUTINES_INFO,
  EVENTS_INFO,
  SCHEMA_PRIVILEGES_INFO,
  TABLE_PRIVILEGES_INFO,
  COLUMN_PRIVILEGES_INFO,
  USER_PRIVILEGES_INFO,
} from '../../../constants/information_schema';
import { SQLError } from '../../../error';
import {
  COLLATION_CHARSET_MAP,
  CHARSET_BYTE_MAP,
  charsetName,
} from '../../helpers/charset';
import { collationName } from '../../helpers/collation';
import {
  getEngine,
  getDatabaseList,
  getDatabase,
  getTableList,
} from '../../schema_manager';
import { SQLDateTime } from '../../types/sql_datetime';

import {
  CATALOGS_LIST,
  CATALOGS_INFO,
  SCHEMATA_INFO,
  TABLES_INFO,
  COLUMNS_INFO,
} from './schema';

import type {
  ColumnDef,
  RowListParams,
  Row,
  RowListResult,
  QueryTableInfo,
} from '../index';
import type { BaseFrom } from 'node-sql-parser/build/mysql';

export async function getRowList(
  params: RowListParams
): Promise<RowListResult> {
  const { list } = params;
  const sourceMap: RowListResult['sourceMap'] = new Map();
  const tableInfoMap: RowListResult['tableInfoMap'] = new Map();

  for (const from of list) {
    const { results, tableInfo } = await _getFromTable({ ...params, from });
    sourceMap.set(from, _listToItetator(results));
    tableInfoMap.set(from, tableInfo);
  }
  return { sourceMap, tableInfoMap, orderMap: new Map() };
}
async function _getFromTable(
  params: RowListParams & { from: BaseFrom }
): Promise<{ results: Row[]; tableInfo: QueryTableInfo }> {
  const { dynamodb, session } = params;
  switch (params.from.table.toLowerCase()) {
    case 'catalogs':
      return { results: deepClone(CATALOGS_LIST), tableInfo: CATALOGS_INFO };
    case 'schemata': {
      const list = getDatabaseList();
      const results: Row[] = [];
      for (const name of list) {
        results.push(_dbToSchemata(name));
      }
      return { results, tableInfo: SCHEMATA_INFO };
    }
    case 'tables': {
      const list = getDatabaseList();
      const results: Row[] = [];
      for (const database of list) {
        const tables = await getTableList({ dynamodb, database });
        for (const table of tables) {
          results.push(await _tableToTable(database, table, params));
        }
      }
      return { results, tableInfo: TABLES_INFO };
    }
    case 'character_sets':
      return {
        results: deepClone(CHARACTER_SETS_LIST),
        tableInfo: CHARACTER_SETS_INFO,
      };
    case 'collations':
      return {
        results: deepClone(COLLATIONS_LIST),
        tableInfo: COLLATIONS_INFO,
      };
    case 'views':
      return { results: [], tableInfo: VIEWS_INFO };
    case 'routines':
      return { results: [], tableInfo: ROUTINES_INFO };
    case 'events':
      return { results: [], tableInfo: EVENTS_INFO };
    case 'schema_privileges':
      return { results: [], tableInfo: SCHEMA_PRIVILEGES_INFO };
    case 'table_privileges':
      return { results: [], tableInfo: TABLE_PRIVILEGES_INFO };
    case 'column_privileges':
      return { results: [], tableInfo: COLUMN_PRIVILEGES_INFO };
    case 'user_privileges':
      return { results: [], tableInfo: USER_PRIVILEGES_INFO };
    case 'columns': {
      const list = getDatabaseList();
      const results: Row[] = [];
      for (const database of list) {
        const tables = await getTableList({ dynamodb, database });
        for (const table of tables) {
          const engine = getEngine(database, table, session);
          const data = await engine.getTableInfo({
            dynamodb,
            database,
            table,
            session,
          });
          results.push(
            ...data.column_list.map((column, i) =>
              _columnToColumns(database, table, i, column)
            )
          );
        }
      }
      return { results, tableInfo: COLUMNS_INFO };
    }
  }
  throw new SQLError({ err: 'ER_BAD_TABLE_ERROR', args: [params.from.table] });
}
function _dbToSchemata(database: string): Row {
  const db = getDatabase(database);
  if (!db) {
    throw new Error('bad_database');
  }
  const collation = collationName(db.collation);
  const charset = charsetName(COLLATION_CHARSET_MAP[db.collation]);
  return {
    catalog_name: 'def',
    schema_name: database,
    default_character_set_name: charset,
    default_collation_name: collation,
    sql_path: null,
    default_encryption: 'NO',
  };
}
async function _tableToTable(
  database: string,
  table: string,
  params: RowListParams
): Promise<Row> {
  const { dynamodb, session } = params;
  const table_comment =
    database.toLowerCase() === '_dynamodb'
      ? undefined
      : (
          await getEngine(database, table, session).getTableInfo({
            dynamodb,
            database,
            table,
            session,
          })
        ).comment;
  return {
    table_catalog: 'def',
    table_schema: database,
    table_name: table,
    table_type: 'BASE TABLE',
    engine: null,
    version: 10n,
    row_format: 'Dynamic',
    table_rows: 0n,
    avg_row_length: 0n,
    data_length: 0n,
    max_data_length: 0n,
    index_length: 0n,
    data_free: 0n,
    auto_increment: null,
    create_time: new SQLDateTime({ time: Date.now() / 1000 }),
    update_time: null,
    check_time: null,
    table_collation: null,
    checksum: null,
    create_options: '',
    table_comment: table_comment ?? '',
  };
}
function _columnToColumns(
  database: string,
  table: string,
  index: number,
  column: ColumnDef
): Row {
  const collation_name = column.collation
    ? collationName(column.collation)
    : null;
  const charset = column.collation
    ? COLLATION_CHARSET_MAP[column.collation]
    : null;
  const charset_name = charset ? charsetName(charset) : null;
  let character_maximum_length: number | null = null;
  let charset_size: number | null = null;
  let numeric_precision: number | null = null;
  let numeric_scale: number | null = null;
  let datetime_precision: number | null = null;
  let column_type = column.mysqlType.toLowerCase();
  switch (column.mysqlType) {
    case 'INT':
      numeric_precision = 10;
      break;
    case 'BIGINT':
      break;
    case 'VARCHAR':
    case 'CHAR':
      character_maximum_length = column.length ?? 255;
      charset_size = charset ? CHARSET_BYTE_MAP[charset] : 1;
      column_type += `(${character_maximum_length})`;
      break;
    case 'TIMESTAMP':
    case 'DATETIME':
    case 'TIME':
      datetime_precision = column.fsp ?? 0;
      column_type += `(${datetime_precision})`;
      break;
    case 'DATE':
      break;
    case 'DECIMAL':
      numeric_precision = column.precision ?? 0;
      numeric_scale = column.scale ?? 0;
      column_type += `(${numeric_precision},${numeric_scale})`;
      break;
    case 'BOOLEAN':
      break;
  }
  const character_octet_length =
    character_maximum_length && charset_size
      ? character_maximum_length * charset_size
      : null;

  return {
    table_catalog: 'def',
    table_schema: database,
    table_name: table,
    column_name: column.name,
    ordinal_position: index + 1,
    column_default: null,
    is_nullable: column.nullable === true ? 'yes' : 'no',
    data_type: column.mysqlType.toLowerCase(),
    character_maximum_length: character_maximum_length,
    character_octet_length: character_octet_length,
    numeric_precision: numeric_precision,
    numeric_scale: numeric_scale,
    datetime_precision: datetime_precision,
    character_set_name: charset_name,
    collation_name: collation_name,
    column_type: column_type,
    column_key: 'pri',
    extra: '',
    privileges: 'select,insert,update,references',
    column_comment: column.comment ?? '',
    generation_expression: '',
    srs_id: null,
  };
}
async function* _listToItetator<T>(list: T[]) {
  yield list;
}
