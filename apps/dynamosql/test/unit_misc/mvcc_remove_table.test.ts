import { expect } from 'chai';

import { removeTable } from '../../src/lib/engine/mvcc/catalog';

import type { TableDef } from '@dynamodb/mvcc-types';

function table(name: string): TableDef {
  return {
    table_uuid: `uuid_${name}`,
    name,
    dynamodb_table: `${name}_gen`,
    charset: 'utf8mb4',
    collation: 'utf8mb4_0900_bin',
    columns: [],
    indexes: [],
  };
}

describe('mvcc removeTable', () => {
  it('drops the database entry when its last table is removed', () => {
    const only = table('a');
    const catalog = {
      tx_domain: 'd',
      schema_id: 1,
      databases: [
        {
          name: 'db',
          charset: 'utf8mb4',
          collation: 'utf8mb4_0900_bin',
          tables: [only],
        },
        {
          name: 'other',
          charset: 'utf8mb4',
          collation: 'utf8mb4_0900_bin',
          tables: [table('b')],
        },
      ],
    };
    const result = removeTable(catalog, 'db', only);
    expect(result.databases.map((d) => d.name)).to.deep.equal(['other']);
  });

  it('keeps the database entry with the remaining tables when one of several is removed', () => {
    const first = table('a');
    const second = table('b');
    const catalog = {
      tx_domain: 'd',
      schema_id: 1,
      databases: [
        {
          name: 'db',
          charset: 'utf8mb4',
          collation: 'utf8mb4_0900_bin',
          tables: [first, second],
        },
      ],
    };
    const result = removeTable(catalog, 'DB', first);
    expect(result.databases).to.have.length(1);
    expect(result.databases[0]?.tables).to.deep.equal([second]);
  });
});
