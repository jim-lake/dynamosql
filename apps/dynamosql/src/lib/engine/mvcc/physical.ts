import type { KeyDefinition } from '../../../tools/dynamodb';
import type { MvccClient } from './client';

export async function createDynamoTable(
  mv: MvccClient,
  table: string,
  keys: KeyDefinition[],
  signal?: AbortSignal
): Promise<void> {
  try {
    await mv.dynamodb.createTable({ table, primary_key: keys });
  } catch (err) {
    if (!(err instanceof Error && err.message === 'resource_in_use')) {
      throw err;
    }
  }
  await mv.dynamodb.waitForTable(table, { max_ms: 120_000, signal });
}
