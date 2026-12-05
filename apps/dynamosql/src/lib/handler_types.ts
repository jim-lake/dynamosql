import type { Session } from '../session';
import type { createDynamoDB } from './dynamodb';
import type { Row } from './engine';
import type { From } from 'node-sql-parser/build/mysql';

export type { SelectResult } from './select_handler';
export type { ShowResult } from './show_handler';

export type DynamoDBClient = ReturnType<typeof createDynamoDB>;

type SourceMap = Map<From, Row | null>;

export interface SourceRow {
  source: SourceMap;
  group: null | SourceRow[];
  result: null | unknown[];
  aggValues?: unknown[];
  windowValues?: unknown[];
}
export interface SourceRowResult {
  source: SourceMap;
  group: null | SourceRow[];
  result: unknown[];
}
export interface SourceRowGroup {
  source: SourceMap;
  group: SourceRow[];
  result: null | unknown[];
}
export interface SourceRowResultGroup {
  source: SourceMap;
  group: SourceRow[];
  result: unknown[];
}

export interface HandlerParams<T> {
  ast: T;
  dynamodb: DynamoDBClient;
  session: Session;
  signal: AbortSignal;
}
export interface AffectedResult {
  affectedRows: number;
}
export interface ChangedResult extends AffectedResult {
  changedRows: number;
}
