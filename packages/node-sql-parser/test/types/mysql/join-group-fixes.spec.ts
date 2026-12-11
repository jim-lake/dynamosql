import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isLeftmostJoinGroup, isJoinGroup } from './types.guard.ts';

const parser = new Parser();

function parseFrom(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast.from;
}

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

function roundTrip(sql: string) {
  const first = parser.parse(sql);
  const out = parser.sqlify(first.ast);
  const second = parser.parse(out);
  assert.deepStrictEqual(second.tableList, first.tableList, `tableList changed after sqlify: ${out}`);
  return out;
}

// Fixed form A: a parenthesized group after a comma.
test('A: group after a comma keeps its joins and tableList entries', () => {
  const from = parseFrom('SELECT * FROM a, (b JOIN c ON b.k = c.k), d');
  assert.ok(Array.isArray(from));
  assert.strictEqual(from.length, 3);
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].expr.length, 2);
  assert.strictEqual(from[1].parentheses.length, 1);
  assert.deepStrictEqual(from[1].joins, []);
  assert.strictEqual(from[1].join, undefined);
  assert.strictEqual(from[1].on, undefined);
});

test('A: tableList includes the group tables in order', () => {
  const { tableList } = parser.parse('SELECT * FROM a, (b JOIN c ON b.k = c.k), d');
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::a',
    'select::null::b',
    'select::null::c',
    'select::null::d',
  ]);
});

test('A: group after a comma round-trips through sqlify', () => {
  const out = roundTrip('SELECT * FROM a, (b JOIN c ON b.k = c.k), d');
  assert.match(out, /, \(`b` INNER JOIN `c` ON/);
});

// Fixed form B: a doubly nested leftmost group, and three levels of nesting.
test('B: doubly nested leftmost group has the outer group with a nested first item', () => {
  const from = parseFrom('SELECT * FROM ((a JOIN b ON a.id = b.id) JOIN c ON c.id = b.id) JOIN d ON d.id = c.id');
  assertType(isLeftmostJoinGroup, from);
  assert.strictEqual(from.parentheses.length, 1);
  // Outer group holds the inner group (a JOIN b) and c. The inner group is the first item.
  assert.strictEqual(from.expr.length, 2);
  assertType(isJoinGroup, from.expr[0]);
  assert.strictEqual(from.expr[0].expr.length, 2);
  assert.strictEqual(from.expr[0].parentheses.length, 1);
  assert.deepStrictEqual(from.expr[0].joins, []);
  assert.strictEqual(from.expr[1].table, 'c');
  assert.strictEqual(from.expr[1].join, 'INNER JOIN');
  assert.strictEqual(from.parentheses.length, 1);
  assert.strictEqual(from.joins.length, 1);
  assert.strictEqual(from.joins[0].table, 'd');
  assert.strictEqual(from.joins[0].join, 'INNER JOIN');
});

test('B: doubly nested leftmost group tableList has all four tables', () => {
  const { tableList } = parser.parse('SELECT * FROM ((a JOIN b ON a.id = b.id) JOIN c ON c.id = b.id) JOIN d ON d.id = c.id');
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::a',
    'select::null::b',
    'select::null::c',
    'select::null::d',
  ]);
});

test('B: doubly nested leftmost group round-trips through sqlify', () => {
  const out = roundTrip('SELECT * FROM ((a JOIN b ON a.id = b.id) JOIN c ON c.id = b.id) JOIN d ON d.id = c.id');
  assert.match(out, /^SELECT \* FROM \(\(`a` INNER JOIN `b`/);
});

test('B: three levels of nesting are accepted and counted', () => {
  const from = parseFrom('SELECT * FROM a, (((b JOIN c ON b.k = c.k)))');
  assert.ok(Array.isArray(from));
  assert.strictEqual(from.length, 2);
  // Outermost group after the comma wraps one nested group with three parentheses.
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].parentheses.length, 1);
  assert.strictEqual(from[1].expr.length, 1);
  assertType(isJoinGroup, from[1].expr[0]);
  assert.strictEqual(from[1].expr[0].expr.length, 1);
  assertType(isJoinGroup, from[1].expr[0].expr[0]);
  assert.strictEqual(from[1].expr[0].expr[0].expr.length, 2);
  assert.strictEqual(from[1].expr[0].expr[0].expr[1].join, 'INNER JOIN');
});

test('B: three-level nesting tableList and round trip', () => {
  const sql = 'SELECT * FROM a, (((b JOIN c ON b.k = c.k)))';
  const { tableList } = parser.parse(sql);
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::a',
    'select::null::b',
    'select::null::c',
  ]);
  roundTrip(sql);
});

