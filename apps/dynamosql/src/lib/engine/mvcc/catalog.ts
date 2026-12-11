import { randomUUID } from 'node:crypto';

import {
  COLLATION_NAMES,
  getCanonicalBytes,
  getWeightStringBytes,
} from '@dynamosql/mvcc-index-encode';

import { COLLATIONS } from '../../../constants/mysql';
import {
  DEFAULT_DECIMAL_PRECISION,
  FAMILY_BY_MYSQL_TYPE,
  INTEGER_FAMILIES,
  TEMPORAL_FAMILIES,
} from '../../../constants/mysql_type';
import { SQLError } from '../../../error';
import { COLLATION_CHARSET_MAP, charsetName } from '../../helpers/charset';
import { collationName, getCollation } from '../../helpers/collation';

import type { KeyDefinition } from '../../../tools/dynamodb';
import type {
  CreateTableParams,
  IndexInfo,
  TableInfo,
  ColumnDef as EngineColumnDef,
} from '../index';
import type {
  ColumnDef,
  ColumnDefault,
  DatabaseDef,
  MysqlType,
  PrimaryIndexDef,
  SchemaCatalog,
  SecondaryIndexDef,
  TableDef,
} from '@dynamodb/mvcc-types';

export interface GeneratedTable {
  table_uuid: string;
  dynamodb_table: string;
  keys: KeyDefinition[];
}

export interface TablePlan {
  def: TableDef;
  tables: GeneratedTable[];
  catalog: SchemaCatalog;
}

const DIRECT_MAX_BYTES = 2048;
const CANONICAL_MAX_BYTES = 16;
const DIRECT_MAX_DECIMAL_PRECISION = 38;
const ORDERED_KEY_MAX_BYTES = 1012;

const TYPE_ALIASES: Record<string, MysqlType> = {
  CHARACTER: 'CHAR',
  INTEGER: 'INT',
  BOOL: 'TINYINT',
  BOOLEAN: 'TINYINT',
  DEC: 'DECIMAL',
  NUMERIC: 'DECIMAL',
  REAL: 'DOUBLE',
  'DOUBLE PRECISION': 'DOUBLE',
  'CHARACTER VARYING': 'VARCHAR',
};

const CATALOG_TYPES: readonly MysqlType[] = [
  'TINYINT',
  'SMALLINT',
  'MEDIUMINT',
  'INT',
  'BIGINT',
  'BIT',
  'DECIMAL',
  'FLOAT',
  'DOUBLE',
  'CHAR',
  'VARCHAR',
  'TINYTEXT',
  'TEXT',
  'MEDIUMTEXT',
  'LONGTEXT',
  'BINARY',
  'VARBINARY',
  'TINYBLOB',
  'BLOB',
  'MEDIUMBLOB',
  'LONGBLOB',
  'JSON',
  'DATE',
  'DATETIME',
  'TIMESTAMP',
  'TIME',
  'YEAR',
];

const CHARACTER_FAMILIES: ReadonlySet<string> = new Set([
  'char',
  'varchar',
  'text',
]);
const BINARY_FAMILIES: ReadonlySet<string> = new Set(['binary']);
const FIXED_ORDERED_WIDTH: Readonly<Record<string, number>> = {
  TINYINT: 8,
  SMALLINT: 8,
  MEDIUMINT: 8,
  INT: 8,
  BIGINT: 8,
  BIT: 8,
  DATE: 8,
  DATETIME: 8,
  TIMESTAMP: 8,
  TIME: 8,
  YEAR: 2,
  FLOAT: 4,
  DOUBLE: 8,
};

function supportedCollation(
  collation: COLLATIONS
): (typeof COLLATION_NAMES)[number] {
  const name = collationName(collation);
  const found = COLLATION_NAMES.find((supported) => supported === name);
  if (found === undefined) {
    throw new SQLError({
      err: 'ER_UNSUPPORTED_ENGINE_COLLATION',
      args: [COLLATIONS[collation]],
    });
  }
  return found;
}

