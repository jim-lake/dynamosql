import { randomUUID } from 'node:crypto';
import { zstdCompressSync } from 'node:zlib';

import { createIndexEncoder } from '@dynamosql/mvcc-index-encode';

import { SQLError } from '../../../error';
import { escapeIdentifier, escapeValue } from '../../../tools/dynamodb_helper';
import { cellConvert } from '../helpers/cell_convert';

import {
  findTable,
  indexColumnsFor,
  indexColumnsOf,
  keyFor,
  primaryColumnsOf,
  toTableInfo,
} from './catalog';
import {
  MVCC_TABLES,
  cancellationCodes,
  isConditionFailed,
  isVisible,
  readAttr,
  readSnapshot,
  rememberSnapshot,
  rememberTxGuess,
  snapshotCache,
  txGuesses,
} from './storage';
import { encodeRow, fitsDecimalExactly, payloadJson } from './values';

import type { ItemRecord } from '../../../tools/dynamodb_helper';
import type { AffectedResult, CellRow, InsertParams } from '../index';
import type { MvccContext, Snapshot } from './storage';
import type { AttributeValue } from '@aws-sdk/client-dynamodb';
import type { ColumnDef, TableDef } from '@dynamodb/mvcc-types';

const MAX_ATTEMPTS = 20;
const ROW_ID_RESERVE = 32;
const MAX_TRANSACTION_ITEMS = 100;
const ORDERED_SUFFIX_BYTES = 12;
const MS_PER_DAY = 86400000;
const ZERO_TEMPORAL_MS = -9000000000000000;
const CONFLICT_MESSAGE =
  'mvcc insert kept conflicting with other commits; retry the statement';
const UNRESOLVED_MESSAGE =
  'mvcc insert commit outcome is unresolved; the row may still be inserted';

interface RowIdRange {
  next: number;
  end: number;
}

interface UniqueCheck {
  keyName: string;
  keyValue: string;
  sql: string;
  bound: AttributeValue[];
}

type EncoderInput = number | bigint | string | Buffer | null;
type EncodedKey = number | bigint | string | Buffer;

const rowIdRanges = new WeakMap<object, Map<string, RowIdRange>>();

