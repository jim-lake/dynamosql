import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';

import type { Session } from '../../../session';
import type { AttributeValue } from '@aws-sdk/client-dynamodb';

export interface MvccClient {
  client: DynamoDBClient;
  domain: string;
  namespace: string;
  tables: {
    state: string;
    transaction: string;
    schema: string;
    readerLease: string;
    spill: string;
    autoIncrement: string;
  };
}

export function createMvccClient(session: Session): MvccClient {
  const namespace = session.config.namespace ?? '';
  return {
    client: new DynamoDBClient({
      region: session.config.region,
      credentials: session.config.credentials,
    }),
    domain: session.transactionDomain,
    namespace,
    tables: {
      state: `${namespace}__mvcc_state`,
      transaction: `${namespace}__mvcc_transaction`,
      schema: `${namespace}__mvcc_schema`,
      readerLease: `${namespace}__mvcc_reader_lease`,
      spill: `${namespace}__mvcc_tx_transaction_spill_D`,
      autoIncrement: `${namespace}__mvcc_auto_increment_D`,
    },
  };
}

export function numberOf(value: AttributeValue | undefined): number {
  return Number(value?.N ?? 0);
}

export function isConditionFailed(err: unknown): boolean {
  if (err instanceof TransactionCanceledException) {
    return (err.CancellationReasons ?? []).some(
      (reason) => reason.Code === 'ConditionalCheckFailed'
    );
  }
  return err instanceof Error && err.name === 'ConditionalCheckFailedException';
}

export async function allocateId(
  mv: MvccClient,
  table: string,
  sortKey: string,
  item: (id: number) => Record<string, AttributeValue>,
  ownerUuid?: string
): Promise<number> {
  for (;;) {
    const query = await mv.client.send(
      new QueryCommand({
        TableName: table,
        KeyConditionExpression: '#domain = :domain',
        ExpressionAttributeNames: { '#domain': 'tx_domain' },
        ExpressionAttributeValues: { ':domain': { S: mv.domain } },
        ScanIndexForward: false,
        Limit: 1,
        ConsistentRead: true,
      })
    );
    const id = numberOf(query.Items?.[0]?.[sortKey]) + 1;
    try {
      await mv.client.send(
        new PutItemCommand({
          TableName: table,
          Item: item(id),
          ConditionExpression: 'attribute_not_exists(#sort)',
          ExpressionAttributeNames: { '#sort': sortKey },
        })
      );
      return id;
    } catch (err) {
      if (!isConditionFailed(err)) {
        if (ownerUuid === undefined) {
          throw err;
        }
        const existing = await mv.client.send(
          new GetItemCommand({
            TableName: table,
            Key: { tx_domain: { S: mv.domain }, [sortKey]: { N: String(id) } },
            ConsistentRead: true,
          })
        );
        if (existing.Item?.tx_uuid?.S === ownerUuid) {
          return id;
        }
        if (existing.Item === undefined) {
          throw err;
        }
      }
    }
  }
}
