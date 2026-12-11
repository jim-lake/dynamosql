import { randomUUID } from 'node:crypto';
import { zstdCompressSync } from 'node:zlib';

import { SQLError } from '../../../error';
import { escapeIdentifier, escapeValue } from '../../../tools/dynamodb_helper';
import { cellConvert } from '../helpers/cell_convert';

import { findTable, toTableInfo } from './catalog';
import {
  MVCC_TABLES,
  cancellationCodes,
  isConditionFailed,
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

const MAX_ATTEMPTS = 20;
const ROW_ID_RESERVE = 32;
const CONFLICT_MESSAGE =
  'mvcc insert kept conflicting with other commits; retry the statement';
const UNRESOLVED_MESSAGE =
  'mvcc insert commit outcome is unresolved; the row may still be inserted';

interface RowIdRange {
  next: number;
  end: number;
}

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
    if (
      table.indexes.length !== 1 ||
      table.indexes[0]?.index_name !== 'PRIMARY' ||
      table.indexes[0].columns.join(',') !== 'DB_ROW_ID'
    ) {
      throw new Error('unsupported');
    }
    if (rowTableUuid !== table.table_uuid) {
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
    const rowItem: ItemRecord = {
      DB_ROW_ID: { N: String(rowId) },
      TX_ID: { N: String(tx) },
      ...row,
    };
    const rowFields = Object.keys(rowItem)
      .map((name) => `${escapeValue(name)}: ?`)
      .join(', ');
    const payload = `{"overflow":false,"changes":[{"kind":"insert","table_uuid":${JSON.stringify(table.table_uuid)},"dynamodb_table":${JSON.stringify(table.dynamodb_table)},"pk":{"DB_ROW_ID":${rowId}},"values":${payloadJson(row)}}]}`;
    const highest = Math.max(snapshot.highest, tx);

    try {
      await params.dynamodb.transactionQL({
        list: [
          {
            sql: `INSERT INTO ${escapeIdentifier(MVCC_TABLES.transaction)} VALUE {'tx_domain': ${escapeValue(domain)}, 'tx_id': ${tx}, 'tx_uuid': ${escapeValue(txUuid)}, 'last_alive': ${Math.floor(Date.now() / 1000)}, 'parent_tx_id': ${snapshot.head}, 'schema_id': ${snapshot.schemaId}, 'payload_zstd': ?}`,
            bound: [{ B: zstdCompressSync(Buffer.from(payload)) }],
          },
          {
            sql: `INSERT INTO ${escapeIdentifier(`_${table.dynamodb_table}`)} VALUE {${rowFields}}`,
            bound: Object.values(rowItem),
          },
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
