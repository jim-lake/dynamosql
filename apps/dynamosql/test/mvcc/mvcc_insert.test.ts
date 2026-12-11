import { assert } from 'chai';
import { zstdDecompressSync } from 'node:zlib';

import * as DynamoSQL from '../../src/callbacks';
import { createDynamoDB } from '../../src/lib/dynamodb';
import { readAttr } from '../../src/lib/engine/mvcc/storage';
import { testNamespace } from '../test_namespace';

import type { Session } from '../../src/session';
import type { ItemRecord } from '../../src/tools/dynamodb_helper';
import type { SchemaCatalog } from '@dynamodb/mvcc-types';

const DB = 'mvcc_insert_suite';
const DOMAIN = '__dynamosql_default';

type Conn = Session;

function runQuery(conn: Conn, sql: string): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const rows: Record<string, unknown>[] = [];
    const q = conn.query(sql, []);
    q.on('error', reject);
    q.on('result', (row: Record<string, unknown>) => rows.push(row));
    q.on('end', () => resolve(rows));
  });
}

async function errorCode(conn: Conn, sql: string): Promise<unknown> {
  try {
    await runQuery(conn, sql);
  } catch (err) {
    return (err as { code?: unknown }).code;
  }
  return null;
}

function num(item: ItemRecord | undefined, name: string): number {
  return readAttr(item, name, name, 'N');
}

function requireRow(rows: ItemRecord[], what: string): ItemRecord {
  const [row] = rows;
  if (row === undefined) {
    throw new Error(`no row for ${what}`);
  }
  return row;
}

function decodeZstdJson(bytes: Uint8Array): unknown {
  return JSON.parse(zstdDecompressSync(bytes).toString('utf8'));
}

