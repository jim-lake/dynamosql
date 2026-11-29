import { SQLError } from '../../error';
import { getValue } from '../expression/evaluate';

import { walkColumnRefs } from './ast_helper';

import type { Session } from '../../session';
import type { EngineValue, EvaluationResultRow, Row } from '../engine';
import type { EvaluationResult } from '../expression/evaluate';
import type { ColumnRefInfo } from './column_ref_helper';
import type {
  BaseFrom,
  ColumnRef,
  From,
  SetList,
} from 'node-sql-parser/build/mysql';

export interface DuplicateSetValue {
  column: string;
  value: EvaluationResult;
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

export function evaluateDuplicateUpdate(params: {
  session: Session;
  set: SetList[];
  existing: Row;
  inserted: EvaluationResultRow;
  isIgnore?: boolean;
}): DuplicateSetValue[] {
  const { session, set, existing, inserted, isIgnore } = params;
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
    [from, { isCaseSensitive: false, is_open: true, columns: [] }],
  ]);
  const insertRow = lowerKeys(inserted);
  return set.map((item) => {
    const value = getValue(item.value, {
      session,
      row,
      columnRefMap,
      tableInfoMap,
      insertRow,
      isWrite: true,
      isIgnore,
    });
    if (value.err) {
      throw new SQLError(value.err);
    }
    return { column: item.column, value };
  });
}
