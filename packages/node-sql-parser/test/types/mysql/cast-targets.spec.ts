import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isCast } from './types.guard.ts';

const parser = new Parser();

function castTarget(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  const expr = ast.columns?.[0]?.expr;
  assert.ok(expr);
  assertType(isCast, expr);
  assert.strictEqual(expr.target.length, 1);
  return expr.target[0];
}

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql));
}

test('CAST to BINARY and BINARY(n)', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS BINARY) FROM t'), { dataType: 'BINARY' });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS BINARY(10)) FROM t'), {
    dataType: 'BINARY',
    length: 10,
    parentheses: true,
    suffix: [],
  });
});

test('CAST to CHAR with a charset clause keeps the length in dataType text', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR(10) CHARACTER SET utf8mb4) FROM t'), {
    dataType: 'CHAR(10)',
    suffix: [
      { type: 'origin', value: 'CHARACTER SET' },
      { type: 'default', value: 'utf8mb4' },
    ],
  });
});

test('CAST to CHAR with CHARSET, ASCII, UNICODE and BINARY suffixes', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR CHARSET utf8mb4) FROM t').suffix, [
    { type: 'origin', value: 'CHARSET' },
    { type: 'default', value: 'utf8mb4' },
  ]);
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR ASCII) FROM t').suffix, [
    { type: 'origin', value: 'ASCII' },
  ]);
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR UNICODE) FROM t').suffix, [
    { type: 'origin', value: 'UNICODE' },
  ]);
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR BINARY) FROM t').suffix, [
    { type: 'origin', value: 'BINARY' },
  ]);
});

test('CAST to NCHAR and NCHAR(n)', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS NCHAR) FROM t'), { dataType: 'NCHAR' });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS NCHAR(10)) FROM t'), {
    dataType: 'NCHAR',
    length: 10,
    parentheses: true,
    suffix: null,
  });
});

test('CAST to SIGNED INTEGER and UNSIGNED INTEGER normalizes to SIGNED and UNSIGNED', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS SIGNED INTEGER) FROM t'), { dataType: 'SIGNED' });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS UNSIGNED INTEGER) FROM t'), { dataType: 'UNSIGNED' });
});

test('CAST to DOUBLE PRECISION normalizes to DOUBLE', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS DOUBLE PRECISION) FROM t'), { dataType: 'DOUBLE', suffix: [] });
});

test('CAST to FLOAT with and without precision', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS FLOAT(10)) FROM t'), {
    dataType: 'FLOAT',
    length: 10,
    scale: null,
    parentheses: true,
    suffix: [],
  });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS FLOAT) FROM t'), { dataType: 'FLOAT', suffix: [] });
});

test('CAST to DECIMAL with precision and scale', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS DECIMAL(10,2)) FROM t'), {
    dataType: 'DECIMAL',
    length: 10,
    scale: 2,
    parentheses: true,
    suffix: [],
  });
});

test('CAST to TIME(n) and DATETIME(n) keep the fractional precision as length', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS TIME(3)) FROM t'), {
    dataType: 'TIME',
    length: 3,
    parentheses: true,
    suffix: null,
  });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS DATETIME(6)) FROM t'), {
    dataType: 'DATETIME',
    length: 6,
    parentheses: true,
    suffix: [],
  });
});

test('CAST to geometry types', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS POINT) FROM t'), { dataType: 'POINT' });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS GEOMETRYCOLLECTION) FROM t'), {
    dataType: 'GEOMETRYCOLLECTION',
  });
});

test('CAST to JSON, DATE and YEAR', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS JSON) FROM t'), { dataType: 'JSON' });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS DATE) FROM t'), { dataType: 'DATE' });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS YEAR) FROM t'), { dataType: 'YEAR' });
});

test('CONVERT with a charset keeps the origin form of the type', () => {
  const ast = parser.astify('SELECT CONVERT(c, CHAR(10) CHARACTER SET utf8mb4) FROM t');
  assertType(isSelect, ast);
  const arg = ast.columns?.[0]?.expr?.args?.value?.[1];
  assert.deepStrictEqual(arg, {
    type: 'origin',
    value: 'CHAR(10)',
    suffix: { prefix: 'CHARACTER SET', type: 'default', value: 'utf8mb4' },
  });
});

