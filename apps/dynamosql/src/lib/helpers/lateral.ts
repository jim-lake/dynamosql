import { getSourceName } from './ast_helper';

import type { QueryColumnInfo, TableInfoMap } from '../engine';
import type { BoundValueNode } from '../expression/value/leaf_values';
import type { MysqlValue } from '../types/value_type';
import type { ColumnRef, From, Select } from 'node-sql-parser/build/mysql';

export interface OuterRef {
  node: ColumnRef;
  from: From;
  spec: QueryColumnInfo;
}

export interface LateralSource {
  ast: Select;
  refs: OuterRef[];
  columns: string[];
}

export function findOuterRefs(
  ast: Select,
  outerFrom: From[],
  tableInfoMap: TableInfoMap
): OuterRef[] {
  const innerNames = new Set(
    (Array.isArray(ast.from) ? ast.from : []).map(getSourceName)
  );
  const found: OuterRef[] = [];
  function visit(node: unknown): void {
    if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (typeof node === 'object' && node !== null) {
      if ('type' in node && node.type === 'column_ref') {
        const ref = _resolve(node as ColumnRef, outerFrom, tableInfoMap);
        if (ref && !innerNames.has(getSourceName(ref.from))) {
          found.push(ref);
        }
      } else {
        Object.values(node).forEach(visit);
      }
    }
  }
  visit(ast);
  return found;
}

export function bindRefs(
  node: unknown,
  bindings: Map<ColumnRef, BoundValueNode>
): unknown {
  if (Array.isArray(node)) {
    return node.map((child) => bindRefs(child, bindings));
  }
  if (typeof node !== 'object' || node === null) {
    return node;
  }
  const bound = bindings.get(node as ColumnRef);
  if (bound) {
    return bound;
  }
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, bindRefs(value, bindings)])
  );
}

export function bindingsFor(
  refs: OuterRef[],
  valueOf: (ref: OuterRef) => MysqlValue
): Map<ColumnRef, BoundValueNode> {
  return new Map(
    refs.map((ref) => [
      ref.node,
      { type: 'bound_value', value: valueOf(ref), spec: ref.spec },
    ])
  );
}

function _resolve(
  node: ColumnRef,
  outerFrom: From[],
  tableInfoMap: TableInfoMap
): OuterRef | null {
  if (!node.table) {
    return null;
  }
  const from = outerFrom.find((item) => getSourceName(item) === node.table);
  const info = from ? tableInfoMap.get(from) : undefined;
  if (!from || !info) {
    return null;
  }
  const name = info.isCaseSensitive
    ? String(node.column)
    : String(node.column).toLowerCase();
  const spec = info.columns.find((c) =>
    info.isCaseSensitive ? c.name === name : c.name_lc === name
  );
  return spec ? { node, from, spec } : null;
}
