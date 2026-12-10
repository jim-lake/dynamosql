import { expect } from 'chai';
import { DescribeTableCommandOutput } from '@aws-sdk/client-dynamodb';

import { DynamoDB } from '../../src/tools/dynamodb';

class CreatingTableDynamoDB extends DynamoDB {
  override async getTable(
    _raw_table: string
  ): Promise<DescribeTableCommandOutput> {
    return { Table: { TableStatus: 'CREATING' }, $metadata: {} };
  }
}

describe('DynamoDB.waitForTable signal', () => {
  it('rejects immediately with the abort reason when already aborted', async () => {
    const db = new CreatingTableDynamoDB({ region: 'us-east-1' });
    const reason = new Error('query cancelled');
    const controller = new AbortController();
    controller.abort(reason);
    let caught: unknown;
    try {
      await db.waitForTable('t', { signal: controller.signal });
    } catch (err) {
      caught = err;
    }
    expect(caught).to.equal(reason);
  });

  it('rejects promptly with the abort reason when aborted during a wait', async () => {
    const db = new CreatingTableDynamoDB({ region: 'us-east-1' });
    const reason = new Error('query cancelled');
    const controller = new AbortController();
    const started = Date.now();
    setTimeout(() => controller.abort(reason), 50);
    let caught: unknown;
    try {
      await db.waitForTable('t', { signal: controller.signal });
    } catch (err) {
      caught = err;
    }
    expect(caught).to.equal(reason);
    expect(Date.now() - started).to.be.lessThan(5_000);
  });
});