test('CONVERT(expr USING charset) still parses to the charset form', () => {
  const ast = parser.astify('SELECT CONVERT(c USING utf8mb4) FROM t');
  assertType(isSelect, ast);
  assert.ok(ast.columns?.[0]?.expr);
});

test('CAST rejects targets MySQL 8.4 does not accept', () => {
  assertRejected('SELECT CAST(c AS VARCHAR(10)) FROM t');
  assertRejected('SELECT CAST(c AS INT) FROM t');
  assertRejected('SELECT CAST(c AS INTEGER) FROM t');
  assertRejected('SELECT CAST(c AS BIGINT) FROM t');
  assertRejected('SELECT CAST(c AS TIMESTAMP) FROM t');
  assertRejected('SELECT CAST(c AS BOOL) FROM t');
  assertRejected('SELECT CAST(c AS DOUBLE(10,2)) FROM t');
  assertRejected('SELECT CAST(c AS DECIMAL(11) UNSIGNED) FROM t');
  assertRejected('SELECT CAST(c AS CHAR(5) COLLATE utf8mb4_bin) FROM t');
});

test('CONVERT rejects targets MySQL 8.4 does not accept', () => {
  assertRejected('SELECT CONVERT(c, VARCHAR(10)) FROM t');
  assertRejected('SELECT CONVERT(c, INT) FROM t');
  assertRejected('SELECT CONVERT(c, BIGINT) FROM t');
  assertRejected('SELECT CONVERT(c, DOUBLE(10,2)) FROM t');
  assertRejected('SELECT CONVERT(c, DECIMAL(11) UNSIGNED) FROM t');
});

test('CAST target ARRAY suffix sets array_suffix and keeps the base target', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR(12) ARRAY) FROM t'), {
    dataType: 'CHAR',
    length: 12,
    parentheses: true,
    suffix: null,
    array_suffix: true,
  });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS UNSIGNED ARRAY) FROM t'), {
    dataType: 'UNSIGNED',
    array_suffix: true,
  });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS DATE ARRAY) FROM t'), {
    dataType: 'DATE',
    array_suffix: true,
  });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS DECIMAL(10,2) ARRAY) FROM t'), {
    dataType: 'DECIMAL',
    length: 10,
    scale: 2,
    parentheses: true,
    suffix: [],
    array_suffix: true,
  });
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS BINARY(4) ARRAY) FROM t'), {
    dataType: 'BINARY',
    length: 4,
    parentheses: true,
    suffix: [],
    array_suffix: true,
  });
});

test('CAST ARRAY after a charset clause keeps the charset suffix', () => {
  assert.deepStrictEqual(castTarget('SELECT CAST(c AS CHAR(5) CHARSET utf8mb4 ARRAY) FROM t'), {
    dataType: 'CHAR(5)',
    suffix: [
      { type: 'origin', value: 'CHARSET' },
      { type: 'default', value: 'utf8mb4' },
    ],
    array_suffix: true,
  });
});

test('CAST target without ARRAY has no array_suffix key', () => {
  assert.strictEqual('array_suffix' in castTarget('SELECT CAST(c AS CHAR(12)) FROM t'), false);
  assert.strictEqual('array_suffix' in castTarget('SELECT CAST(c AS UNSIGNED) FROM t'), false);
});

test('ARRAY is rejected where MySQL rejects it', () => {
  assertRejected('SELECT CAST(c AS CHAR(12) ARRAY ARRAY) FROM t');
  assertRejected('SELECT CAST(c AS SIGNED ARRAY ARRAY) FROM t');
  assertRejected('SELECT CAST(c AS CHAR(5) ARRAY BINARY) FROM t');
  assertRejected('SELECT CAST(c AS CHAR(12) ARRAY CHARSET utf8mb4) FROM t');
  assertRejected('SELECT CAST(c AS ARRAY) FROM t');
  assertRejected('SELECT CONVERT(c, CHAR(12) ARRAY) FROM t');
  assertRejected('SELECT CAST(c) FROM t');
});
