import { assert, expect } from 'chai';
import { getWeightStringBytes } from '@dynamosql/mvcc-index-encode';

import {
  buildTable,
  findTable,
  removeTable,
  toTableInfo,
} from '../../src/lib/engine/mvcc/catalog';
import { COLLATIONS } from '../../src/constants/mysql';
import { SQLError } from '../../src/error';

import type { ColumnDefParam, CreateTableParams } from '../../src/lib/engine';
import type { KeyDefinition } from '../../src/tools/dynamodb';
import type { SchemaCatalog } from '@dynamodb/mvcc-types';

const DB = 'spec_catalog_db';
const ORDERED_BUDGET = 1012;
const EMPTY: SchemaCatalog = {
  tx_domain: '__dynamosql_default',
  databases: [],
  schema_id: 0,
};

function col(
  name: string,
  mysqlType: ColumnDefParam['mysqlType'],
  extra: Partial<ColumnDefParam> = {}
): ColumnDefParam {
  return {
    name,
    mysqlType,
    length: null,
    precision: null,
    scale: null,
    fsp: null,
    collation: null,
    ...extra,
  };
}

function params(extra: Partial<CreateTableParams> = {}): CreateTableParams {
  return {
    dynamodb: undefined as unknown as CreateTableParams['dynamodb'],
    table: 't',
    collation: COLLATIONS.UTF8MB4_0900_BIN,
    primary_key: [],
    column_list: [col('id', 'INT')],
    unique_list: [],
    index_list: [],
    primaryType: null,
    session: undefined as unknown as CreateTableParams['session'],
    database: DB,
    ...extra,
  };
}

function keysByName(keys: KeyDefinition[]): Record<string, string> {
  return Object.fromEntries(keys.map((key) => [key.name, key.type]));
}

function dataTable(plan: ReturnType<typeof buildTable>) {
  return plan.tables[0];
}

function built(extra: Partial<CreateTableParams> = {}) {
  return buildTable(params(extra), EMPTY);
}

