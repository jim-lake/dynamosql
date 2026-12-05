type JsonNode = unknown;
type JsonObject = Record<string, JsonNode>;
function _jsonRank(node: JsonNode): number {
  if (node === null) {
    return 0;
  } else if (typeof node === 'number') {
    return 1;
  } else if (typeof node === 'string') {
    return 2;
  } else if (Array.isArray(node)) {
    return 4;
  } else if (typeof node === 'boolean') {
    return 5;
  }
  return 3;
}
export function jsonCompare(a: JsonNode, b: JsonNode): number {
  const rank_a = _jsonRank(a);
  const rank_b = _jsonRank(b);
  if (rank_a !== rank_b) {
    return rank_a - rank_b;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  } else if (typeof a === 'string' && typeof b === 'string') {
    return _utf8Compare(a, b);
  } else if (typeof a === 'boolean' && typeof b === 'boolean') {
    return Number(a) - Number(b);
  } else if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const cmp = jsonCompare(a[i], b[i]);
      if (cmp !== 0) {
        return cmp;
      }
    }
    return a.length - b.length;
  } else if (rank_a === 3) {
    const obj_a = a as JsonObject;
    const obj_b = b as JsonObject;
    const keys_a = Object.keys(obj_a).sort(_utf8Compare);
    const keys_b = Object.keys(obj_b).sort(_utf8Compare);
    for (let i = 0; i < Math.min(keys_a.length, keys_b.length); i++) {
      const key_a = keys_a[i] ?? '';
      const key_b = keys_b[i] ?? '';
      const key_cmp = _utf8Compare(key_a, key_b);
      if (key_cmp !== 0) {
        return key_cmp;
      }
      const val_cmp = jsonCompare(obj_a[key_a], obj_b[key_b]);
      if (val_cmp !== 0) {
        return val_cmp;
      }
    }
    return keys_a.length - keys_b.length;
  }
  return 0;
}
function _utf8Compare(a: string, b: string): number {
  return a === b ? 0 : Buffer.compare(Buffer.from(a), Buffer.from(b));
}