export async function insertRowList(
  params: InsertParams
): Promise<AffectedResult> {
  const given = params.list[0];
  if (
    params.list.length !== 1 ||
    given === undefined ||
    params.duplicate_mode !== undefined ||
    params.on_duplicate_update !== undefined
  ) {
    throw new Error('unsupported');
  }
  const ctx = params;
  const domain = params.session.transactionDomain;
  let snapshot =
    snapshotCache.get(params.dynamodb)?.get(domain) ??
    (await readSnapshot(ctx));

  let ranges = rowIdRanges.get(params.dynamodb);
  if (ranges === undefined) {
    ranges = new Map<string, RowIdRange>();
    rowIdRanges.set(params.dynamodb, ranges);
  }
  let tx = Math.max(
    txGuesses.get(params.dynamodb)?.get(domain) ?? 0,
    snapshot.highest + 1
  );
  const txUuid = randomUUID();
  let rowId = 0;
  let rowTableUuid = '';

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    ctx.signal.throwIfAborted();
    let table = findTable(snapshot.catalog, params.database, params.table);
    if (table === undefined && attempt === 0) {
      snapshot = await readSnapshot(ctx);
      table = findTable(snapshot.catalog, params.database, params.table);
    }
    if (table === undefined) {
      throw new SQLError({ err: 'table_not_found', args: [params.table] });
    }
    const declared = primaryColumnsOf(table);
    if (declared.length === 0 && rowTableUuid !== table.table_uuid) {
      const rangeKey = `${domain}\u0000${table.table_uuid}`;
      let range = ranges.get(rangeKey);
      if (range === undefined || range.next > range.end) {
        ctx.signal.throwIfAborted();
        const counter = await params.dynamodb.updateItem({
          table: MVCC_TABLES.autoIncrement,
          key: { table_uuid: { S: table.table_uuid } },
          expression:
            'SET #next_id = if_not_exists(#next_id, :start) + :increment',
          names: { '#next_id': 'next_id' },
          values: {
            ':start': { N: '1' },
            ':increment': { N: String(ROW_ID_RESERVE) },
          },
          returnValues: 'ALL_NEW',
        });
        const high = readAttr(
          counter,
          MVCC_TABLES.autoIncrement,
          'next_id',
          'N'
        );
        range = { next: high - ROW_ID_RESERVE, end: high - 1 };
        ranges.set(rangeKey, range);
      }
      rowId = range.next;
      range.next += 1;
      rowTableUuid = table.table_uuid;
    }

    const cellRow: CellRow = {};
    for (const column of toTableInfo(table).column_list) {
      const value = given[column.name];
      const mvccColumn = table.columns.find(
        (col) => col.column_name === column.name
      );
      if (
        value !== undefined &&
        mvccColumn !== undefined &&
        mvccColumn.mysql_type === 'DECIMAL' &&
        fitsDecimalExactly(mvccColumn, value)
      ) {
        cellRow[column.name] = String(value);
      } else if (value !== undefined) {
        cellRow[column.name] = cellConvert(value, column, {
          strict: params.session.strictMode,
          singleRow: params.single_row ?? false,
          ignore: params.is_ignore ?? false,
          timeZone: params.session.timeZone,
        });
      } else if (column.default !== undefined) {
        cellRow[column.name] = cellConvert(column.default, column, {
          strict: true,
          singleRow: true,
          ignore: false,
          timeZone: params.session.timeZone,
        });
      } else if (column.nullable) {
        cellRow[column.name] = null;
      } else {
        throw new SQLError({
          err: 'ER_NO_DEFAULT_FOR_FIELD',
          args: [column.name],
        });
      }
    }
    const row = encodeRow(table, cellRow, params.session.timeZone);

    let dataKey: { name: string; attr: AttributeValue; encoded: EncodedKey };
    if (declared.length === 0) {
      dataKey = {
        name: 'DB_ROW_ID',
        attr: { N: String(rowId) },
        encoded: BigInt(rowId),
      };
    } else {
      const key = keyFor(declared, 'DB_ROW_KEY');
      const encoded = hashKey(
        indexColumnsFor(declared),
        declared.map((col) => encoderInput(col, row)),
        undefined
      );
      const [single] = declared;
      const direct =
        declared.length === 1 &&
        single !== undefined &&
        key.name === single.dynamodb_name;
      const attr = direct ? row[key.name] : keyAttr(key.type, encoded);
      if (attr === undefined || isEmptyKey(attr)) {
        throw new SQLError({ err: 'ER_DATA_OUT_OF_RANGE', args: [key.name] });
      }
      dataKey = { name: key.name, attr, encoded };
    }

    const rowItem: ItemRecord = {
      [dataKey.name]: dataKey.attr,
      TX_ID: { N: String(tx) },
      ...row,
    };
    const targets: ItemRecord =
      declared.length === 0 ? { DB_ROW_ID: dataKey.attr } : {};
    for (const col of declared) {
      targets[col.dynamodb_name] = row[col.dynamodb_name] ?? { NULL: true };
    }
    if (declared.length > 0) {
      targets[dataKey.name] = dataKey.attr;
    }

    const indexItems: { table: string; item: ItemRecord; payload: string }[] =
      [];
    const uniqueChecks: UniqueCheck[] = [];
    let ordinal = 0;
    for (const index of table.indexes) {
      if (index.index_name === 'PRIMARY' || !('index_uuid' in index)) {
        continue;
      }
      const columns = indexColumnsOf(table, index);
      const values = columns.map((col) => encoderInput(col, row));
      const userAttrs: ItemRecord = {};
      for (const col of columns) {
        userAttrs[col.dynamodb_name] = row[col.dynamodb_name] ?? { NULL: true };
      }
      const common: ItemRecord = { ...userAttrs, ...targets };
      const encoderColumns = indexColumnsFor(columns);
      const unique = index.unique && !values.some((value) => value === null);
      const keyValue = values.map((value) => String(value)).join('-');
      const indexTable = `_${index.dynamodb_table}`;

      if (index.index_type === 'BTREE') {
        const encoder = createIndexEncoder({
          indexType: 'BTREE',
          columns: encoderColumns,
        });
        const indexTxId = encoder(values as never, tx, ordinal);
        ordinal += 1;
        indexItems.push({
          table: index.dynamodb_table,
          item: {
            INDEX_PARTITION: { S: 'ALL' },
            INDEX_TX_ID: { B: indexTxId },
            TX_ID: { N: String(tx) },
            ...common,
          },
          payload: indexPayload(
            table,
            index.dynamodb_table,
            { INDEX_TX_ID: { B: indexTxId } },
            common
          ),
        });
        if (unique) {
          const prefix = indexTxId.subarray(
            0,
            indexTxId.length - ORDERED_SUFFIX_BYTES
          );
          uniqueChecks.push({
            keyName: index.index_name,
            keyValue,
            sql: `SELECT * FROM ${escapeIdentifier(indexTable)} WHERE INDEX_PARTITION = ? AND INDEX_TX_ID BETWEEN ? AND ? ORDER BY INDEX_TX_ID DESC`,
            bound: [
              { S: 'ALL' },
              {
                B: Buffer.concat([
                  prefix,
                  Buffer.alloc(ORDERED_SUFFIX_BYTES, 0x00),
                ]),
              },
              {
                B: Buffer.concat([
                  prefix,
                  Buffer.alloc(ORDERED_SUFFIX_BYTES, 0xff),
                ]),
              },
            ],
          });
        }
        continue;
      }

      const partition = keyFor(columns, 'INDEX_KEY');
      const partitionAttr = keyAttr(
        partition.type,
        hashKey(encoderColumns, values, dataKey.encoded)
      );
      if (isEmptyKey(partitionAttr)) {
        continue;
      }
      indexItems.push({
        table: index.dynamodb_table,
        item: {
          [partition.name]: partitionAttr,
          TX_ID: { N: String(tx) },
          ...common,
        },
        payload: indexPayload(
          table,
          index.dynamodb_table,
          { [partition.name]: partitionAttr },
          common
        ),
      });
      if (unique) {
        uniqueChecks.push({
          keyName: index.index_name,
          keyValue,
          sql: `SELECT * FROM ${escapeIdentifier(indexTable)} WHERE ${escapeIdentifier(partition.name)} = ? AND TX_ID <= ${snapshot.highest} ORDER BY TX_ID DESC`,
          bound: [partitionAttr],
        });
      }
    }

    const itemCount = indexItems.length + 3;
    if (itemCount > MAX_TRANSACTION_ITEMS) {
      throw new Error(
        `mvcc insert needs ${itemCount} transaction items; the limit is ${MAX_TRANSACTION_ITEMS}`
      );
    }
    const changes = [
      indexPayload(
        table,
        table.dynamodb_table,
        { [dataKey.name]: dataKey.attr },
        row
      ),
      ...indexItems.map((write) => write.payload),
    ];
    const payload = `{"overflow":false,"changes":[${changes.join(',')}]}`;

    if (declared.length > 0) {
      const rows = await ctx.dynamodb.queryQL({
        sql: `SELECT * FROM ${escapeIdentifier(`_${table.dynamodb_table}`)} WHERE ${escapeIdentifier(dataKey.name)} = ? AND TX_ID <= ${snapshot.highest} ORDER BY TX_ID DESC`,
        bound: [dataKey.attr],
        consistent: true,
      });
      const keyValue =
        dataKey.attr.B === undefined
          ? String(dataKey.attr.S ?? dataKey.attr.N)
          : Buffer.from(dataKey.attr.B).toString('hex');
      await throwIfLiveVisible(ctx, snapshot, rows, 'PRIMARY', keyValue);
    }
    for (const check of uniqueChecks) {
      const rows = await ctx.dynamodb.queryQL({
        sql: check.sql,
        bound: check.bound,
        consistent: true,
      });
      await throwIfLiveVisible(
        ctx,
        snapshot,
        rows,
        check.keyName,
        check.keyValue
      );
    }

    const highest = Math.max(snapshot.highest, tx);

    try {
      await params.dynamodb.transactionQL({
        list: [
          {
            sql: `INSERT INTO ${escapeIdentifier(MVCC_TABLES.transaction)} VALUE {'tx_domain': ${escapeValue(domain)}, 'tx_id': ${tx}, 'tx_uuid': ${escapeValue(txUuid)}, 'last_alive': ${Math.floor(Date.now() / 1000)}, 'parent_tx_id': ${snapshot.head}, 'schema_id': ${snapshot.schemaId}, 'payload_zstd': ?}`,
            bound: [{ B: zstdCompressSync(Buffer.from(payload)) }],
          },
          {
            sql: `INSERT INTO ${escapeIdentifier(`_${table.dynamodb_table}`)} VALUE {${Object.keys(
              rowItem
            )
              .map((name) => `${escapeValue(name)}: ?`)
              .join(', ')}}`,
            bound: Object.values(rowItem),
          },
          ...indexItems.map((write) => ({
            sql: `INSERT INTO ${escapeIdentifier(`_${write.table}`)} VALUE {${Object.keys(
              write.item
            )
              .map((name) => `${escapeValue(name)}: ?`)
              .join(', ')}}`,
            bound: Object.values(write.item),
          })),
          {
            sql: `UPDATE ${escapeIdentifier(MVCC_TABLES.state)} SET head_tx_id = ${tx}, parent_tx_id = ${snapshot.head}, highest_committed_tx_id = ${highest}, schema_id = ${snapshot.schemaId} WHERE tx_domain = ${escapeValue(domain)} AND head_tx_id = ${snapshot.head} AND highest_committed_tx_id = ${snapshot.highest} AND none_uncommitted_below_tx_id = ${snapshot.floor} AND schema_id = ${snapshot.schemaId} AND ${tx} >= none_uncommitted_below_tx_id`,
          },
        ],
      });
      rememberSnapshot(ctx, { ...snapshot, head: tx, highest });
      rememberTxGuess(ctx, tx);
      return { affectedRows: 1 };
    } catch (err) {
      const codes = cancellationCodes(err);
      const retryable =
        isConditionFailed(err) ||
        codes.includes('TransactionConflict') ||
        codes.includes('DuplicateItem');
      if (!retryable) {
        const metadata =
          err instanceof Object && '$metadata' in err
            ? err.$metadata
            : undefined;
        const status =
          metadata instanceof Object && 'httpStatusCode' in metadata
            ? metadata.httpStatusCode
            : undefined;
        if (typeof status === 'number' && status >= 400 && status < 500) {
          throw err;
        }
        let cursor = (await readSnapshot(ctx)).head;
        while (cursor > tx) {
          ctx.signal.throwIfAborted();
          const [link] = await params.dynamodb.queryQL({
            sql: `SELECT parent_tx_id FROM ${escapeIdentifier(MVCC_TABLES.transaction)} WHERE tx_domain = ${escapeValue(domain)} AND tx_id = ${cursor}`,
            consistent: true,
            limit: 1,
          });
          if (link === undefined) {
            throw new Error(UNRESOLVED_MESSAGE, { cause: err });
          }
          cursor = readAttr(link, MVCC_TABLES.transaction, 'parent_tx_id', 'N');
        }
        if (cursor !== tx) {
          throw new Error(UNRESOLVED_MESSAGE, { cause: err });
        }
        rememberTxGuess(ctx, tx);
        return { affectedRows: 1 };
      }
      snapshot = await readSnapshot(ctx);
      const [latest] = await params.dynamodb.queryQL({
        sql: `SELECT tx_id FROM ${escapeIdentifier(MVCC_TABLES.transaction)} WHERE tx_domain = ${escapeValue(domain)} ORDER BY tx_id DESC`,
        consistent: true,
        limit: 1,
      });
      const transactionHighest =
        latest === undefined
          ? 0
          : readAttr(latest, MVCC_TABLES.transaction, 'tx_id', 'N');
      tx = Math.max(transactionHighest, snapshot.highest) + 1;
    }
  }
  throw new Error(CONFLICT_MESSAGE);
}