function resolveColumns(
  columns: ColumnDef[],
  names: readonly string[]
): ColumnDef[] {
  return names.map((name) => {
    const found = columns.find(
      (col) => col.column_name.toLowerCase() === name.toLowerCase()
    );
    if (found === undefined) {
      throw new SQLError({ err: 'ER_KEY_COLUMN_DOES_NOT_EXITS', args: [name] });
    }
    return found;
  });
}

function keyFor(columns: ColumnDef[], derivedName: string): KeyDefinition {
  const [single] = columns;
  if (columns.length !== 1 || single === undefined || single.nullable) {
    return { name: derivedName, type: 'B' };
  }
  const family = FAMILY_BY_MYSQL_TYPE[single.mysql_type];
  const width = single.length;
  if (
    family !== undefined &&
    (INTEGER_FAMILIES.has(family) || TEMPORAL_FAMILIES.has(family))
  ) {
    return { name: single.dynamodb_name, type: 'N' };
  }
  if (
    family === 'decimal' &&
    (single.precision ?? DEFAULT_DECIMAL_PRECISION) <=
      DIRECT_MAX_DECIMAL_PRECISION
  ) {
    return { name: single.dynamodb_name, type: 'N' };
  }
  if (
    family !== undefined &&
    BINARY_FAMILIES.has(family) &&
    width !== null &&
    width <= DIRECT_MAX_BYTES
  ) {
    return { name: single.dynamodb_name, type: 'B' };
  }
  if (
    family !== undefined &&
    CHARACTER_FAMILIES.has(family) &&
    single.collation !== null &&
    width !== null
  ) {
    const collation = supportedCollation(getCollation(single.collation));
    const isBin = collation.endsWith('_bin');
    if (isBin && getCanonicalBytes(collation, width) <= DIRECT_MAX_BYTES) {
      return { name: single.dynamodb_name, type: 'S' };
    }
    if (!isBin && getCanonicalBytes(collation, width) <= CANONICAL_MAX_BYTES) {
      return { name: derivedName, type: 'S' };
    }
  }
  return { name: derivedName, type: 'B' };
}