describe('mvcc spec catalog: buildTable', function () {
  it('spec P__mvcc_schema: a new table gets a fresh table_uuid, which the data generation and the index tables share', function () {
    const plan = built({
      unique_list: [
        {
          name: 'u_id',
          type: 'btree',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
    });
    assert.match(plan.def.table_uuid, /^[0-9a-f-]{36}$/);
    for (const table of plan.tables) {
      assert.equal(table.table_uuid, plan.def.table_uuid);
    }
  });

  it('spec P__mvcc_schema: each physical generation name is stored in dynamodb_table and contains the table name', function () {
    const plan = built({
      unique_list: [
        {
          name: 'u_id',
          type: 'btree',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
    });
    assert.equal(plan.def.dynamodb_table, plan.tables[0]?.dynamodb_table);
    assert.isTrue(plan.def.dynamodb_table.startsWith('t_'));
    assert.notEqual(plan.def.dynamodb_table, 't');
    for (const table of plan.tables) {
      assert.isTrue(table.dynamodb_table.startsWith('t_'));
    }
  });

  it('spec P__mvcc_schema: two builds of the same table name get different generation names and table_uuids', function () {
    const first = built();
    const second = built();
    assert.notEqual(first.def.table_uuid, second.def.table_uuid);
    assert.notEqual(first.def.dynamodb_table, second.def.dynamodb_table);
  });

  it('spec P__mvcc_schema: column_name keeps the display name and dynamodb_name is its lowercase', function () {
    const plan = built({
      column_list: [
        col('UserName', 'VARCHAR', {
          length: 10,
          collation: COLLATIONS.UTF8MB4_0900_BIN,
        }),
      ],
    });
    const column = plan.def.columns[0];
    assert.equal(column?.column_name, 'UserName');
    assert.equal(column?.dynamodb_name, 'username');
  });

  it('spec P__mvcc_schema: duplicate column names fold ASCII case and are rejected', function () {
    expect(() =>
      built({ column_list: [col('a', 'INT'), col('A', 'INT')] })
    ).to.throw(SQLError);
  });

  it('spec P__mvcc_schema: an existing table name in the same database is rejected with table_exists', function () {
    const plan = built();
    expect(() => buildTable(params({ table: 'T' }), plan.catalog)).to.throw(
      SQLError
    );
  });

  it('spec P__mvcc_schema: the catalog gains the database and table, and the schema_id and tx_domain are preserved', function () {
    const plan = built();
    assert.equal(plan.catalog.tx_domain, EMPTY.tx_domain);
    assert.equal(plan.catalog.schema_id, 0);
    assert.equal(plan.catalog.databases[0]?.name, DB);
    assert.deepEqual(plan.catalog.databases[0]?.tables, [plan.def]);
  });

  it('spec P__mvcc_schema: database and table names are matched case-insensitively', function () {
    const plan = built();
    assert.isDefined(findTable(plan.catalog, DB.toUpperCase(), 'T'));
  });

  it('spec P__mvcc_schema: nullable is forced to false for every primary key column', function () {
    const plan = built({
      primary_key: ['id'],
      column_list: [
        col('id', 'INT', { nullable: true }),
        col('v', 'INT', { nullable: true }),
      ],
    });
    assert.isFalse(
      plan.def.columns.find((c) => c.column_name === 'id')?.nullable
    );
    assert.isTrue(
      plan.def.columns.find((c) => c.column_name === 'v')?.nullable
    );
  });

  it('spec P__mvcc_schema: irrelevant type parameters are stored as null', function () {
    const plan = built({ column_list: [col('id', 'INT')] });
    const column = plan.def.columns[0];
    assert.isNull(column?.length);
    assert.isNull(column?.precision);
    assert.isNull(column?.scale);
    assert.isNull(column?.fsp);
    assert.isNull(column?.charset);
    assert.isNull(column?.collation);
  });

  it('spec P__mvcc_schema: character columns store the normalized charset and collation names', function () {
    const plan = built({
      column_list: [
        col('s', 'VARCHAR', { length: 10, collation: COLLATIONS.ASCII_BIN }),
      ],
    });
    const column = plan.def.columns[0];
    assert.equal(column?.charset, 'ascii');
    assert.equal(column?.collation, 'ascii_bin');
  });

  it('spec P__mvcc_schema: a column with a type alias stores the normalized MySQL type', function () {
    const plan = built({
      column_list: [col('n', 'INTEGER'), col('b', 'BOOLEAN')],
    });
    assert.equal(plan.def.columns[0]?.mysql_type, 'INT');
    assert.equal(plan.def.columns[1]?.mysql_type, 'TINYINT');
  });

  it('spec P__mvcc_schema: an unknown column type is rejected', function () {
    expect(() => built({ column_list: [col('x', 'GEOMETRY')] })).to.throw(
      SQLError
    );
  });

  it('spec MVCC_HASH_INDEX: a declared primary key on one NOT NULL integer column uses that column as the data partition key of type N', function () {
    const plan = built({ primary_key: ['id'] });
    const data = dataTable(plan);
    assert.deepEqual(keysByName(data?.keys ?? []), { id: 'N', TX_ID: 'N' });
    assert.equal(
      plan.def.indexes[0] && 'dynamodb_name' in plan.def.indexes[0]
        ? plan.def.indexes[0].dynamodb_name
        : null,
      'id'
    );
  });

  it('spec MVCC_HASH_INDEX: a composite primary key uses DB_ROW_KEY of type B as the data partition key', function () {
    const plan = built({
      primary_key: ['a', 'b'],
      column_list: [col('a', 'INT'), col('b', 'INT')],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      DB_ROW_KEY: 'B',
      TX_ID: 'N',
    });
  });

  it('spec MVCC_HASH_INDEX: a primary key on a non-bin character column uses DB_ROW_KEY, not a direct attribute', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 200,
          collation: COLLATIONS.UTF8MB4_0900_AI_CI,
        }),
      ],
    });
    const keys = dataTable(plan)?.keys ?? [];
    assert.isDefined(keys.find((k) => k.name === 'DB_ROW_KEY'));
    assert.isUndefined(keys.find((k) => k.name === 's'));
  });

  it('spec MVCC_HASH_INDEX: a primary key on a direct bin character column uses its own dynamodb_name of type S', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 10,
          collation: COLLATIONS.UTF8MB4_0900_BIN,
        }),
      ],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      s: 'S',
      TX_ID: 'N',
    });
  });

  it('spec P__mvcc_schema: a table without a declared primary key uses DB_ROW_ID of type N and records it as the PRIMARY columns', function () {
    const plan = built();
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      DB_ROW_ID: 'N',
      TX_ID: 'N',
    });
    const primary = plan.def.indexes.find(
      (index) => index.index_name === 'PRIMARY'
    );
    assert.deepEqual(primary?.columns, ['DB_ROW_ID']);
  });

  it('spec MVCC_STORAGE_SPEC: a BTREE secondary index table has INDEX_PARTITION of type S and INDEX_TX_ID of type B', function () {
    const plan = built({
      unique_list: [
        {
          name: 'u_id',
          type: 'btree',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
    });
    const index = plan.tables[1];
    assert.deepEqual(keysByName(index?.keys ?? []), {
      INDEX_PARTITION: 'S',
      INDEX_TX_ID: 'B',
    });
  });

  it('spec MVCC_HASH_INDEX: a HASH secondary index table has INDEX_KEY and TX_ID of type N', function () {
    const plan = built({
      index_list: [
        {
          name: 'h_id',
          type: 'hash',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
    });
    const index = plan.tables[1];
    assert.equal(index?.keys.find((k) => k.name === 'TX_ID')?.type, 'N');
    assert.isDefined(index?.keys.find((k) => k.name === 'INDEX_KEY'));
  });

  it('spec P__mvcc_schema: each secondary index table has its own dynamodb_table name, which the index definition records', function () {
    const plan = built({
      unique_list: [
        {
          name: 'u_id',
          type: 'btree',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
      index_list: [
        {
          name: 'h_id',
          type: 'hash',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
    });
    const secondaries = plan.def.indexes.filter(
      (index) => 'index_uuid' in index
    );
    assert.equal(secondaries.length, 2);
    const names = new Set<string>();
    for (const index of secondaries) {
      if ('dynamodb_table' in index) {
        names.add(index.dynamodb_table);
        assert.isTrue(index.dynamodb_table.startsWith('t_'));
      }
    }
    assert.equal(names.size, 2);
    assert.equal(
      new Set(plan.tables.map((table) => table.dynamodb_table)).size,
      3
    );
  });

  it('spec P__mvcc_schema: a secondary index on a JSON column is rejected as a key', function () {
    expect(() =>
      built({
        column_list: [col('j', 'JSON')],
        unique_list: [
          {
            name: 'u_j',
            type: 'btree',
            key_list: [{ name: 'j', mysqlType: 'JSON' }],
          },
        ],
      })
    ).to.throw(SQLError);
  });

  it('spec MVCC_HASH_INDEX: a HASH index on a JSON column is rejected', function () {
    expect(() =>
      built({
        column_list: [col('j', 'JSON')],
        index_list: [
          {
            name: 'h_j',
            type: 'hash',
            key_list: [{ name: 'j', mysqlType: 'JSON' }],
          },
        ],
      })
    ).to.throw(SQLError);
  });

  it('spec MVCC_HASH_INDEX: a primary key on a JSON column is rejected', function () {
    expect(() =>
      built({ primary_key: ['j'], column_list: [col('j', 'JSON')] })
    ).to.throw(SQLError);
  });

  it('spec MVCC_STORAGE_SPEC: an unsupported collation is rejected', function () {
    expect(() => built({ collation: COLLATIONS.LATIN1_SWEDISH_CI })).to.throw(
      SQLError
    );
  });
});

describe('mvcc spec catalog: findTable and removeTable', function () {
  it('spec P__mvcc_schema: findTable resolves database and table names case-insensitively and returns undefined when absent', function () {
    const plan = built();
    assert.strictEqual(
      findTable(plan.catalog, 'SPEC_CATALOG_DB', 'T'),
      plan.def
    );
    assert.isUndefined(findTable(plan.catalog, DB, 'missing'));
    assert.isUndefined(findTable(plan.catalog, 'missing_db', 't'));
  });

  it('spec P__mvcc_schema: removeTable drops the table and, when it is the last table, the database', function () {
    const plan = built();
    const next = removeTable(plan.catalog, DB, plan.def);
    assert.deepEqual(next.databases, []);
  });

  it('spec P__mvcc_schema: removeTable keeps the other tables and the database when one table is removed', function () {
    const first = built();
    const second = buildTable(params({ table: 'other' }), first.catalog);
    const next = removeTable(second.catalog, DB, first.def);
    assert.equal(next.databases[0]?.tables.length, 1);
    assert.equal(next.databases[0]?.tables[0]?.name, 'other');
  });

  it('spec P__mvcc_schema: removeTable leaves the schema_id and tx_domain unchanged', function () {
    const plan = built();
    const next = removeTable(plan.catalog, DB, plan.def);
    assert.equal(next.tx_domain, plan.catalog.tx_domain);
    assert.equal(next.schema_id, plan.catalog.schema_id);
  });
});

describe('mvcc spec catalog: toTableInfo', function () {
  function infoFor(extra: Partial<CreateTableParams> = {}) {
    return toTableInfo(built(extra).def);
  }

  it('spec P__mvcc_schema: the PRIMARY index columns become primary_key and a declared PK selects the hash primary type', function () {
    const info = infoFor({ primary_key: ['id'] });
    assert.deepEqual(info.primary_key, ['id']);
    assert.equal(info.primaryType, 'hash');
  });

  it('spec P__mvcc_schema: a table with DB_ROW_ID as PRIMARY reports no primary key columns', function () {
    const info = infoFor();
    assert.deepEqual(info.primary_key, []);
    assert.isNull(info.primaryType);
  });

  it('spec MVCC_STORAGE_SPEC: each secondary index is listed with its unique flag, columns and btree or hash type', function () {
    const info = infoFor({
      unique_list: [
        {
          name: 'u_id',
          type: 'btree',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
      index_list: [
        {
          name: 'h_id',
          type: 'hash',
          key_list: [{ name: 'id', mysqlType: 'INT' }],
        },
      ],
    });
    const byName = Object.fromEntries(
      info.indexList.map((index) => [index.name, index])
    );
    assert.deepEqual(byName.u_id, {
      name: 'u_id',
      unique: true,
      column_list: ['id'],
      type: 'btree',
    });
    assert.deepEqual(byName.h_id, {
      name: 'h_id',
      unique: false,
      column_list: ['id'],
      type: 'hash',
    });
  });

  it('spec P__mvcc_schema: the PRIMARY index is not listed among secondary indexes', function () {
    const info = infoFor({ primary_key: ['id'] });
    assert.isFalse(info.indexList.some((index) => index.name === 'PRIMARY'));
  });

  it('spec P__mvcc_schema: a column collation is reported as its engine collation name, and an integer column has none', function () {
    const info = infoFor({
      column_list: [
        col('s', 'VARCHAR', { length: 4, collation: COLLATIONS.ASCII_BIN }),
        col('n', 'INT'),
      ],
    });
    assert.equal(info.column_list[0]?.collation, COLLATIONS.ASCII_BIN);
    assert.isUndefined(info.column_list[1]?.collation);
  });

  it('spec P__mvcc_schema: the stored literal default is returned, with binary defaults decoded from base64', function () {
    const info = infoFor({
      column_list: [
        col('b', 'VARBINARY', { length: 4, default: Buffer.from([1, 2]) }),
      ],
    });
    assert.deepEqual(info.column_list[0]?.default, Buffer.from([1, 2]));
  });

  it('spec P__mvcc_schema: the table name and column count are carried through unchanged', function () {
    const info = infoFor({ column_list: [col('a', 'INT'), col('b', 'INT')] });
    assert.equal(info.table, 't');
    assert.equal(info.column_list.length, 2);
  });
});

function errorCode(build: () => unknown): string | undefined {
  try {
    build();
    return undefined;
  } catch (err) {
    return err instanceof SQLError ? err.code : 'not SQLError';
  }
}

function largestWidth(framedBytes: (width: number) => number): number {
  let width = 0;
  while (framedBytes(width + 1) <= ORDERED_BUDGET) {
    width++;
  }
  return width;
}

function btreeOn(
  columns: ColumnDefParam[],
  keys: string[],
  extra: Partial<CreateTableParams> = {}
): CreateTableParams {
  return params({
    column_list: columns,
    unique_list: [
      {
        name: 'k',
        type: 'btree',
        key_list: keys.map((name) => ({ name, mysqlType: 'VARCHAR' })),
      },
    ],
    ...extra,
  });
}

describe('mvcc spec catalog: ordered key length limit', function () {
  it('spec MVCC_ORDERED_INDEX: a BTREE index on a utf8mb4 ai_ci VARCHAR at the largest width within 1012 bytes is accepted', function () {
    const width = largestWidth((n) =>
      getWeightStringBytes('utf8mb4_0900_ai_ci', n)
    );
    expect(
      errorCode(() =>
        buildTable(
          btreeOn(
            [
              col('s', 'VARCHAR', {
                length: width,
                collation: COLLATIONS.UTF8MB4_0900_AI_CI,
              }),
            ],
            ['s']
          ),
          EMPTY
        )
      )
    ).to.be.undefined;
  });

  it('spec MVCC_ORDERED_INDEX: a BTREE index on a utf8mb4 ai_ci VARCHAR one character wider than the limit is rejected with ER_TOO_LONG_KEY', function () {
    const width = largestWidth((n) =>
      getWeightStringBytes('utf8mb4_0900_ai_ci', n)
    );
    expect(
      errorCode(() =>
        buildTable(
          btreeOn(
            [
              col('s', 'VARCHAR', {
                length: width + 1,
                collation: COLLATIONS.UTF8MB4_0900_AI_CI,
              }),
            ],
            ['s']
          ),
          EMPTY
        )
      )
    ).to.equal('ER_TOO_LONG_KEY');
  });

  it('spec MVCC_ORDERED_INDEX: a BTREE index on an ascii_bin VARCHAR at the largest width within 1012 bytes is accepted', function () {
    const width = largestWidth((n) => getWeightStringBytes('ascii_bin', n));
    expect(
      errorCode(() =>
        buildTable(
          btreeOn(
            [
              col('s', 'VARCHAR', {
                length: width,
                collation: COLLATIONS.ASCII_BIN,
              }),
            ],
            ['s']
          ),
          EMPTY
        )
      )
    ).to.be.undefined;
  });

  it('spec MVCC_ORDERED_INDEX: a BTREE index on an ascii_bin VARCHAR one character wider than the limit is rejected with ER_TOO_LONG_KEY', function () {
    const width = largestWidth((n) => getWeightStringBytes('ascii_bin', n));
    expect(
      errorCode(() =>
        buildTable(
          btreeOn(
            [
              col('s', 'VARCHAR', {
                length: width + 1,
                collation: COLLATIONS.ASCII_BIN,
              }),
            ],
            ['s']
          ),
          EMPTY
        )
      )
    ).to.equal('ER_TOO_LONG_KEY');
  });

  it('spec MVCC_ORDERED_INDEX: a composite BTREE index whose column maxima together exceed 1012 bytes is rejected, while each column alone is accepted', function () {
    const width = largestWidth((n) =>
      getWeightStringBytes('utf8mb4_0900_ai_ci', n)
    );
    const a = col('a', 'VARCHAR', {
      length: width,
      collation: COLLATIONS.UTF8MB4_0900_AI_CI,
    });
    const b = col('b', 'VARCHAR', {
      length: width,
      collation: COLLATIONS.UTF8MB4_0900_AI_CI,
    });
    expect(errorCode(() => buildTable(btreeOn([a], ['a']), EMPTY))).to.be
      .undefined;
    expect(errorCode(() => buildTable(btreeOn([b], ['b']), EMPTY))).to.be
      .undefined;
    expect(
      errorCode(() => buildTable(btreeOn([a, b], ['a', 'b']), EMPTY))
    ).to.equal('ER_TOO_LONG_KEY');
  });

  it('spec MVCC_ORDERED_INDEX: nullability and uniqueness do not change the BTREE accept or reject result', function () {
    const width = largestWidth((n) =>
      getWeightStringBytes('utf8mb4_0900_ai_ci', n)
    );
    for (const nullable of [true, false]) {
      for (const unique of [true, false]) {
        const key = [{ name: 's', mysqlType: 'VARCHAR' as const }];
        function indexed(length: number): CreateTableParams {
          return params({
            column_list: [
              col('s', 'VARCHAR', {
                length,
                collation: COLLATIONS.UTF8MB4_0900_AI_CI,
                nullable,
              }),
            ],
            unique_list: unique
              ? [{ name: 'k', type: 'btree', key_list: key }]
              : [],
            index_list: unique
              ? []
              : [{ name: 'k', type: 'btree', key_list: key }],
          });
        }
        expect(errorCode(() => buildTable(indexed(width), EMPTY))).to.be
          .undefined;
        expect(errorCode(() => buildTable(indexed(width + 1), EMPTY))).to.equal(
          'ER_TOO_LONG_KEY'
        );
      }
    }
  });

  it('spec MVCC_ORDERED_INDEX: a BTREE index on INT, BIGINT and DECIMAL(65,30) is accepted', function () {
    const plan = buildTable(
      btreeOn(
        [
          col('i', 'INT'),
          col('b', 'BIGINT'),
          col('d', 'DECIMAL', { precision: 65, scale: 30 }),
        ],
        ['i', 'b', 'd']
      ),
      EMPTY
    );
    assert.isDefined(
      plan.def.indexes.find((index) => index.index_name === 'k')
    );
  });

  it('spec MVCC_ORDERED_INDEX: a BTREE index on a TEXT or BLOB column is rejected', function () {
    for (const [type, length, collation] of [
      ['TINYTEXT', 1020, COLLATIONS.UTF8MB4_0900_AI_CI],
      ['TEXT', 262140, COLLATIONS.UTF8MB4_0900_AI_CI],
      ['TINYBLOB', 255, null],
      ['BLOB', 65535, null],
    ] as const) {
      expect(
        errorCode(() =>
          buildTable(
            btreeOn([col('t', type, { length, collation })], ['t']),
            EMPTY
          )
        )
      ).to.equal('ER_BLOB_KEY_WITHOUT_LENGTH');
    }
  });
});

describe('mvcc spec catalog: hash key representation boundaries', function () {
  it('spec MVCC_HASH_INDEX: a NOT NULL VARCHAR(10) utf8mb4_0900_bin primary key is a direct S key under its own name', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 10,
          collation: COLLATIONS.UTF8MB4_0900_BIN,
        }),
      ],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      s: 'S',
      TX_ID: 'N',
    });
  });

  it('spec MVCC_HASH_INDEX: a NOT NULL VARCHAR(4) utf8mb4_0900_ai_ci primary key is a canonical S key under DB_ROW_KEY', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 4,
          collation: COLLATIONS.UTF8MB4_0900_AI_CI,
        }),
      ],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      DB_ROW_KEY: 'S',
      TX_ID: 'N',
    });
  });

  it('spec MVCC_HASH_INDEX: a NOT NULL VARCHAR(5) utf8mb4_0900_ai_ci primary key is hashed as B under DB_ROW_KEY', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 5,
          collation: COLLATIONS.UTF8MB4_0900_AI_CI,
        }),
      ],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      DB_ROW_KEY: 'B',
      TX_ID: 'N',
    });
  });

  it('spec MVCC_HASH_INDEX: a NOT NULL VARCHAR(512) utf8mb4_0900_bin primary key, at 2048 bytes, is a direct S key', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 512,
          collation: COLLATIONS.UTF8MB4_0900_BIN,
        }),
      ],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      s: 'S',
      TX_ID: 'N',
    });
  });

  it('spec MVCC_HASH_INDEX: a NOT NULL VARCHAR(513) utf8mb4_0900_bin primary key, above 2048 bytes, is hashed as B', function () {
    const plan = built({
      primary_key: ['s'],
      column_list: [
        col('s', 'VARCHAR', {
          length: 513,
          collation: COLLATIONS.UTF8MB4_0900_BIN,
        }),
      ],
    });
    assert.deepEqual(keysByName(dataTable(plan)?.keys ?? []), {
      DB_ROW_KEY: 'B',
      TX_ID: 'N',
    });
  });
});
