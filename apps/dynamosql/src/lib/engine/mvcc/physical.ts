import {
  CreateTableCommand,
  DeleteTableCommand,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';

import type { MvccClient } from './client';

export type KeyType = 'N' | 'S' | 'B';

export interface KeyAttribute {
  name: string;
  type: KeyType;
}

export async function createDynamoTable(
  mv: MvccClient,
  tableName: string,
  keys: KeyAttribute[]
): Promise<void> {
  try {
    await mv.client.send(
      new CreateTableCommand({
        TableName: tableName,
        AttributeDefinitions: keys.map((key) => ({
          AttributeName: key.name,
          AttributeType: key.type,
        })),
        KeySchema: keys.map((key, index) => ({
          AttributeName: key.name,
          KeyType: index === 0 ? 'HASH' : 'RANGE',
        })),
        BillingMode: 'PAY_PER_REQUEST',
      })
    );
  } catch (err) {
    if (!(err instanceof Error && err.name === 'ResourceInUseException')) {
      throw err;
    }
  }
  await waitUntilTableExists(
    { client: mv.client, maxWaitTime: 120 },
    { TableName: tableName }
  );
}

export async function deleteDynamoTable(
  mv: MvccClient,
  tableName: string
): Promise<void> {
  try {
    await mv.client.send(new DeleteTableCommand({ TableName: tableName }));
  } catch (err) {
    if (!(
      err instanceof Error &&
      ['ResourceNotFoundException', 'ResourceInUseException'].includes(err.name)
    )) {
      throw err;
    }
  }
}
