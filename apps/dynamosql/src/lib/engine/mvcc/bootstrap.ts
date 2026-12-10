import { PutItemCommand } from '@aws-sdk/client-dynamodb';

import { isConditionFailed } from './client';
import { createDynamoTable } from './physical';

import type { MvccClient } from './client';
import type { AttributeValue } from '@aws-sdk/client-dynamodb';

const bootstrapped = new Set<string>();

export async function bootstrap(mv: MvccClient): Promise<void> {
  const key = `${mv.namespace}|${mv.domain}`;
  if (bootstrapped.has(key)) {
    return;
  }
  await Promise.all([
    createDynamoTable(mv, mv.tables.state, [{ name: 'tx_domain', type: 'S' }]),
    createDynamoTable(mv, mv.tables.transaction, [
      { name: 'tx_domain', type: 'S' },
      { name: 'tx_id', type: 'N' },
    ]),
    createDynamoTable(mv, mv.tables.schema, [
      { name: 'tx_domain', type: 'S' },
      { name: 'schema_id', type: 'N' },
    ]),
    createDynamoTable(mv, mv.tables.readerLease, [
      { name: 'tx_domain', type: 'S' },
      { name: 'lease_key', type: 'S' },
    ]),
    createDynamoTable(mv, mv.tables.spill, [
      { name: 'tx_id', type: 'N' },
      { name: 'spill_id', type: 'N' },
    ]),
    createDynamoTable(mv, mv.tables.autoIncrement, [
      { name: 'table_uuid', type: 'S' },
    ]),
  ]);
  await putIfAbsent(mv, mv.tables.state, {
    tx_domain: { S: mv.domain },
    head_tx_id: { N: '0' },
    highest_committed_tx_id: { N: '0' },
    parent_tx_id: { N: '0' },
    schema_id: { N: '0' },
    none_uncommitted_below_tx_id: { N: '0' },
  });
  bootstrapped.add(key);
}

async function putIfAbsent(
  mv: MvccClient,
  table: string,
  item: Record<string, AttributeValue>
): Promise<void> {
  try {
    await mv.client.send(
      new PutItemCommand({
        TableName: table,
        Item: item,
        ConditionExpression: 'attribute_not_exists(tx_domain)',
      })
    );
  } catch (err) {
    if (!isConditionFailed(err)) {
      throw err;
    }
  }
}