export function buildTable(
  params: CreateTableParams,
  catalog: SchemaCatalog
): TablePlan {
  const tableCollation = supportedCollation(params.collation);
  const primaryNames = new Set(
    params.primary_key.map((name) => name.toLowerCase())
  );
  const seen = new Set<string>();
  const columns = params.column_list.map((col): ColumnDef => {
    const lower = col.name.toLowerCase();
    if (seen.has(lower)) {
      throw new SQLError({ err: 'ER_DUP_FIELDNAME', args: [col.name] });
    }
    seen.add(lower);
    const upper = col.mysqlType.toUpperCase();
    const typeName = TYPE_ALIASES[upper] ?? upper;
    const mysqlType = CATALOG_TYPES.find((type) => type === typeName);
    if (mysqlType === undefined) {
      throw new SQLError({ err: 'unsupported_type', args: [col.mysqlType] });
    }
    const family = FAMILY_BY_MYSQL_TYPE[mysqlType];
    const columnCollation =
      family !== undefined && CHARACTER_FAMILIES.has(family)
        ? supportedCollation(col.collation ?? params.collation)
        : null;
    let storedDefault: ColumnDefault = { kind: 'none' };
    if (Buffer.isBuffer(col.default)) {
      storedDefault = {
        kind: 'literal',
        value: { base64: col.default.toString('base64') },
      };
    } else if (
      col.default === null ||
      typeof col.default === 'number' ||
      typeof col.default === 'string'
    ) {
      storedDefault = { kind: 'literal', value: col.default };
    } else if (col.default !== undefined) {
      throw new SQLError({ err: 'unsupported_type', args: [col.name] });
    }
    return {
      column_name: col.name,
      dynamodb_name: lower,
      mysql_type: mysqlType,
      nullable: col.nullable !== false && !primaryNames.has(lower),
      unsigned: col.unsigned ?? false,
      auto_increment: false,
      length: col.length,
      precision: col.precision,
      scale: col.scale,
      fsp: col.fsp,
      charset:
        columnCollation === null
          ? null
          : charsetName(
              COLLATION_CHARSET_MAP[col.collation ?? params.collation]
            ),
      collation: columnCollation,
      default: storedDefault,
      comment: col.comment ?? '',
    };
  });
  const primaryColumns = resolveColumns(columns, params.primary_key);
  const jsonPrimary = primaryColumns.find((col) => col.mysql_type === 'JSON');
  if (jsonPrimary !== undefined) {
    throw new SQLError({
      err: 'ER_JSON_USED_AS_KEY',
      args: [jsonPrimary.column_name],
    });
  }
  const dataKey: KeyDefinition =
    primaryColumns.length === 0
      ? { name: 'DB_ROW_ID', type: 'N' }
      : keyFor(primaryColumns, 'DB_ROW_KEY');
  const db = catalog.databases.find(
    (d) => d.name.toLowerCase() === params.database.toLowerCase()
  );
  if (
    db?.tables.some((t) => t.name.toLowerCase() === params.table.toLowerCase())
  ) {
    throw new SQLError({ err: 'table_exists', args: [params.table] });
  }
  const tableUuid = randomUUID();
  const generation = `${params.table}_${randomUUID()}`;
  const secondary = [
    ...params.unique_list.map((def) => ({ def, unique: true })),
    ...params.index_list.map((def) => ({ def, unique: false })),
  ].map(({ def, unique }) => {
    const indexUuid = randomUUID();
    const hash = def.type === 'hash';
    const indexColumns = resolveColumns(
      columns,
      def.key_list.map((key) => key.name)
    );
    const json = indexColumns.find((col) => col.mysql_type === 'JSON');
    if (json !== undefined) {
      throw new SQLError({
        err: 'ER_JSON_USED_AS_KEY',
        args: [json.column_name],
      });
    }
    if (!hash) {
      let orderedBytes = 0;
      for (const col of indexColumns) {
        const family = FAMILY_BY_MYSQL_TYPE[col.mysql_type];
        const fixed = FIXED_ORDERED_WIDTH[col.mysql_type];
        if (fixed !== undefined) {
          orderedBytes += 1 + fixed;
        } else if (col.mysql_type === 'DECIMAL') {
          const limit =
            2n *
            (10n ** BigInt(col.precision ?? DEFAULT_DECIMAL_PRECISION) - 1n);
          let width = 1;
          while (256n ** BigInt(width) <= limit) {
            width++;
          }
          orderedBytes += 1 + width;
        } else if (col.length === null || /TEXT|BLOB/.test(col.mysql_type)) {
          throw new SQLError({
            err: 'ER_BLOB_KEY_WITHOUT_LENGTH',
            args: [col.column_name],
          });
        } else if (family !== undefined && BINARY_FAMILIES.has(family)) {
          orderedBytes += 1 + 2 * col.length + 2;
        } else if (
          family !== undefined &&
          CHARACTER_FAMILIES.has(family) &&
          col.collation !== null
        ) {
          orderedBytes += getWeightStringBytes(
            supportedCollation(getCollation(col.collation)),
            col.length
          );
        }
      }
      if (orderedBytes > ORDERED_KEY_MAX_BYTES) {
        throw new SQLError({
          err: 'ER_TOO_LONG_KEY',
          args: [ORDERED_KEY_MAX_BYTES],
        });
      }
    }
    const dynamodbTable = `${params.table}_${def.name}_${indexUuid}`;
    const keys: KeyDefinition[] = hash
      ? [keyFor(indexColumns, 'INDEX_KEY'), { name: 'TX_ID', type: 'N' }]
      : [
          { name: 'INDEX_PARTITION', type: 'S' },
          { name: 'INDEX_TX_ID', type: 'B' },
        ];
    const index: SecondaryIndexDef = {
      index_name: def.name,
      index_uuid: indexUuid,
      index_type: hash ? 'HASH' : 'BTREE',
      unique,
      columns: indexColumns.map((col) => col.column_name),
      dynamodb_table: dynamodbTable,
    };
    return {
      def: index,
      table: { table_uuid: tableUuid, dynamodb_table: dynamodbTable, keys },
    };
  });
  const primary: PrimaryIndexDef = {
    index_name: 'PRIMARY',
    unique: true,
    columns:
      primaryColumns.length === 0
        ? ['DB_ROW_ID']
        : primaryColumns.map((col) => col.column_name),
    dynamodb_name: dataKey.name,
  };
  const def: TableDef = {
    table_uuid: tableUuid,
    name: params.table,
    dynamodb_table: generation,
    charset: charsetName(COLLATION_CHARSET_MAP[params.collation]),
    collation: tableCollation,
    columns,
    indexes: [primary, ...secondary.map((index) => index.def)],
  };
  const databases: DatabaseDef[] =
    db === undefined
      ? [
          ...catalog.databases,
          {
            name: params.database,
            charset: charsetName(COLLATION_CHARSET_MAP[params.collation]),
            collation: tableCollation,
            tables: [def],
          },
        ]
      : catalog.databases.map((d) =>
          d === db ? { ...d, tables: [...d.tables, def] } : d
        );
  return {
    def,
    tables: [
      {
        table_uuid: tableUuid,
        dynamodb_table: generation,
        keys: [dataKey, { name: 'TX_ID', type: 'N' }],
      },
      ...secondary.map((index) => index.table),
    ],
    catalog: { ...catalog, databases },
  };
}

