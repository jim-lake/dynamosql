import { zstdCompressSync, zstdDecompressSync } from 'node:zlib';

export function encodePayload(value: unknown): Buffer {
  return zstdCompressSync(Buffer.from(JSON.stringify(value)));
}

export function decodePayload<T>(bytes: Uint8Array): T {
  return JSON.parse(zstdDecompressSync(bytes).toString('utf8')) as T;
}
