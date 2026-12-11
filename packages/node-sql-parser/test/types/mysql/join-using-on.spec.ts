import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isJoin, isFunction } from './types.guard.ts';

const parser = new Parser();

function parseJoin(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  const joined = ast.from[1];
  assertType(isJoin, joined);
  return joined;
}

test('JOIN USING with a bare column name', () => {
  const joined = parseJoin('SELECT * FROM a JOIN b USING (id)');
  assert.deepStrictEqual(joined.using, [{ type: 'default', value: 'id' }]);
});

test('JOIN USING with a backtick-quoted column name', () => {
  const joined = parseJoin('SELECT * FROM a JOIN b USING (`id`)');
  assert.deepStrictEqual(joined.using, [{ type: 'backticks_quote_string', value: 'id' }]);
});

test('JOIN USING with mixed bare and backtick-quoted columns keeps order', () => {
  const joined = parseJoin('SELECT * FROM a JOIN b USING (id, `x`)');
  assert.deepStrictEqual(joined.using, [
    { type: 'default', value: 'id' },
    { type: 'backticks_quote_string', value: 'x' },
  ]);
});

test('LEFT JOIN USING keeps the join keyword and column list', () => {
  const joined = parseJoin('SELECT * FROM a LEFT JOIN b USING (id)');
  assert.strictEqual(joined.join, 'LEFT JOIN');
  assert.deepStrictEqual(joined.using, [{ type: 'default', value: 'id' }]);
  assert.strictEqual(joined.on, undefined);
});

test('JOIN ON TRUE gives a bool literal', () => {
  const joined = parseJoin('SELECT * FROM a JOIN b ON TRUE');
  assert.deepStrictEqual(joined.on, { type: 'bool', value: true });
});

test('LEFT JOIN ON FALSE gives a bool literal with value false', () => {
  const joined = parseJoin('SELECT * FROM a LEFT JOIN b ON FALSE');
  assert.deepStrictEqual(joined.on, { type: 'bool', value: false });
});

test('JOIN ON EXISTS gives a function node named EXISTS', () => {
  const joined = parseJoin('SELECT * FROM a JOIN b ON EXISTS (SELECT 1 FROM c)');
  assertType(isFunction, joined.on);
  assert.strictEqual(joined.on.type, 'function');
  assert.deepStrictEqual(joined.on.name, { name: [{ type: 'default', value: 'EXISTS' }] });
});

test('JOIN ON with a comparison still gives a binary expression', () => {
  const joined = parseJoin('SELECT * FROM a JOIN b ON a.id = b.id');
  assert.strictEqual(joined.on.type, 'binary_expr');
  assert.strictEqual(joined.on.operator, '=');
});