describe('mvcc INSERT', function () {
  this.timeout(120000);
  const namespace = testNamespace();
  const dynamo = createDynamoDB({ namespace, region: process.env.AWS_REGION });
  let conn: Conn;

  before(async function () {
    if (!process.env.TEST_RUN_SLOW) {
      return this.skip();
    }
    conn = DynamoSQL.createConnection({ namespace }) as Session;
    await runQuery(conn, `CREATE DATABASE IF NOT EXISTS ${DB}`);
  });

  after(async function () {
    if (!process.env.TEST_RUN_SLOW) {
      return;
    }
    try {
      await runQuery(conn, `DROP DATABASE IF EXISTS ${DB}`);
    } finally {
      conn.destroy();
    }
  });

  async function readCatalog(): Promise<SchemaCatalog> {
    const state = await stateRow();
    const schemaId = num(state, 'schema_id');
    const schema = requireRow(
      await dynamo.queryQL({
        sql: `SELECT * FROM "__mvcc_schema" WHERE tx_domain = '${DOMAIN}' AND schema_id = ${schemaId}`,
        consistent: true,
        limit: 1,
      }),
      `schema ${schemaId}`
    );
    return decodeZstdJson(
      readAttr(schema, 'schema', 'payload_zstd', 'B')
    ) as SchemaCatalog;
  }

  async function tableDef(name: string) {
    const catalog = await readCatalog();
    const table = catalog.databases
      .find((d) => d.name === DB)
      ?.tables.find((t) => t.name === name);
    if (table === undefined) {
      throw new Error(`catalog has no table ${DB}.${name}`);
    }
    return table;
  }

  async function stateRow(): Promise<ItemRecord> {
    return requireRow(
      await dynamo.queryQL({
        sql: `SELECT * FROM "__mvcc_state" WHERE tx_domain = '${DOMAIN}'`,
        consistent: true,
        limit: 1,
      }),
      'state'
    );
  }

  async function headTxId(): Promise<number> {
    return num(await stateRow(), 'head_tx_id');
  }

  async function txRecord(tx: number): Promise<ItemRecord> {
    return requireRow(
      await dynamo.queryQL({
        sql: `SELECT * FROM "__mvcc_transaction" WHERE tx_domain = '${DOMAIN}' AND tx_id = ${tx}`,
        consistent: true,
        limit: 1,
      }),
      `transaction ${tx}`
    );
  }

  async function physicalRows(physical: string): Promise<ItemRecord[]> {
    return dynamo.queryQL({
      sql: `SELECT * FROM "${physical}"`,
      consistent: true,
    });
  }

  async function chainFrom(head: number, stopAt: number): Promise<number[]> {
    const txs: number[] = [];
    let cursor = head;
    while (cursor !== stopAt) {
      assert.notEqual(cursor, 0, 'chain reached genesis before the stop tx');
      txs.push(cursor);
      cursor = num(await txRecord(cursor), 'parent_tx_id');
    }
    return txs;
  }

  it('one INSERT writes one physical row with native types and a matching transaction payload', async function () {
    await runQuery(
      conn,
      `CREATE TABLE ${DB}.wide (i INT, b BIGINT, v VARCHAR(20), t TEXT, vb VARBINARY(8), d DOUBLE, dc DECIMAL(10,2), dt DATETIME(3), j JSON, n INT NULL, dflt INT DEFAULT 7) ENGINE=mvcc`
    );
    const table = await tableDef('wide');
    function dn(column: string): string {
      return (
        table.columns.find((c) => c.column_name === column)?.dynamodb_name ?? ''
      );
    }
    const prevHead = await headTxId();
    const schemaBefore = num(await stateRow(), 'schema_id');

    await runQuery(
      conn,
      `INSERT INTO ${DB}.wide (i, b, v, t, vb, d, dc, dt, j) VALUES (42, 5, 'abc  ', 'text value', X'ff00', 1.5, 12.34, '2024-01-02 03:04:05.123', '{"a": 1}')`
    );

    const tx = await headTxId();
    assert.isAbove(tx, prevHead);
    const rows = await physicalRows(`_${table.dynamodb_table}`);
    assert.lengthOf(rows, 1);
    const row = rows[0];
    assert.isDefined(row);
    if (row === undefined) {
      return;
    }
    assert.equal(num(row, 'TX_ID'), tx);
    assert.isAbove(num(row, 'DB_ROW_ID'), 0);
    assert.deepEqual(row[dn('i')], { N: '42' });
    assert.deepEqual(row[dn('b')], { N: '5' });
    assert.deepEqual(row[dn('v')], { S: 'abc  ' });
    assert.deepEqual(row[dn('t')], { S: 'text value' });
    assert.equal(
      Buffer.from(readAttr(row, 'wide', dn('vb'), 'B')).toString('hex'),
      'ff00'
    );
    assert.deepEqual(row[dn('d')], { N: '1.5' });
    assert.deepEqual(row[dn('dc')], { N: '12.34' });
    assert.deepEqual(row[dn('dt')], {
      N: String(Date.UTC(2024, 0, 2, 3, 4, 5, 123)),
    });
    assert.deepEqual(decodeZstdJson(readAttr(row, 'wide', dn('j'), 'B')), {
      a: 1,
    });
    assert.deepEqual(row[dn('n')], { NULL: true });
    assert.deepEqual(row[dn('dflt')], { N: '7' });
    assert.deepEqual(
      Object.keys(row).sort(),
      [
        'DB_ROW_ID',
        'TX_ID',
        ...table.columns.map((c) => c.dynamodb_name),
      ].sort()
    );

    const state = await stateRow();
    assert.equal(num(state, 'head_tx_id'), tx);
    assert.equal(num(state, 'highest_committed_tx_id'), tx);
    assert.equal(num(state, 'parent_tx_id'), prevHead);
    assert.equal(num(state, 'schema_id'), schemaBefore);

    const record = await txRecord(tx);
    assert.equal(num(record, 'parent_tx_id'), prevHead);
    assert.isString(record.tx_uuid?.S);
    assert.equal(num(record, 'schema_id'), schemaBefore);
    const payload = decodeZstdJson(
      readAttr(record, 'tx', 'payload_zstd', 'B')
    ) as {
      overflow: boolean;
      changes: {
        kind: string;
        table_uuid: string;
        dynamodb_table: string;
        pk: Record<string, number>;
        values: Record<string, unknown>;
      }[];
    };
    assert.isFalse(payload.overflow);
    assert.lengthOf(payload.changes, 1);
    const change = payload.changes[0];
    assert.isDefined(change);
    if (change === undefined) {
      return;
    }
    assert.equal(change.kind, 'insert');
    assert.equal(change.table_uuid, table.table_uuid);
    assert.equal(change.dynamodb_table, table.dynamodb_table);
    assert.deepEqual(change.pk, { DB_ROW_ID: num(row, 'DB_ROW_ID') });
    assert.deepEqual(change.values[dn('i')], 42);
    assert.deepEqual(change.values[dn('v')], 'abc  ');
    assert.deepEqual(change.values[dn('vb')], {
      base64: Buffer.from([0xff, 0]).toString('base64'),
    });
    assert.isNull(change.values[dn('n')]);
    assert.deepEqual(change.values[dn('dflt')], 7);
    assert.deepEqual(
      change.values[dn('dt')],
      Date.UTC(2024, 0, 2, 3, 4, 5, 123)
    );
    assert.deepEqual(
      decodeZstdJson(
        Buffer.from(
          (change.values[dn('j')] as { base64: string }).base64,
          'base64'
        )
      ),
      { a: 1 }
    );
  });

  it('sequential inserts produce increasing tx ids, a parent chain back to CREATE, and unique increasing DB_ROW_IDs', async function () {
    await runQuery(conn, `CREATE TABLE ${DB}.seq (v INT) ENGINE=mvcc`);
    const createTx = await headTxId();
    for (let i = 1; i <= 3; i++) {
      await runQuery(conn, `INSERT INTO ${DB}.seq (v) VALUES (${i})`);
    }
    const head = await headTxId();
    const chain = await chainFrom(head, createTx);
    assert.lengthOf(chain, 3);
    const ascending = [...chain].reverse();
    for (let i = 1; i < ascending.length; i++) {
      assert.isAbove(ascending[i] ?? 0, ascending[i - 1] ?? 0);
    }
    const table = await tableDef('seq');
    const rows = await physicalRows(`_${table.dynamodb_table}`);
    assert.lengthOf(rows, 3);
    const byTx = [...rows].sort((a, b) => num(a, 'TX_ID') - num(b, 'TX_ID'));
    assert.deepEqual(
      byTx.map((r) => num(r, 'TX_ID')),
      ascending
    );
    assert.equal(new Set(byTx.map((r) => num(r, 'DB_ROW_ID'))).size, 3);
  });

  it('insert right after CREATE TABLE and a second insert in the same process take only the single-transaction path', async function () {
    await runQuery(conn, `CREATE TABLE ${DB}.opt (v INT) ENGINE=mvcc`);
    const session = DynamoSQL.createConnection({ namespace }) as Session;
    try {
      await runQuery(session, `INSERT INTO ${DB}.opt (v) VALUES (0)`);
      const dynamodb = session.dynamodb;
      const calls = { queryQL: 0, transactionQL: 0 };
      const originalQuery = dynamodb.queryQL;
      const originalTransaction = dynamodb.transactionQL;
      dynamodb.queryQL = ((...args: unknown[]) => {
        calls.queryQL++;
        return Reflect.apply(originalQuery, dynamodb, args);
      }) as typeof dynamodb.queryQL;
      dynamodb.transactionQL = ((...args: unknown[]) => {
        calls.transactionQL++;
        return Reflect.apply(originalTransaction, dynamodb, args);
      }) as typeof dynamodb.transactionQL;
      try {
        for (let i = 1; i <= 2; i++) {
          calls.queryQL = 0;
          calls.transactionQL = 0;
          await runQuery(session, `INSERT INTO ${DB}.opt (v) VALUES (${i})`);
          assert.equal(calls.transactionQL, 1, `insert ${i} transactions`);
          assert.equal(calls.queryQL, 0, `insert ${i} state reads`);
        }
      } finally {
        dynamodb.queryQL = originalQuery;
        dynamodb.transactionQL = originalTransaction;
      }
    } finally {
      session.destroy();
    }
  });

  it('a stale cached snapshot recovers from a competing commit and keeps every transaction in the chain', async function () {
    await runQuery(conn, `CREATE TABLE ${DB}.stale (v INT) ENGINE=mvcc`);
    const createTx = await headTxId();
    const first = DynamoSQL.createConnection({ namespace }) as Session;
    const second = DynamoSQL.createConnection({ namespace }) as Session;
    try {
      await runQuery(first, `INSERT INTO ${DB}.stale (v) VALUES (1)`);
      await runQuery(second, `INSERT INTO ${DB}.stale (v) VALUES (2)`);
      await runQuery(first, `INSERT INTO ${DB}.stale (v) VALUES (3)`);
    } finally {
      first.destroy();
      second.destroy();
    }
    const head = await headTxId();
    const chain = await chainFrom(head, createTx);
    assert.lengthOf(chain, 3);
    const table = await tableDef('stale');
    const rows = await physicalRows(`_${table.dynamodb_table}`);
    assert.lengthOf(rows, 3);
    assert.sameMembers(
      rows.map((r) => num(r, 'TX_ID')),
      chain
    );
  });

  it('eight concurrent inserts from separate connections all succeed and form a linear chain', async function () {
    await runQuery(conn, `CREATE TABLE ${DB}.conc (v INT) ENGINE=mvcc`);
    const createTx = await headTxId();
    const sessions = Array.from(
      { length: 8 },
      () => DynamoSQL.createConnection({ namespace }) as Session
    );
    try {
      await Promise.all(
        sessions.map((s, i) =>
          runQuery(s, `INSERT INTO ${DB}.conc (v) VALUES (${i})`)
        )
      );
    } finally {
      for (const s of sessions) {
        s.destroy();
      }
    }
    const head = await headTxId();
    const chain = await chainFrom(head, createTx);
    assert.lengthOf(chain, 8);
    const table = await tableDef('conc');
    const rows = await physicalRows(`_${table.dynamodb_table}`);
    assert.lengthOf(rows, 8);
    assert.equal(new Set(rows.map((r) => num(r, 'TX_ID'))).size, 8);
    assert.equal(new Set(rows.map((r) => num(r, 'DB_ROW_ID'))).size, 8);
    assert.sameMembers(
      rows.map((r) => num(r, 'TX_ID')),
      chain
    );
  });

  it('BIGINT above 2^53 and BIGINT UNSIGNED / DECIMAL max values are stored exactly', async function () {
    await runQuery(
      conn,
      `CREATE TABLE ${DB}.big (b BIGINT, u BIGINT UNSIGNED, dc DECIMAL(30,0)) ENGINE=mvcc`
    );
    const digits = '123456789012345678901234567890';
    await runQuery(
      conn,
      `INSERT INTO ${DB}.big (b, u, dc) VALUES (9007199254740993, 18446744073709551615, '${digits}')`
    );
    const table = await tableDef('big');
    const rows = await physicalRows(`_${table.dynamodb_table}`);
    const row = requireRow(rows, 'big');
    assert.deepEqual(row[table.columns[0]?.dynamodb_name ?? ''], {
      N: '9007199254740993',
    });
    assert.deepEqual(row[table.columns[1]?.dynamodb_name ?? ''], {
      N: '18446744073709551615',
    });
    assert.deepEqual(row[table.columns[2]?.dynamodb_name ?? ''], { N: digits });
    const record = await txRecord(num(row, 'TX_ID'));
    const text = zstdDecompressSync(
      readAttr(record, 'tx', 'payload_zstd', 'B')
    ).toString('utf8');
    assert.include(text, '9007199254740993');
    assert.include(text, '18446744073709551615');
    assert.include(text, digits);
  });

  it('insert into a missing table fails with ER_NO_SUCH_TABLE', async function () {
    assert.equal(
      await errorCode(conn, `INSERT INTO ${DB}.no_such_table (v) VALUES (1)`),
      'ER_NO_SUCH_TABLE'
    );
  });

  it('strict-mode insert omitting a NOT NULL column without default fails with ER_NO_DEFAULT_FOR_FIELD', async function () {
    const strict = DynamoSQL.createConnection({ namespace }) as Session;
    try {
      await runQuery(strict, `SET SESSION sql_mode = 'STRICT_TRANS_TABLES'`);
      await runQuery(
        strict,
        `CREATE TABLE ${DB}.nn (a INT NOT NULL, b INT) ENGINE=mvcc`
      );
      assert.equal(
        await errorCode(strict, `INSERT INTO ${DB}.nn (b) VALUES (1)`),
        'ER_NO_DEFAULT_FOR_FIELD'
      );
    } finally {
      strict.destroy();
    }
  });

  it('insert after DROP TABLE fails with ER_NO_SUCH_TABLE', async function () {
    await runQuery(conn, `CREATE TABLE ${DB}.dropped (v INT) ENGINE=mvcc`);
    await runQuery(conn, `INSERT INTO ${DB}.dropped (v) VALUES (1)`);
    await runQuery(conn, `DROP TABLE ${DB}.dropped`);
    assert.equal(
      await errorCode(conn, `INSERT INTO ${DB}.dropped (v) VALUES (2)`),
      'ER_NO_SUCH_TABLE'
    );
  });
});