function hashKey(
  columns: ReturnType<typeof indexColumnsFor>,
  values: EncoderInput[],
  encodedPk: EncodedKey | undefined
): EncodedKey {
  const encoder: (values: unknown, encodedPk?: unknown) => EncodedKey =
    createIndexEncoder({ indexType: 'HASH', columns }) as never;
  if (columns.some((col) => col.nullable === true)) {
    return encoder(values, encodedPk);
  }
  return encoder(values);
}

function keyAttr(type: 'B' | 'N' | 'S', value: EncodedKey): AttributeValue {
  if (type === 'B') {
    return { B: Buffer.from(value as Buffer) };
  }
  if (type === 'S') {
    return { S: String(value) };
  }
  return { N: String(value) };
}

function isEmptyKey(attr: AttributeValue): boolean {
  return attr.S === '' || (attr.B !== undefined && attr.B.length === 0);
}

function indexPayload(
  table: TableDef,
  dynamodbTable: string,
  pk: ItemRecord,
  values: ItemRecord
): string {
  return `{"kind":"insert","table_uuid":${JSON.stringify(table.table_uuid)},"dynamodb_table":${JSON.stringify(dynamodbTable)},"pk":${payloadJson(pk)},"values":${payloadJson(values)}}`;
}

function msTextToMicros(text: string): bigint {
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? text.slice(1) : text).split(
    '.'
  );
  const micros =
    BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0').slice(0, 3));
  return negative ? -micros : micros;
}

