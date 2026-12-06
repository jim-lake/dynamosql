import { walkColumnRefs } from './ast_helper';
import { evaluateCell } from './run_value';

import type { Session } from '../../session';
import type {
  CellRow,
  CellValue,
  ColumnDef,
  EngineValue,
  Row,
} from '../engine';
import type { ColumnRefInfo } from './column_ref_helper';
import type {
  BaseFrom,
  ColumnRef,
  From,
  SetList,
} from 'node-sql-parser/build/mysql';

export interface DuplicateSetValue {
  column: string;
  value: CellValue;
}

export function lowerKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key.toLowerCase(), value])
  );
}

export function buildSetReferences(
  set: SetList[],
  from: BaseFrom
): Map<ColumnRef, ColumnRefInfo> {
  const columnRefMap = new Map<ColumnRef, ColumnRefInfo>();
  set.forEach((item) => {
    walkColumnRefs(item.value, (ref) => {
      columnRefMap.set(ref as ColumnRef, { from });
    });
  });
  return columnRefMap;
}

export async function evaluateDuplicateUpdate(params: {
  session: Session;
  signal: AbortSignal;
  set: SetList[];
  existing: Row;
  inserted: CellRow;
  columns: readonly ColumnDef[];
  isIgnore?: boolean;
}): Promise<DuplicateSetValue[]> {
  const { session, signal, set, existing, inserted, columns, isIgnore } =
    params;
  const from = { db: null, table: null, as: null } as unknown as BaseFrom;
  const columnRefMap = buildSetReferences(set, from);
  const row = {
    source: new Map<From, Row | null>([
      [from, lowerKeys<EngineValue>(existing)],
    ]),
    group: null,
    result: null,
  };
  const tableInfoMap = new Map([
    [
      from,
      {
        isCaseSensitive: false,
        is_open: columns.length === 0,
        columns: columns.map((column) => ({
          ...column,
          name_lc: column.name.toLowerCase(),
        })),
      },
    ],
  ]);
  const insertRow = lowerKeys(inserted);
  const state = {
    session,
    signal,
    columnRefMap,
    tableInfoMap,
    insertRow,
    isWrite: true,
    isIgnore,
  };
  const values: DuplicateSetValue[] = [];
  for (const item of set) {
    values.push({
      column: item.column,
      value: await evaluateCell(item.value, state, row),
    });
  }
  return values;
}
