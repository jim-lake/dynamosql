import type { AttributeValue, NativeType } from '@/tools/dynamodb';
import { nativeToValue, valueToNative } from '@/tools/dynamodb_helper';

import type { CellValue } from '../../index';

const NULL_CELL: CellValue = { type: 'null', value: null };

export function orNull(cell: CellValue | undefined): CellValue {
  return cell ?? NULL_CELL;
}

export function toCell(attr: AttributeValue | undefined): CellValue {
  if (attr === undefined || attr.NULL) {
    return NULL_CELL;
  } else if (attr.N !== undefined) {
    return { type: 'number', value: Number(attr.N) };
  } else if (attr.BOOL !== undefined) {
    return { type: 'bool', value: attr.BOOL ? 1 : 0 };
  } else if (attr.B !== undefined) {
    return { type: 'buffer', value: Buffer.from(attr.B) };
  } else if (attr.S !== undefined) {
    return { type: 'string', value: attr.S };
  }
  return { type: 'string', value: valueToNative(attr) };
}

export function toAttribute(cell: CellValue): AttributeValue {
  const { type, value } = cell;
  if (value === null || value === undefined) {
    return { NULL: true };
  } else if (Buffer.isBuffer(value)) {
    return { B: value };
  } else if (type === 'bool') {
    return { BOOL: Boolean(value) };
  } else if (type === 'number' || typeof value === 'number') {
    return { N: String(value) };
  } else if (typeof value === 'object') {
    return nativeToValue(value as NativeType);
  }
  return { S: String(value) };
}

export function isSameCell(
  left: CellValue | undefined,
  right: CellValue
): boolean {
  return (
    JSON.stringify(normalizeCell(left ?? NULL_CELL)) ===
    JSON.stringify(normalizeCell(right))
  );
}

function normalizeCell(cell: CellValue): unknown {
  return cell.type === 'number' ? Number(cell.value) : (cell.value ?? null);
}

export function findKey(record: object, name: string): string {
  return (
    Object.keys(record).find(
      (key) => key.toLowerCase() === name.toLowerCase()
    ) ?? name
  );
}