// Fixed form C: tableList for a right-side group, a comma group, and a nested group.
test('C: right-side group tableList includes the group tables', () => {
  const { tableList } = parser.parse('SELECT * FROM c JOIN (a JOIN b ON a.id = b.id) ON c.id = a.id');
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::a',
    'select::null::b',
    'select::null::c',
  ]);
});

test('C: right-side group keeps the group on the joins array', () => {
  const from = parseFrom('SELECT * FROM c JOIN (a JOIN b ON a.id = b.id) ON c.id = a.id');
  assert.ok(Array.isArray(from));
  assert.strictEqual(from.length, 2);
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].join, 'INNER JOIN');
  assert.strictEqual(from[1].expr.length, 2);
  assert.strictEqual(from[1].on.type, 'binary_expr');
});

test('C: group containing a comma list tableList', () => {
  const { tableList } = parser.parse('SELECT * FROM (a, b) JOIN c ON c.id = a.id');
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::a',
    'select::null::b',
    'select::null::c',
  ]);
});

test('C: nested group tableList (group inside a right-side group)', () => {
  const sql = 'SELECT * FROM a, ((b JOIN c ON b.k = c.k) JOIN d ON d.k = c.k)';
  const { tableList } = parser.parse(sql);
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::a',
    'select::null::b',
    'select::null::c',
    'select::null::d',
  ]);
  roundTrip(sql);
});

test('C: right-side group round-trips through sqlify', () => {
  roundTrip('SELECT * FROM c JOIN (a JOIN b ON a.id = b.id) ON c.id = a.id');
});

// Rejected forms. Each one is rejected by MySQL 8.4.
test('rejects an alias after a parenthesized group', () => {
  assertRejected('SELECT * FROM (a JOIN b ON a.id = b.id) x');
  assertRejected('SELECT * FROM (a JOIN b ON a.id = b.id) AS x');
  assertRejected('SELECT * FROM a JOIN (b JOIN c ON b.k = c.k) x ON a.id = b.id');
  assertRejected('SELECT * FROM a, (b JOIN c ON b.k = c.k) x');
});

test('rejects unbalanced parentheses', () => {
  assertRejected('SELECT * FROM ((a JOIN b ON a.id = b.id) JOIN c ON c.id = b.id');
  assertRejected('SELECT * FROM (a JOIN b ON a.id = b.id)) JOIN c ON c.id = b.id');
});

test('rejects an empty group', () => {
  assertRejected('SELECT * FROM ()');
  assertRejected('SELECT * FROM a, ()');
  assertRejected('SELECT * FROM a JOIN () ON a.id = a.id');
});

// Form 4: DELETE and UPDATE tableList with group shapes.
test('DELETE tableList: comma group after target', () => {
  const { tableList } = parser.parse('DELETE a FROM a, (b JOIN c ON b.k = c.k) WHERE a.id = b.id');
  assert.deepStrictEqual(tableList.sort(), [
    'delete::null::a',
    'delete::null::b',
    'select::null::c',
  ]);
});

test('DELETE tableList: leftmost group', () => {
  const sql = 'DELETE a FROM (a JOIN b ON a.id = b.id) JOIN c ON c.id = b.id WHERE a.id = c.id';
  const { tableList } = parser.parse(sql);
  assert.deepStrictEqual(tableList.sort(), [
    'delete::null::a',
    'select::null::b',
    'select::null::c',
  ]);
});

test('DELETE tableList: right-side group', () => {
  const { tableList } = parser.parse('DELETE a FROM a JOIN (b JOIN c ON b.k = c.k) ON a.id = b.id');
  assert.deepStrictEqual(tableList.sort(), [
    'delete::null::a',
    'select::null::b',
    'select::null::c',
  ]);
});

test('UPDATE tableList: comma group', () => {
  const { tableList } = parser.parse('UPDATE a, (b JOIN c ON b.k = c.k) SET a.x = 1 WHERE a.id = b.id');
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::c',
    'update::null::a',
    'update::null::b',
  ].sort());
});

test('UPDATE tableList: leftmost group no longer crashes', () => {
  const sql = 'UPDATE (a JOIN b ON a.id = b.id) JOIN c ON c.id = b.id SET a.x = 1';
  const { tableList } = parser.parse(sql);
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::b',
    'select::null::c',
    'update::null::a',
  ]);
});

test('UPDATE tableList: right-side group', () => {
  const { tableList } = parser.parse('UPDATE a JOIN (b JOIN c ON b.k = c.k) ON a.id = b.id SET a.x = 1');
  assert.deepStrictEqual(tableList.sort(), [
    'select::null::b',
    'select::null::c',
    'update::null::a',
  ]);
});
