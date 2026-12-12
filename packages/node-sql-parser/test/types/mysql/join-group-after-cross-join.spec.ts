import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isJoinGroup, isJoin } from './types.guard.ts';

const parser = new Parser();

function parseFrom(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  assert.ok(Array.isArray(ast.from));
  return ast.from;
}

// A join after a group that is joined with CROSS JOIN belongs to the top-level
// `from` list. The group keeps an empty `joins` array.
test('CROSS JOIN group followed by JOIN ON: the join stays at top level', () => {
  const from = parseFrom('SELECT * FROM ta CROSS JOIN (tb JOIN tc USING (id)) JOIN td ON td.id = ta.id');
  assert.strictEqual(from.length, 3);
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].join, 'CROSS JOIN');
  assert.deepStrictEqual(from[1].joins, []);
  assert.strictEqual(from[1].expr.length, 2);
  assertType(isJoin, from[2]);
  assert.strictEqual(from[2].table, 'td');
  assert.strictEqual(from[2].join, 'INNER JOIN');
  assert.ok(from[2].on);
  assert.strictEqual(from[2].on.type, 'binary_expr');
  assert.strictEqual(from[2].on.operator, '=');
});

// INNER JOIN before a group, same rule.
test('INNER JOIN group followed by JOIN ON: the join stays at top level', () => {
  const from = parseFrom('SELECT * FROM ta INNER JOIN (tb JOIN tc USING (id)) JOIN td ON td.id = ta.id');
  assert.strictEqual(from.length, 3);
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].join, 'INNER JOIN');
  assert.deepStrictEqual(from[1].joins, []);
  assertType(isJoin, from[2]);
  assert.strictEqual(from[2].table, 'td');
  assert.strictEqual(from[2].join, 'INNER JOIN');
});

// A trailing ON after the group's inner join closes the outer join. The inner
// join then belongs to the group, so `joins` holds `td`.
test('JOIN group with trailing ON: the inner join stays in the group', () => {
  const from = parseFrom('SELECT * FROM ta JOIN (tb JOIN tc USING (id)) JOIN td ON td.id = tb.id ON ta.id = td.id');
  assert.strictEqual(from.length, 2);
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].join, 'INNER JOIN');
  assert.ok(from[1].on);
  assert.strictEqual(from[1].joins.length, 1);
  const inner = from[1].joins[0];
  assertType(isJoin, inner);
  assert.strictEqual(inner.table, 'td');
  assert.strictEqual(inner.join, 'INNER JOIN');
});

// `NATURAL JOIN (group)` followed by a LEFT JOIN: the group keeps its joins
// empty, and the LEFT JOIN is a top-level item.
test('NATURAL JOIN group followed by LEFT JOIN: the join stays at top level', () => {
  const from = parseFrom('SELECT * FROM ta NATURAL JOIN (tb JOIN tc USING (id)) LEFT JOIN td ON td.id = ta.id');
  assert.strictEqual(from.length, 3);
  assertType(isJoinGroup, from[1]);
  assert.strictEqual(from[1].join, 'NATURAL JOIN');
  assert.deepStrictEqual(from[1].joins, []);
  assertType(isJoin, from[2]);
  assert.strictEqual(from[2].table, 'td');
  assert.strictEqual(from[2].join, 'LEFT JOIN');
});
