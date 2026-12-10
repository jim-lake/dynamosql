import { randomUUID } from 'node:crypto';

import {
  GetItemCommand,
  ScanCommand,
  TransactionCanceledException,
  TransactWriteItemsCommand,
} from '@aws-sdk/client-dynamodb';
import { COLLATION_NAMES } from '@dynamosql/mvcc-index-encode';

import { COLLATIONS } from '../../../constants/mysql';
import { SQLError } from '../../../error';
import { getCollation } from '../../helpers/collation';

import { allocateId, isConditionFailed, numberOf } from './client';
import { encodePayload } from './codec';
import { createDynamoTable, deleteDynamoTable } from './physical';
import { readSnapshot } from './state';

import type {
  ColumnDef as EngineColumnDef,
  CreateTableParams,
  DropTableParams,
  IndexInfo,
  TableInfo,
  TableInfoParams,
  UniqueDefParam,
} from '../index';
import type { MvccClient } from './client';
import type { KeyAttribute } from './physical';
import type { AttributeValue } from '@aws-sdk/client-dynamodb';
import type {
  ColumnDef as CatalogColumn,
  ColumnDefault,
  DdlChange,
  IndexDef,
  MysqlType,
  PrimaryIndexDef,
  SchemaCatalog,
  SecondaryIndexDef,
  TableDef,
} from '@dynamodb/mvcc-types';

interface CollationInfo {
  name: string;
  charset: string;
  bytesPerChar: number;
}

interface GeneratedTable {
  table_uuid: string;
  dynamodb_table: string;
  keys: KeyAttribute[];
}

interface DdlPlan {
  intents: DdlChange[];
  catalog: SchemaCatalog;
  provision: { name: string; keys: KeyAttribute[] }[];
  retire: string[];
}

class UnresolvedCommit extends Error {}

const MAX_ATTEMPTS = 20;

const COLLATION_CHARSET: Record<
  string,
  { charset: string; bytesPerChar: number }
> = Object.fromEntries(
  COLLATION_NAMES.map((name) =>
    name.startsWith('ascii_')
      ? [name, { charset: 'ascii', bytesPerChar: 1 }]
      : [name, { charset: 'utf8mb4', bytesPerChar: 4 }]
  )
);

