import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isTableExpr, isJoinGroup, isLeftmostJoinGroup, isJoin } from './types.guard.ts';

const parser = new Parser();

function parseFrom(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast.from;
}

function parseItem(sql: string, index: number) {
  const from = parseFrom(sql);
  assert.ok(Array.isArray(from), 'from should be an array');
  return from[index];
}

test('JOIN LATERAL derived table has prefix, join, and on on the TableExpr', () => {
  const item = parseItem('SELECT * FROM a JOIN LATERAL (SELECT 1 AS x) l ON TRUE', 1);
  assertType(isTableExpr, item);
  assert.strictEqual(item.prefix, 'LATERAL');
  assert.strictEqual(item.as, 'l');
  assert.strictEqual(item.join, 'INNER JOIN');
  assert.deepStrictEqual(item.on, { type: 'bool', value: true });
  assert.strictEqual(item.using, undefined);
});

test('LEFT JOIN LATERAL keeps LEFT JOIN as the join keyword', () => {
  const item = parseItem('SELECT * FROM a LEFT JOIN LATERAL (SELECT 1 AS x) l ON TRUE', 1);
  assertType(isTableExpr, item);
  assert.strictEqual(item.prefix, 'LATERAL');
  assert.strictEqual(item.join, 'LEFT JOIN');
});

test('LATERAL keyword in lowercase is kept as written in prefix', () => {
  const item = parseItem('SELECT * FROM a join lateral (SELECT 1 AS x) l on true', 1);
  assertType(isTableExpr, item);
  assert.strictEqual(item.prefix, 'lateral');
  assert.strictEqual(item.join, 'INNER JOIN');
});

test('comma LATERAL derived table has prefix but no join or on', () => {
  const item = parseItem('SELECT * FROM a, LATERAL (SELECT 1 AS x) l', 1);
  assertType(isTableExpr, item);
  assert.strictEqual(item.prefix, 'LATERAL');
  assert.strictEqual(item.join, undefined);
  assert.strictEqual(item.on, undefined);
});

test('JOIN LATERAL with a later JOIN keeps both joins in order', () => {
  const from = parseFrom('SELECT * FROM a JOIN LATERAL (SELECT 1 AS x) l ON TRUE JOIN b ON b.id = l.x');
  assert.ok(Array.isArray(from));
  assert.strictEqual(from.length, 3);
  assertType(isTableExpr, from[1]);
  assert.strictEqual(from[1].prefix, 'LATERAL');
  assertType(isJoin, from[2]);
  assert.strictEqual(from[2].table, 'b');
  assert.strictEqual(from[2].join, 'INNER JOIN');
});

test('right-side group keeps its tables in expr and the outer ON on the group', () => {
  const item = parseItem('SELECT * FROM a LEFT JOIN (b JOIN c ON b.k = c.k) ON a.id = b.id', 1);
  assertType(isJoinGroup, item);
  assert.strictEqual(item.expr.length, 2);
  assert.strictEqual((item.expr[0] as { table: string }).table, 'b');
  assert.strictEqual((item.expr[1] as { table: string }).table, 'c');
  assert.strictEqual((item.expr[1] as { join: string }).join, 'INNER JOIN');
  assert.deepStrictEqual(item.parentheses, { length: 1 });
  assert.deepStrictEqual(item.joins, []);
  assert.strictEqual(item.join, 'LEFT JOIN');
  assert.strictEqual(item.on.type, 'binary_expr');
  assert.strictEqual(item.on.operator, '=');
});

test('group with USING inside keeps the USING on the inner join', () => {
  const item = parseItem('SELECT * FROM a LEFT JOIN (b JOIN c USING (k)) ON a.id = b.id', 1);
  assertType(isJoinGroup, item);
  assert.strictEqual(item.expr.length, 2);
  assert.deepStrictEqual((item.expr[1] as { using: unknown }).using, [{ type: 'default', value: 'k' }]);
  assert.strictEqual((item.expr[1] as { on: unknown }).on, undefined);
});

