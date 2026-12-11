import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect } from './types.guard.ts';

const parser = new Parser();

function parseFrom(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast.from;
}

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('FROM (a) sets parentheses to true', () => {
  const from = parseFrom('SELECT * FROM (a)');
  assert.strictEqual(from[0].parentheses, true);
});

test('JOIN (b) sets parentheses to true on the joined table', () => {
  const from = parseFrom('SELECT * FROM a JOIN (b) ON a.id = b.id');
  assert.strictEqual(from[0].parentheses, undefined);
  assert.strictEqual(from[1].parentheses, true);
});

test('plain table has no parentheses or index_hints fields', () => {
  const from = parseFrom('SELECT * FROM a');
  assert.strictEqual(from[0].parentheses, undefined);
  assert.strictEqual(from[0].index_hints, undefined);
});

test('USE INDEX without FOR gives for null', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX (i)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['i'] },
  ]);
});

test('FORCE INDEX FOR JOIN', () => {
  const from = parseFrom('SELECT * FROM t FORCE INDEX FOR JOIN (i)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'FORCE', type: 'INDEX', for: 'JOIN', indexes: ['i'] },
  ]);
});

test('IGNORE KEY keeps KEY as the type', () => {
  const from = parseFrom('SELECT * FROM t IGNORE KEY (i)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'IGNORE', type: 'KEY', for: null, indexes: ['i'] },
  ]);
});

test('USE INDEX FOR ORDER BY', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX FOR ORDER BY (i)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: 'ORDER BY', indexes: ['i'] },
  ]);
});

test('USE INDEX FOR GROUP BY keeps index names in source order', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX FOR GROUP BY (i, j)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: 'GROUP BY', indexes: ['i', 'j'] },
  ]);
});

test('USE INDEX () gives an empty indexes list', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX ()');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: [] },
  ]);
});

test('two hints on one table keep their order', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX (i) IGNORE INDEX (j)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['i'] },
    { action: 'IGNORE', type: 'INDEX', for: null, indexes: ['j'] },
  ]);
});

test('index hint on a table with an alias', () => {
  const from = parseFrom('SELECT * FROM t AS x USE INDEX (i)');
  assert.strictEqual(from[0].as, 'x');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['i'] },
  ]);
});

test('index hint on the joined table, not the leading table', () => {
  const from = parseFrom('SELECT * FROM a JOIN b FORCE KEY FOR JOIN (iy, PRIMARY) ON a.id = b.id');
  assert.strictEqual(from[0].index_hints, undefined);
  assert.deepStrictEqual(from[1].index_hints, [
    { action: 'FORCE', type: 'KEY', for: 'JOIN', indexes: ['iy', 'PRIMARY'] },
  ]);
});

test('index names keep unquoted spelling such as PRIMARY', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX (PRIMARY)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['PRIMARY'] },
  ]);
});

test('parenthesized table followed by USE INDEX is rejected, as MySQL rejects it', () => {
  assertRejected('SELECT * FROM (t) USE INDEX (i)');
});

test('backtick-quoted index name is unquoted in indexes', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX (`i`)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['i'] },
  ]);
});

test('doubled backtick inside a quoted index name becomes one backtick', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX (`my``idx`)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['my`idx'] },
  ]);
});

test('quoted reserved word and bare PRIMARY mix in one hint list', () => {
  const from = parseFrom('SELECT * FROM t USE INDEX (PRIMARY, `select`)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['PRIMARY', 'select'] },
  ]);
});

test('two hints on an aliased join operand keep action and type', () => {
  const from = parseFrom('SELECT * FROM t AS x USE INDEX (`i`) IGNORE KEY (`i2`)');
  assert.deepStrictEqual(from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: null, indexes: ['i'] },
    { action: 'IGNORE', type: 'KEY', for: null, indexes: ['i2'] },
  ]);
});

test('sqlify re-quotes names and round-trips through the parser', () => {
  const sql = 'SELECT * FROM t AS x USE INDEX FOR JOIN (`my``idx`, PRIMARY, `select`) IGNORE KEY (i)';
  const opt = { database: 'mysql' };
  const out = parser.sqlify(parser.astify(sql, opt), opt);
  assert.match(out, /USE INDEX FOR JOIN \(`my``idx`, `PRIMARY`, `select`\)/);
  const again = parser.astify(out, opt);
  assertType(isSelect, again);
  assert.deepStrictEqual(again.from[0].index_hints, [
    { action: 'USE', type: 'INDEX', for: 'JOIN', indexes: ['my`idx', 'PRIMARY', 'select'] },
    { action: 'IGNORE', type: 'KEY', for: null, indexes: ['i'] },
  ]);
});

test('IGNORE INDEX () and FORCE INDEX () are rejected', () => {
  assertRejected('SELECT * FROM t IGNORE INDEX ()');
  assertRejected('SELECT * FROM t FORCE INDEX ()');
  assertRejected('SELECT * FROM t FORCE INDEX FOR JOIN ()');
  assertRejected('SELECT * FROM t IGNORE INDEX FOR JOIN ()');
});

test('USE and FORCE in one table reference are rejected', () => {
  assertRejected('SELECT * FROM t USE INDEX (`i`) FORCE INDEX (`i`)');
});

test('unquoted reserved words and non-name tokens are rejected in hint lists', () => {
  assertRejected('SELECT * FROM t USE INDEX (select)');
  assertRejected('SELECT * FROM t USE INDEX (ORDER)');
  assertRejected('SELECT * FROM t USE INDEX (ALL)');
  assertRejected('SELECT * FROM t USE INDEX (key)');
  assertRejected('SELECT * FROM t USE INDEX (index)');
  assertRejected('SELECT * FROM t USE INDEX (table)');
  assertRejected('SELECT * FROM t USE INDEX ("i")');
  assertRejected("SELECT * FROM t USE INDEX ('i')");
  assertRejected('SELECT * FROM t USE INDEX (t.i)');
  assertRejected('SELECT * FROM t USE INDEX (i,)');
});

test('malformed quoting and a missing FOR clause are rejected', () => {
  assertRejected('SELECT * FROM t USE INDEX (`i``)');
  assertRejected('SELECT * FROM t USE INDEX (`i) ');
  assertRejected('SELECT * FROM t USE INDEX FOR (i)');
  assertRejected('SELECT * FROM t USE INDEX FOR JOIN');
});
