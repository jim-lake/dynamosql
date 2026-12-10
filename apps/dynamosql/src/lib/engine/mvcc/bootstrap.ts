import { insertIfAbsent, isConditionFailed } from './client';
import { createDynamoTable } from './physical';

import type { DynamoDBClient } from '../../handler_types';
import type { MvccClient } from './client';

const bootstrapped = new WeakMap<DynamoDBClient, Set<string>>();

export async function bootstrap(mv: MvccClient): Promise<void> {
  let domains = bootstrapped.get(mv.dynamodb);
  if (domains === undefined) {
    domains = new Set<string>();
    bootstrapped.set(mv.dynamodb, domains);
  }
  if (domains.has(mv.domain)) {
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
  try {
    await insertIfAbsent(mv, mv.tables.state, ['tx_domain'], {
      tx_domain: { S: mv.domain },
      head_tx_id: { N: '0' },
      highest_committed_tx_id: { N: '0' },
      parent_tx_id: { N: '0' },
      schema_id: { N: '0' },
      none_uncommitted_below_tx_id: { N: '0' },
    });
  } catch (err) {
    if (!isConditionFailed(err)) {
      throw err;
    }
  }
  domains.add(mv.domain);
}
