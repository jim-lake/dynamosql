import { escapeIdentifier, escapeValue } from '../../../tools/dynamodb_helper';

import type { Session } from '../../../session';
import type { ItemRecord } from '../../../tools/dynamodb_helper';
import type { DynamoDBClient } from '../../handler_types';
import type { AttributeValue } from '@aws-sdk/client-dynamodb';

export interface MvccClient {
  dynamodb: DynamoDBClient;
  domain: string;
  tables: {
    state: string;
    transaction: string;
    schema: string;
    readerLease: string;
    spill: string;
    autoIncrement: string;
  };
}

const tables = {
  state: '__mvcc_state',
  transaction: '__mvcc_transaction',
  schema: '__mvcc_schema',
  readerLease: '__mvcc_reader_lease',
  spill: '__mvcc_tx_transaction_spill_D',
  autoIncrement: '__mvcc_auto_increment_D',
};

export function createMvccClient(
  dynamodb: DynamoDBClient,
  session: Session
): MvccClient {
  return { dynamodb, domain: session.transactionDomain, tables };
}

export function numberOf(value: AttributeValue | undefined): number {
  return Number(value?.N ?? 0);
}

export function cancellationCodes(err: unknown): string[] {
  if (!(
    err instanceof Error &&
    err.name === 'TransactionCanceledException' &&
    'CancellationReasons' in err &&
    Array.isArray(err.CancellationReasons)
  )) {
    return [];
  }
  return err.CancellationReasons.map((reason: { Code?: string }) => {
    return reason.Code ?? '';
  });
}

export function isConditionFailed(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  if (err.name === 'TransactionCanceledException') {
    return cancellationCodes(err).includes('ConditionalCheckFailed');
  }
  return (
    err.name === 'ConditionalCheckFailedException' ||
    err.message === 'cond_fail'
  );
}

export async function insertIfAbsent(
  mv: MvccClient,
  table: string,
  keyNames: string[],
  item: ItemRecord
): Promise<void> {
  const names: Record<string, string> = {};
  const values: ItemRecord = {};
  const assignments: string[] = [];
  const key: ItemRecord = {};
  Object.entries(item).forEach(([name, value], i) => {
    if (keyNames.includes(name)) {
      key[name] = value;
    } else {
      names[`#${name}`] = name;
      values[`:v${i}`] = value;
      assignments.push(`#${name} = :v${i}`);
    }
  });
  const [keyName = ''] = keyNames;
  names[`#${keyName}`] = keyName;
  await mv.dynamodb.updateItem({
    table,
    key,
    expression: `SET ${assignments.join(', ')}`,
    names,
    values,
    condition: `attribute_not_exists(#${keyName})`,
  });
}

export async function allocateId(
  mv: MvccClient,
  table: string,
  sortKey: string,
  item: (id: number) => ItemRecord,
  ownerUuid?: string
): Promise<number> {
  for (;;) {
    const latest = await mv.dynamodb.queryQL({
      sql: `SELECT ${escapeIdentifier(sortKey)} FROM ${escapeIdentifier(table)} WHERE tx_domain = ${escapeValue(mv.domain)} ORDER BY ${escapeIdentifier(sortKey)} DESC`,
      consistent: true,
      limit: 1,
    });
    const id = numberOf(latest[0]?.[sortKey]) + 1;
    try {
      await insertIfAbsent(mv, table, ['tx_domain', sortKey], item(id));
      return id;
    } catch (err) {
      if (!isConditionFailed(err)) {
        if (ownerUuid === undefined) {
          throw err;
        }
        const existing = await mv.dynamodb.queryQL({
          sql: `SELECT * FROM ${escapeIdentifier(table)} WHERE tx_domain = ${escapeValue(mv.domain)} AND ${escapeIdentifier(sortKey)} = ${id}`,
          consistent: true,
          limit: 1,
        });
        if (existing[0]?.tx_uuid?.S === ownerUuid) {
          return id;
        }
        if (existing[0] === undefined) {
          throw err;
        }
      }
    }
  }
}