const TYPE_ALIASES: Record<string, string> = {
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
const INTEGER_TYPES = new Set<string>([
  'TINYINT',
  'SMALLINT',
  'MEDIUMINT',
  'INT',
  'BIGINT',
  'YEAR',
]);
const TEMPORAL_TYPES = new Set<string>([
  'DATE',
  'DATETIME',
  'TIMESTAMP',
  'TIME',
]);
const BINARY_TYPES = new Set<string>([
  'BINARY',
  'VARBINARY',
  'TINYBLOB',
  'BLOB',
  'MEDIUMBLOB',
  'LONGBLOB',
]);
const CHARACTER_TYPES = new Set<string>([
  'CHAR',
  'VARCHAR',
  'TINYTEXT',
  'TEXT',
  'MEDIUMTEXT',
  'LONGTEXT',
]);
const DIRECT_MAX_BYTES = 2048;
const CANONICAL_MAX_BYTES = 16;
const DIRECT_MAX_DECIMAL_PRECISION = 38;
const DEFAULT_DECIMAL_PRECISION = 10;

export async function createTable(
  mv: MvccClient,
  params: CreateTableParams
): Promise<void> {
  if (params.primaryType === 'btree') {
    throw new SQLError({
      err: 'ER_PK_INDEX_TYPE_UNSUPPORTED',
      args: ['BTREE'],
    });
  }
  const tableCollation = supportedCollation(params.collation);
  const primaryNames = new Set(
    params.primary_key.map((name) => name.toLowerCase())
  );
  const seen = new Set<string>();
  const columns: CatalogColumn[] = [];
  for (const col of params.column_list) {
    const lower = col.name.toLowerCase();
    if (seen.has(lower)) {
      throw new SQLError({ err: 'ER_DUP_FIELDNAME', args: [col.name] });
    }
    seen.add(lower);
    const upper = col.mysqlType.toUpperCase();
    const mysqlType = CATALOG_TYPES.find(
      (type) => type === (TYPE_ALIASES[upper] ?? upper)
    );
    if (mysqlType === undefined) {
      throw new SQLError({ err: 'unsupported_type', args: [col.mysqlType] });
    }
    const collation = CHARACTER_TYPES.has(mysqlType)
      ? supportedCollation(col.collation ?? params.collation).name
      : null;
    let stored: ColumnDefault = { kind: 'none' };
    if (Buffer.isBuffer(col.default)) {
      stored = {
        kind: 'literal',
        value: { base64: col.default.toString('base64') },
      };
    } else if (
      col.default === null ||
      typeof col.default === 'number' ||
      typeof col.default === 'string'
    ) {
      stored = { kind: 'literal', value: col.default };
    } else if (col.default !== undefined) {
      throw new SQLError({ err: 'unsupported_type', args: [col.name] });
    }
    columns.push({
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
        collation === null
          ? null
          : (COLLATION_CHARSET[collation]?.charset ?? null),
      collation,
      default: stored,
      comment: col.comment ?? '',
    });
  }

  const primaryColumns = resolveColumns(columns, params.primary_key);
  const dataKey: KeyAttribute =
    primaryColumns.length === 0
      ? { name: 'DB_ROW_ID', type: 'N' }
      : keyFor(primaryColumns, 'DB_ROW_KEY');
  const indexDefinitions: { def: UniqueDefParam; unique: boolean }[] = [
    ...params.unique_list.map((def) => ({ def, unique: true })),
    ...params.index_list.map((def) => ({ def, unique: false })),
  ];

  await runDdl(mv, (catalog) => {
    const db = catalog.databases.find(
      (d) => d.name.toLowerCase() === params.database.toLowerCase()
    );
    if (
      db?.tables.some(
        (t) => t.name.toLowerCase() === params.table.toLowerCase()
      )
    ) {
      throw new SQLError({ err: 'table_exists', args: [params.table] });
    }
    const tableUuid = randomUUID();
    const generation = `${params.table}_${randomUUID()}`;
    const dataTable: GeneratedTable = {
      table_uuid: tableUuid,
      dynamodb_table: generation,
      keys: [dataKey, { name: 'TX_ID', type: 'N' }],
    };
    const secondary = indexDefinitions.map(
      ({ def, unique }): { def: SecondaryIndexDef; table: GeneratedTable } => {
        const indexUuid = randomUUID();
        const hash = def.type === 'hash';
        const indexColumns = resolveColumns(
          columns,
          def.key_list.map((key) => key.name)
        );
        const json = hash
          ? indexColumns.find((col) => col.mysql_type === 'JSON')
          : undefined;
        if (json !== undefined) {
          throw new SQLError({
            err: 'ER_JSON_USED_AS_KEY',
            args: [json.column_name],
          });
        }
        const dynamodbTable = `${params.table}_${def.name}_${indexUuid}`;
        const keys: KeyAttribute[] = hash
          ? [keyFor(indexColumns, 'INDEX_KEY'), { name: 'TX_ID', type: 'N' }]
          : [
              { name: 'INDEX_PARTITION', type: 'S' },
              { name: 'INDEX_TX_ID', type: 'B' },
            ];
        return {
          def: {
            index_name: def.name,
            index_uuid: indexUuid,
            index_type: hash ? 'HASH' : 'BTREE',
            unique,
            columns: indexColumns.map((col) => col.column_name),
            dynamodb_table: dynamodbTable,
          },
          table: { table_uuid: tableUuid, dynamodb_table: dynamodbTable, keys },
        };
      }
    );
    const primary: PrimaryIndexDef = {
      index_name: 'PRIMARY',
      unique: true,
      columns:
        primaryColumns.length === 0
          ? ['DB_ROW_ID']
          : primaryColumns.map((col) => col.column_name),
      dynamodb_name: dataKey.name,
    };
    const tableDef: TableDef = {
      table_uuid: tableUuid,
      name: params.table,
      dynamodb_table: generation,
      charset: COLLATION_CHARSET[tableCollation.name]?.charset ?? '',
      collation: tableCollation.name,
      columns,
      indexes: [primary, ...secondary.map((index) => index.def)],
    };
    const tables = [dataTable, ...secondary.map((index) => index.table)];
    const databases =
      db === undefined
        ? [
            ...catalog.databases,
            {
              name: params.database,
              charset: tableCollation.charset,
              collation: tableCollation.name,
              tables: [tableDef],
            },
          ]
        : catalog.databases.map((d) =>
            d === db ? { ...d, tables: [...d.tables, tableDef] } : d
          );
    return {
      intents: tables.map((table) => ({
        kind: 'create_table',
        table_uuid: table.table_uuid,
        dynamodb_table: table.dynamodb_table,
      })),
      catalog: { ...catalog, databases },
      provision: tables.map((table) => ({
        name: `${mv.namespace}${table.dynamodb_table}`,
        keys: table.keys,
      })),
      retire: [],
    };
  });
}

function resolveColumns(
  columns: CatalogColumn[],
  names: readonly string[]
): CatalogColumn[] {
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

function keyFor(columns: CatalogColumn[], derivedName: string): KeyAttribute {
  const [single] = columns;
  if (columns.length !== 1 || single === undefined || single.nullable) {
    return { name: derivedName, type: 'B' };
  }
  const type = single.mysql_type;
  const width = single.length;
  const info =
    single.collation === null ? undefined : COLLATION_CHARSET[single.collation];
  const isBin = single.collation !== null && single.collation.endsWith('_bin');
  if (INTEGER_TYPES.has(type) || TEMPORAL_TYPES.has(type)) {
    return { name: single.dynamodb_name, type: 'N' };
  }
  if (
    type === 'DECIMAL' &&
    (single.precision ?? DEFAULT_DECIMAL_PRECISION) <=
      DIRECT_MAX_DECIMAL_PRECISION
  ) {
    return { name: single.dynamodb_name, type: 'N' };
  }
  if (BINARY_TYPES.has(type) && width !== null && width <= DIRECT_MAX_BYTES) {
    return { name: single.dynamodb_name, type: 'B' };
  }
  if (CHARACTER_TYPES.has(type) && info !== undefined && width !== null) {
    if (isBin && width * info.bytesPerChar <= DIRECT_MAX_BYTES) {
      return { name: single.dynamodb_name, type: 'S' };
    }
    if (!isBin && width * info.bytesPerChar <= CANONICAL_MAX_BYTES) {
      return { name: derivedName, type: 'S' };
    }
  }
  return { name: derivedName, type: 'B' };
}

export async function dropTable(
  mv: MvccClient,
  params: DropTableParams
): Promise<void> {
  await runDdl(mv, (catalog): DdlPlan => {
    const db = catalog.databases.find(
      (d) => d.name.toLowerCase() === params.database.toLowerCase()
    );
    const target = db?.tables.find(
      (t) => t.name.toLowerCase() === params.table.toLowerCase()
    );
    if (db === undefined || target === undefined) {
      throw new SQLError({ err: 'table_not_found', args: [params.table] });
    }
    const retiring = [
      { table_uuid: target.table_uuid, dynamodb_table: target.dynamodb_table },
      ...target.indexes
        .filter(isSecondaryIndex)
        .map((index) => ({
          table_uuid: target.table_uuid,
          dynamodb_table: index.dynamodb_table,
        })),
    ];
    return {
      intents: retiring.map((table) => ({ kind: 'retire_table', ...table })),
      catalog: {
        ...catalog,
        databases: catalog.databases.flatMap((d) => {
          if (d !== db) {
            return [d];
          }
          const tables = d.tables.filter((t) => t !== target);
          return tables.length === 0 ? [] : [{ ...d, tables }];
        }),
      },
      provision: [],
      retire: retiring.map((table) => `${mv.namespace}${table.dynamodb_table}`),
    };
  });
}

export async function getTableInfo(
  mv: MvccClient,
  params: TableInfoParams
): Promise<TableInfo> {
  const { catalog } = await readSnapshot(mv);
  const db = catalog.databases.find(
    (d) => d.name.toLowerCase() === params.database.toLowerCase()
  );
  const table = db?.tables.find(
    (t) => t.name.toLowerCase() === params.table.toLowerCase()
  );
  if (table === undefined) {
    throw new SQLError({ err: 'table_not_found', args: [params.table] });
  }
  const declaredPrimary =
    table.indexes.find((index) => index.index_name === 'PRIMARY')?.columns ??
    [];
  const primaryColumns = declaredPrimary.includes('DB_ROW_ID')
    ? []
    : declaredPrimary;
  return {
    table: table.name,
    collation: getCollation(table.collation),
    primary_key: primaryColumns,
    primaryType: primaryColumns.length > 0 ? 'hash' : null,
    column_list: table.columns.map((col): EngineColumnDef => {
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
    indexList: table.indexes
      .filter(isSecondaryIndex)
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

function isSecondaryIndex(index: IndexDef): index is SecondaryIndexDef {
  return index.index_name !== 'PRIMARY';
}

function supportedCollation(collation: COLLATIONS): CollationInfo {
  const name = COLLATIONS[collation].toLowerCase();
  const info = COLLATION_CHARSET[name];
  if (info === undefined) {
    throw new SQLError({
      err: 'ER_UNSUPPORTED_ENGINE_COLLATION',
      args: [COLLATIONS[collation]],
    });
  }
  return { name, ...info };
}

async function runDdl(
  mv: MvccClient,
  plan: (catalog: SchemaCatalog) => DdlPlan
): Promise<void> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const snapshot = await readSnapshot(mv);
    const next = plan(snapshot.catalog);
    const provisioned = next.provision.map((table) => table.name);
    const txUuid = randomUUID();
    let committed: boolean;
    try {
      const tx = await allocateId(
        mv,
        mv.tables.transaction,
        'tx_id',
        (id) => ({
          tx_domain: { S: mv.domain },
          tx_id: { N: String(id) },
          tx_uuid: { S: txUuid },
          last_alive: { N: String(Math.floor(Date.now() / 1000)) },
          parent_tx_id: { N: String(snapshot.head) },
          payload_zstd: {
            B: encodePayload({ overflow: false, changes: next.intents }),
          },
        }),
        txUuid
      );
      const created = await Promise.allSettled(
        next.provision.map((table) =>
          createDynamoTable(mv, table.name, table.keys)
        )
      );
      const failure = created.find(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected'
      );
      if (failure !== undefined) {
        throw failure.reason;
      }
      const schemaId =
        next.catalog.databases.length === 0
          ? 0
          : await allocateId(mv, mv.tables.schema, 'schema_id', (id) => ({
              tx_domain: { S: mv.domain },
              schema_id: { N: String(id) },
              payload_zstd: {
                B: encodePayload({ ...next.catalog, schema_id: id }),
              },
            }));
      committed = false;
      const current = await readSnapshot(mv);
      if (current.schemaId === snapshot.schemaId && tx >= current.floor) {
        try {
          await mv.client.send(
            new TransactWriteItemsCommand({
              TransactItems: [
                {
                  Update: {
                    TableName: mv.tables.state,
                    Key: { tx_domain: { S: mv.domain } },
                    UpdateExpression:
                      'SET #head = :tx, #parent = :head, #highest = :newHighest, #schema = :newSchema',
                    ConditionExpression:
                      '#head = :head AND #highest = :highest AND #floor = :floor AND #schema = :oldSchema AND :tx >= #floor',
                    ExpressionAttributeNames: {
                      '#head': 'head_tx_id',
                      '#parent': 'parent_tx_id',
                      '#highest': 'highest_committed_tx_id',
                      '#schema': 'schema_id',
                      '#floor': 'none_uncommitted_below_tx_id',
                    },
                    ExpressionAttributeValues: {
                      ':tx': { N: String(tx) },
                      ':head': { N: String(current.head) },
                      ':highest': { N: String(current.highest) },
                      ':newHighest': {
                        N: String(Math.max(current.highest, tx)),
                      },
                      ':floor': { N: String(current.floor) },
                      ':newSchema': { N: String(schemaId) },
                      ':oldSchema': { N: String(current.schemaId) },
                    },
                  },
                },
                {
                  Update: {
                    TableName: mv.tables.transaction,
                    Key: {
                      tx_domain: { S: mv.domain },
                      tx_id: { N: String(tx) },
                    },
                    UpdateExpression:
                      'SET #parent = :head, #schema = :newSchema',
                    ConditionExpression:
                      '#uuid = :uuid AND attribute_not_exists(#invalidated)',
                    ExpressionAttributeNames: {
                      '#parent': 'parent_tx_id',
                      '#schema': 'schema_id',
                      '#uuid': 'tx_uuid',
                      '#invalidated': 'invalidated',
                    },
                    ExpressionAttributeValues: {
                      ':head': { N: String(current.head) },
                      ':newSchema': { N: String(schemaId) },
                      ':uuid': { S: txUuid },
                    },
                  },
                },
              ],
            })
          );
          committed = true;
        } catch (err) {
          const retryable =
            isConditionFailed(err) ||
            (err instanceof TransactionCanceledException &&
              (err.CancellationReasons ?? []).some(
                (reason) => reason.Code === 'TransactionConflict'
              ));
          const status = (err as { $metadata?: { httpStatusCode?: number } })
            .$metadata?.httpStatusCode;
          if (!retryable) {
            if (status !== undefined && status >= 400 && status < 500) {
              throw err;
            }
            let cursor = (await readSnapshot(mv)).head;
            while (cursor !== 0 && cursor !== tx) {
              const link = await mv.client.send(
                new GetItemCommand({
                  TableName: mv.tables.transaction,
                  Key: {
                    tx_domain: { S: mv.domain },
                    tx_id: { N: String(cursor) },
                  },
                  ConsistentRead: true,
                })
              );
              cursor = numberOf(link.Item?.parent_tx_id);
            }
            if (cursor !== tx) {
              throw new UnresolvedCommit(
                'mvcc DDL commit outcome is unresolved; the table may still be published',
                { cause: err }
              );
            }
            committed = true;
          }
        }
      }
    } catch (err) {
      if (!(err instanceof UnresolvedCommit)) {
        await deleteTables(mv, provisioned);
      }
      throw err;
    }
    if (committed) {
      const now = Math.floor(Date.now() / 1000);
      let leased: boolean;
      let startKey: Record<string, AttributeValue> | undefined;
      do {
        const page = await mv.client.send(
          new ScanCommand({
            TableName: mv.tables.readerLease,
            FilterExpression: '#expires > :now',
            ExpressionAttributeNames: { '#expires': 'expires_at' },
            ExpressionAttributeValues: { ':now': { N: String(now) } },
            Select: 'COUNT',
            ConsistentRead: true,
            ExclusiveStartKey: startKey,
          })
        );
        leased = (page.Count ?? 0) > 0;
        startKey = leased ? undefined : page.LastEvaluatedKey;
      } while (startKey !== undefined);
      if (!leased) {
        await deleteTables(mv, next.retire);
      }
      return;
    }
    await deleteTables(mv, provisioned);
  }
  throw new Error(
    'mvcc DDL kept conflicting with other commits; retry the statement'
  );
}

async function deleteTables(mv: MvccClient, names: string[]): Promise<void> {
  const pending = names.splice(0);
  await Promise.all(
    pending.map((name) => deleteDynamoTable(mv, name).catch(() => undefined))
  );
}
