import type { CollationName } from './collations';

export function getWeightStringBytes(
  collation: CollationName,
  length: number
): number {
  switch (collation) {
    case 'ascii_bin':
    case 'ascii_general_ci':
      return length + 1;
    case 'utf8mb4_0900_bin':
      return 3 * length + 1;
    case 'utf8mb4_0900_ai_ci':
      return Math.ceil((44 * length + 8) / 8);
    case 'utf8mb4_0900_as_ci':
      return Math.ceil((59 * length + 10) / 8);
    case 'utf8mb4_0900_as_cs':
      return Math.ceil((76 * length + 11) / 8);
    default:
      throw new Error('unsupported');
  }
}

export function getCanonicalBytes(
  collation: CollationName,
  length: number
): number {
  switch (collation) {
    case 'ascii_bin':
    case 'ascii_general_ci':
      return length;
    case 'utf8mb4_0900_bin':
    case 'utf8mb4_0900_ai_ci':
    case 'utf8mb4_0900_as_ci':
    case 'utf8mb4_0900_as_cs':
      return 4 * length;
    default:
      throw new Error('unsupported');
  }
}
