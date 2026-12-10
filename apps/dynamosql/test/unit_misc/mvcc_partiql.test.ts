import { expect } from 'chai';
import { createDynamoDB } from '../../src/lib/dynamodb';
import { testNamespace } from '../test_namespace';

const ID_PREFIX = 'partiql_unit_';

describe('DynamoDB PartiQL and conditional writes', () => {
  const dynamo = createDynamoDB({
    namespace: testNamespace(),
    region: process.env.AWS_REGION,
  });

  async function cleanup(table: string, ids: string[]): Promise<void> {
    await dynamo.deleteItems({
      table,
      key_list: ['id'],
      list: ids.map((id) => [`${ID_PREFIX}${id}`]),
    });
  }

  it('queryQL with consistent and limit returns at most limit rows', async () => {
    const ids = ['a', 'b', 'c'];
    try {
      for (const id of ids) {
        await dynamo.updateItem({
          table: 'foo',
          key: { id: { S: `${ID_PREFIX}${id}` } },
          expression: 'SET #c = :c',
          names: { '#c': 'comment' },
          values: { ':c': { S: 'limit' } },
        });
      }
      const rows = await dynamo.queryQL({
        sql: `SELECT id FROM "foo" WHERE "comment" = 'limit'`,
        consistent: true,
        limit: 2,
      });
      expect(rows).to.have.lengthOf(2);
      const all = await dynamo.queryQL({
        sql: `SELECT id FROM "foo" WHERE "comment" = 'limit'`,
        consistent: true,
      });
      expect(all).to.have.lengthOf(3);
    } finally {
      await cleanup('foo', ids);
    }
  });

  it('updateItem with a failing condition throws ConditionalCheckFailedException', async () => {
    const id = `${ID_PREFIX}cond`;
    try {
      await dynamo.updateItem({
        table: 'foo',
        key: { id: { S: id } },
        expression: 'SET #c = :c',
        names: { '#c': 'comment' },
        values: { ':c': { S: 'first' } },
        condition: 'attribute_not_exists(id)',
      });
      let caught: unknown;
      try {
        await dynamo.updateItem({
          table: 'foo',
          key: { id: { S: id } },
          expression: 'SET #c = :c',
          names: { '#c': 'comment' },
          values: { ':c': { S: 'second' } },
          condition: 'attribute_not_exists(id)',
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).to.be.instanceOf(Error);
      expect((caught as Error).name).to.equal(
        'ConditionalCheckFailedException'
      );
    } finally {
      await cleanup('foo', ['cond']);
    }
  });

  it('transactionQL with a failing WHERE cancels with ConditionalCheckFailed at that index', async () => {
    const id = `${ID_PREFIX}tx`;
    try {
      await dynamo.updateItem({
        table: 'foo',
        key: { id: { S: id } },
        expression: 'SET #c = :c',
        names: { '#c': 'comment' },
        values: { ':c': { S: 'tx' } },
      });
      await dynamo.updateItem({
        table: 'bar',
        key: { id: { S: id } },
        expression: 'SET #o = :c',
        names: { '#o': 'other' },
        values: { ':c': { S: 'tx' } },
      });
      let caught: unknown;
      try {
        await dynamo.transactionQL([
          `UPDATE "bar" SET "other" = 'changed' WHERE id = '${id}'`,
          `UPDATE "foo" SET "comment" = 'changed' WHERE id = '${id}' AND "comment" = 'not-there'`,
        ]);
      } catch (err) {
        caught = err;
      }
      expect(caught).to.be.instanceOf(Error);
      const err = caught as Error & {
        name: string;
        CancellationReasons?: { Code?: string }[];
      };
      expect(err.name).to.equal('TransactionCanceledException');
      expect(err.CancellationReasons?.[1]?.Code).to.equal(
        'ConditionalCheckFailed'
      );
      expect(err.CancellationReasons?.[0]?.Code).to.not.equal(
        'ConditionalCheckFailed'
      );
    } finally {
      await cleanup('foo', ['tx']);
      await cleanup('bar', ['tx']);
    }
  });
});