test('group with USING on the group itself keeps using on the group', () => {
  const item = parseItem('SELECT * FROM a LEFT JOIN (b JOIN c ON b.k = c.k) USING (id)', 1);
  assertType(isJoinGroup, item);
  assert.strictEqual(item.join, 'LEFT JOIN');
  assert.deepStrictEqual(item.using, [{ type: 'default', value: 'id' }]);
  assert.strictEqual(item.on, undefined);
});

test('CROSS JOIN group has a null on', () => {
  const item = parseItem('SELECT * FROM a CROSS JOIN (b JOIN c ON b.k = c.k)', 1);
  assertType(isJoinGroup, item);
  assert.strictEqual(item.join, 'CROSS JOIN');
  assert.strictEqual(item.on, null);
});

test('nested group on the right keeps the inner group as an item of expr', () => {
  const item = parseItem('SELECT * FROM a JOIN (b JOIN (c JOIN d ON c.k = d.k) ON b.k = c.k) ON a.id = b.id', 1);
  assertType(isJoinGroup, item);
  assert.strictEqual(item.expr.length, 2);
  const inner = item.expr[1];
  assertType(isJoinGroup, inner);
  assert.strictEqual(inner.join, 'INNER JOIN');
  assert.strictEqual(inner.expr.length, 2);
  assert.strictEqual((inner.expr[1] as { table: string }).table, 'd');
  assert.strictEqual(item.on.type, 'binary_expr');
});

test('leftmost group puts the following join in joins, not in from', () => {
  const from = parseFrom('SELECT * FROM (a JOIN b ON a.id = b.id) JOIN c ON c.k = a.id');
  assertType(isLeftmostJoinGroup, from);
  assert.strictEqual(from.expr.length, 2);
  assert.deepStrictEqual(from.parentheses, { length: 1 });
  assert.strictEqual(from.joins.length, 1);
  assert.strictEqual(from.joins[0].table, 'c');
  assert.strictEqual(from.joins[0].join, 'INNER JOIN');
  assert.strictEqual(from.joins[0].on.type, 'binary_expr');
});

test('leftmost group followed by a parenthesized group keeps that group in joins', () => {
  const from = parseFrom('SELECT * FROM (a JOIN b ON a.id = b.id) JOIN (c JOIN d ON c.k = d.k) ON c.k = a.id');
  assertType(isLeftmostJoinGroup, from);
  assert.strictEqual(from.joins.length, 1);
  const right = from.joins[0] as unknown;
  assertType(isJoinGroup, right);
  assert.strictEqual(right.expr.length, 2);
  assert.strictEqual(right.join, 'INNER JOIN');
  assert.strictEqual(right.on.type, 'binary_expr');
});

test('leftmost group followed by a LEFT JOIN group keeps the LEFT JOIN on the group', () => {
  const from = parseFrom('SELECT * FROM (a JOIN b ON a.id = b.id) LEFT JOIN (c JOIN d ON c.k = d.k) ON c.k = a.id');
  assertType(isLeftmostJoinGroup, from);
  const right = from.joins[0] as unknown;
  assertType(isJoinGroup, right);
  assert.strictEqual(right.join, 'LEFT JOIN');
});

test('bare leftmost group with no following join has an empty joins array', () => {
  const from = parseFrom('SELECT * FROM (a JOIN b ON a.id = b.id)');
  assertType(isLeftmostJoinGroup, from);
  assert.strictEqual(from.expr.length, 2);
  assert.deepStrictEqual(from.joins, []);
});

test('mixed-case Lateral keeps its source casing in prefix', () => {
  const item = parseItem('SELECT * FROM a JOIN Lateral (SELECT 1 AS x) l ON TRUE', 1);
  assertType(isTableExpr, item);
  assert.strictEqual(item.prefix, 'Lateral');
});
