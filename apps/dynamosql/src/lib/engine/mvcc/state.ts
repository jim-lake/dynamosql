import { GetItemCommand } from '@aws-sdk/client-dynamodb';

import { numberOf } from './client';
import { decodePayload } from './codec';

import type { MvccClient } from './client';
import type { SchemaCatalog } from '@dynamodb/mvcc-types';

export interface Snapshot {
  head: number;
  highest: number;
  floor: number;
  schemaId: number;
  catalog: SchemaCatalog;
}

export async function readSnapshot(mv: MvccClient): Promise<Snapshot> {
  const state = await mv.client.send(
    new GetItemCommand({
      TableName: mv.tables.state,
      Key: { tx_domain: { S: mv.domain } },
      ConsistentRead: true,
    })
  );
  const schemaId = numberOf(state.Item?.schema_id);
  const schema = await mv.client.send(
    new GetItemCommand({
      TableName: mv.tables.schema,
      Key: { tx_domain: { S: mv.domain }, schema_id: { N: String(schemaId) } },
      ConsistentRead: true,
    })
  );
  const bytes = schema.Item?.payload_zstd?.B;
  if (bytes === undefined && schemaId !== 0) {
    throw new Error(
      `mvcc schema ${schemaId} is missing from ${mv.tables.schema}`
    );
  }
  return {
    head: numberOf(state.Item?.head_tx_id),
    highest: numberOf(state.Item?.highest_committed_tx_id),
    floor: numberOf(state.Item?.none_uncommitted_below_tx_id),
    schemaId,
    catalog:
      bytes === undefined
        ? { tx_domain: mv.domain, databases: [], schema_id: 0 }
        : decodePayload<SchemaCatalog>(bytes),
  };
}
