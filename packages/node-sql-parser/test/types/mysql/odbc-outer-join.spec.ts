import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect } from './types.guard.ts';

const parser = new Parser();

function fromOf(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast.from;
}

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

function roundTrip(sql: string) {
  const once = parser.sqlify(parser.astify(sql));
  const twice = parser.sqlify(parser.astify(once));
  assert.strictEqual(twice, once, sql);
  return once;
}

test('ODBC escape as FROM head has odbc_outer_join flag and expr array', () => {
  const from = fromOf('SELECT * FROM { OJ a LEFT OUTER JOIN b ON a.id = b.id }');
  assert.strictEqual(from.length, 1);
  const group = from[0];
  assert.strictEqual(group.odbc_outer_join, true);
  assert.strictEqual(group.expr.length, 2);
  assert.strictEqual(group.expr[0].table, 'a');
  assert.strictEqual(group.expr[0].join, undefined);
  assert.strictEqual(group.expr[1].table, 'b');
  assert.strictEqual(group.expr[1].join, 'LEFT JOIN');
  assert.strictEqual(group.expr[1].on.operator, '=');
  assert.strictEqual(group.expr[1].on.left.table, 'a');
  assert.strictEqual(group.expr[1].on.right.table, 'b');
});

test('lowercase oj and no-space braces parse to the same shape', () => {
  const lower = fromOf('SELECT * FROM { oj a LEFT OUTER JOIN b ON a.id = b.id }');
  const tight = fromOf('SELECT * FROM {OJ a LEFT JOIN b ON a.id = b.id}');
  assert.strictEqual(lower[0].odbc_outer_join, true);
  assert.strictEqual(tight[0].odbc_outer_join, true);
  assert.strictEqual(tight[0].expr[1].join, 'LEFT JOIN');
});

test('RIGHT OUTER JOIN inside escape keeps RIGHT JOIN', () => {
  const from = fromOf('SELECT * FROM { OJ a RIGHT OUTER JOIN b ON a.id = b.id }');
  assert.strictEqual(from[0].expr[1].join, 'RIGHT JOIN');
});

test('USING operand inside escape stores using list', () => {
  const from = fromOf('SELECT * FROM { OJ a LEFT JOIN d USING (x) } JOIN c ON c.id = a.id');
  assert.strictEqual(from[0].odbc_outer_join, true);
  assert.strictEqual(from[0].expr[1].join, 'LEFT JOIN');
  assert.strictEqual(from[0].expr[1].using.length, 1);
  assert.strictEqual(from[0].expr[1].using[0].value, 'x');
  assert.strictEqual(from[0].expr[1].on, undefined);
});

test('NATURAL JOIN inside escape has no on clause', () => {
  const from = fromOf('SELECT * FROM { OJ a NATURAL JOIN b }');
  assert.strictEqual(from[0].odbc_outer_join, true);
  assert.strictEqual(from[0].expr[1].join, 'NATURAL JOIN');
  assert.strictEqual(from[0].expr[1].on, undefined);
});

test('escape after a comma is a separate FROM item', () => {
  const from = fromOf('SELECT * FROM c, { OJ a LEFT OUTER JOIN b ON a.id = b.id }');
  assert.strictEqual(from.length, 2);
  assert.strictEqual(from[0].table, 'c');
  assert.strictEqual(from[1].odbc_outer_join, true);
});

test('escape as a join operand keeps the join keyword and on on the escape group', () => {
  const from = fromOf('SELECT * FROM c JOIN { OJ a LEFT OUTER JOIN b ON a.id = b.id } ON c.id = a.id');
  assert.strictEqual(from.length, 2);
  assert.strictEqual(from[1].odbc_outer_join, true);
  assert.strictEqual(from[1].join, 'INNER JOIN');
  assert.strictEqual(from[1].on.left.table, 'c');
});

test('nested escape is an expr item of the outer escape', () => {
  const from = fromOf('SELECT * FROM { OJ a LEFT OUTER JOIN { OJ b LEFT OUTER JOIN c ON b.id = c.id } ON a.id = b.id }');
  const outer = from[0];
  assert.strictEqual(outer.odbc_outer_join, true);
  assert.strictEqual(outer.expr.length, 2);
  const inner = outer.expr[1];
  assert.strictEqual(inner.odbc_outer_join, true);
  assert.strictEqual(inner.join, 'LEFT JOIN');
  assert.strictEqual(inner.expr[0].table, 'b');
  assert.strictEqual(inner.expr[1].table, 'c');
});

test('round trip through sqlify is stable and keeps the escape braces', () => {
  const out = roundTrip('SELECT * FROM { OJ a LEFT OUTER JOIN b ON a.id = b.id }, c');
  assert.strictEqual(out, 'SELECT * FROM { OJ `a` LEFT JOIN `b` ON `a`.`id` = `b`.`id` }, `c`');
});

test('round trip keeps the nested escape', () => {
  const out = roundTrip('SELECT * FROM { OJ a LEFT OUTER JOIN { OJ b LEFT OUTER JOIN c ON b.id = c.id } ON a.id = b.id }');
  assert.strictEqual(out, 'SELECT * FROM { OJ `a` LEFT JOIN { OJ `b` LEFT JOIN `c` ON `b`.`id` = `c`.`id` } ON `a`.`id` = `b`.`id` }');
});

test('rejected: empty escape', () => {
  assertRejected('SELECT * FROM { OJ }');
});

test('rejected: LEFT JOIN inside escape without ON', () => {
  assertRejected('SELECT * FROM { OJ a LEFT OUTER JOIN b }');
});

test('rejected: unterminated escape', () => {
  assertRejected('SELECT * FROM { OJ a LEFT JOIN b ON a.id = b.id;');
});

test('rejected: comma inside escape', () => {
  assertRejected('SELECT * FROM { OJ a, b }');
});

test('rejected: alias after closing brace', () => {
  assertRejected('SELECT * FROM { OJ a LEFT JOIN b ON a.id = b.id } AS q');
});

test('rejected: escape after NATURAL JOIN', () => {
  assertRejected('SELECT * FROM c NATURAL JOIN { OJ a LEFT JOIN b ON a.id = b.id }');
});

test('rejected: two escapes without a comma', () => {
  assertRejected('SELECT * FROM { OJ a LEFT JOIN b ON a.id = b.id } { OJ c LEFT JOIN b b2 ON c.id = b2.id }');
});
