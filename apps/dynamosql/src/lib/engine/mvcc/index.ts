import * as ddl from './ddl';
import * as insert from './insert';
import { bootstrap } from './storage';

import type {
  AddColumnParams,
  AffectedResult,
  CommitParams,
  CreateTableParams,
  DeleteIndexParams,
  DeleteParams,
  DropTableParams,
  IndexParams,
  InsertParams,
  MultiDeleteParams,
  MultiUpdateParams,
  RowListParams,
  TableInfoParams,
  TableListParams,
  UpdateParams,
} from '../index';

export async function commit(_params: CommitParams): Promise<void> {}

export async function rollback(_params: CommitParams): Promise<void> {}

export async function getTableList(
  _params: TableListParams
): Promise<string[]> {
  return [];
}

export async function createTable(params: CreateTableParams): Promise<void> {
  await bootstrap(params);
  await ddl.createTable(params);
}

export async function dropTable(params: DropTableParams): Promise<void> {
  await bootstrap(params);
  await ddl.dropTable(params);
}

export async function getTableInfo(params: TableInfoParams) {
  await bootstrap(params);
  return ddl.getTableInfo(params);
}

export async function createIndex(_params: IndexParams): Promise<never> {
  throw new Error('unsupported');
}

export async function deleteIndex(_params: DeleteIndexParams): Promise<never> {
  throw new Error('unsupported');
}

export async function addColumn(_params: AddColumnParams): Promise<never> {
  throw new Error('unsupported');
}

export async function getRowList(_params: RowListParams): Promise<never> {
  throw new Error('unsupported');
}

export async function singleDelete(_params: DeleteParams): Promise<never> {
  throw new Error('unsupported');
}

export async function multipleDelete(
  _params: MultiDeleteParams
): Promise<never> {
  throw new Error('unsupported');
}

export async function singleUpdate(_params: UpdateParams): Promise<never> {
  throw new Error('unsupported');
}

export async function multipleUpdate(
  _params: MultiUpdateParams
): Promise<never> {
  throw new Error('unsupported');
}

export async function insertRowList(
  params: InsertParams
): Promise<AffectedResult> {
  await bootstrap(params);
  return insert.insertRowList(params);
}
