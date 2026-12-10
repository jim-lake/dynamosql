import { escapeIdentifier, escapeValue } from '../../../tools/dynamodb_helper';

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
  const [state] = await mv.dynamodb.queryQL({
    sql: `SELECT * FROM ${escapeIdentifier(mv.tables.state)} WHERE tx_domain = ${escapeValue(mv.domain)}`,
    consistent: true,
    limit: 1,
  });
  const schemaId = numberOf(state?.schema_id);
  const [schema] = await mv.dynamodb.queryQL({
    sql: `SELECT * FROM ${escapeIdentifier(mv.tables.schema)} WHERE tx_domain = ${escapeValue(mv.domain)} AND schema_id = ${schemaId}`,
    consistent: true,
    limit: 1,
  });
  const bytes = schema?.payload_zstd?.B;
  if (bytes === undefined && schemaId !== 0) {
    throw new Error(
      `mvcc schema ${schemaId} is missing from ${mv.tables.schema}`
    );
  }
  return {
    head: numberOf(state?.head_tx_id),
    highest: numberOf(state?.highest_committed_tx_id),
    floor: numberOf(state?.none_uncommitted_below_tx_id),
    schemaId,
    catalog:
      bytes === undefined
        ? { tx_domain: mv.domain, databases: [], schema_id: 0 }
        : decodePayload<SchemaCatalog>(bytes),
  };
}