function encoderInput(col: ColumnDef, row: ItemRecord): EncoderInput {
  const attr = row[col.dynamodb_name];
  if (attr === undefined || attr.NULL === true) {
    return null;
  }
  if (attr.S !== undefined) {
    return attr.S;
  }
  if (attr.B !== undefined) {
    if (col.mysql_type === 'DOUBLE' || col.mysql_type === 'FLOAT') {
      const restored = Buffer.from(attr.B);
      if ((restored[0] ?? 0) & 0x80) {
        restored[0] = (restored[0] ?? 0) ^ 0x80;
      } else {
        for (let i = 0; i < restored.length; i++) {
          restored[i] = ~(restored[i] ?? 0) & 0xff;
        }
      }
      return restored.readDoubleBE(0);
    }
    return Buffer.from(attr.B);
  }
  const text = attr.N;
  if (text === undefined) {
    throw new Error(`mvcc ${col.column_name} has no stored value`);
  }
  switch (col.mysql_type) {
    case 'BIGINT':
      return BigInt(text);
    case 'BIT':
      return (col.length ?? 1) <= 53 ? Number(text) : BigInt(text);
    case 'DECIMAL': {
      if ((col.precision ?? 0) <= 15) {
        return Number(text);
      }
      const scale = col.scale ?? 0;
      const negative = text.startsWith('-');
      const digits = negative ? text.slice(1) : text;
      const [whole = '0', fraction = ''] = digits.split('.');
      const scaled = (whole + fraction.padEnd(scale, '0')).replace(
        /^0+(?=\d)/,
        ''
      );
      return BigInt(negative ? `-${scaled}` : scaled);
    }
    case 'DATE': {
      const ms = Number(text);
      if (ms === ZERO_TEMPORAL_MS || ms % MS_PER_DAY !== 0) {
        throw new SQLError({
          err: 'ER_DATA_OUT_OF_RANGE',
          args: [col.column_name],
        });
      }
      return ms / MS_PER_DAY;
    }
    case 'DATETIME':
    case 'TIMESTAMP':
      return msTextToMicros(text);
    case 'TIME':
      return Number(msTextToMicros(text));
    case 'YEAR': {
      const ms = Number(text);
      if (ms === ZERO_TEMPORAL_MS) {
        throw new SQLError({
          err: 'ER_DATA_OUT_OF_RANGE',
          args: [col.column_name],
        });
      }
      return new Date(ms).getUTCFullYear();
    }
    default:
      return Number(text);
  }
}

async function throwIfLiveVisible(
  ctx: MvccContext,
  snapshot: Snapshot,
  rows: ItemRecord[],
  keyName: string,
  keyValue: string
): Promise<void> {
  for (const row of rows) {
    ctx.signal?.throwIfAborted();
    const txId = Number(readAttr(row, keyName, 'TX_ID', 'N'));
    if (!(await isVisible(ctx, snapshot, txId))) {
      continue;
    }
    if (row.DELETED?.BOOL !== true) {
      throw new SQLError({
        err: 'dup_primary_key_entry',
        args: [keyValue, keyName],
      });
    }
    return;
  }
}