export function findTable(
  catalog: SchemaCatalog,
  database: string,
  table: string
): TableDef | undefined {
  const db = catalog.databases.find(
    (d) => d.name.toLowerCase() === database.toLowerCase()
  );
  return db?.tables.find((t) => t.name.toLowerCase() === table.toLowerCase());
}

export function removeTable(
  catalog: SchemaCatalog,
  database: string,
  target: TableDef
): SchemaCatalog {
  return {
    ...catalog,
    databases: catalog.databases.flatMap((d) => {
      if (d.name.toLowerCase() !== database.toLowerCase()) {
        return [d];
      }
      const tables = d.tables.filter((t) => t !== target);
      return tables.length === 0 ? [] : [{ ...d, tables }];
    }),
  };
}

export function toTableInfo(def: TableDef): TableInfo {
  const primary = def.indexes.find(
    (index): index is PrimaryIndexDef => index.index_name === 'PRIMARY'
  );
  const declaredPrimary = primary?.columns ?? [];
  const primaryColumns = declaredPrimary.includes('DB_ROW_ID')
    ? []
    : declaredPrimary;
  return {
    table: def.name,
    collation: getCollation(def.collation),
    primary_key: primaryColumns,
    primaryType: primaryColumns.length > 0 ? 'hash' : null,
    column_list: def.columns.map((col): EngineColumnDef => {
      const stored =
        col.default.kind === 'literal' ? col.default.value : undefined;
      return {
        name: col.column_name,
        mysqlType: col.mysql_type,
        length: col.length ?? undefined,
        precision: col.precision ?? undefined,
        scale: col.scale ?? undefined,
        fsp: col.fsp ?? undefined,
        unsigned: col.unsigned,
        collation:
          col.collation === null ? undefined : getCollation(col.collation),
        nullable: col.nullable,
        default:
          typeof stored === 'object' && stored !== null
            ? Buffer.from(stored.base64, 'base64')
            : stored,
        comment: col.comment,
      };
    }),
    indexList: def.indexes
      .filter((index): index is SecondaryIndexDef => 'index_uuid' in index)
      .map((index): IndexInfo => ({
        name: index.index_name,
        unique: index.unique,
        column_list: index.columns,
        type: index.index_type === 'HASH' ? 'hash' : 'btree',
      })),
    is_open: false,
    rowCount: 0n,
    tableSize: 0n,
  };
}
