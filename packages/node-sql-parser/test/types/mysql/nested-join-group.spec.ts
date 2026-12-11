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

test('JOIN b JOIN c ON ... ON ... makes b and c one group on the outer ON', () => {
  const from = parseFrom('SELECT * FROM a JOIN b JOIN c ON b.id = c.aid ON a.id = b.aid');
  assert.strictEqual(from.length, 2);
  assert.strictEqual(from[0].table, 'a');
  assert.strictEqual(from[1].join, 'INNER JOIN');
  assert.strictEqual(from[1].expr.length, 2);
  assert.strictEqual(from[1].expr[0].table, 'b');
  assert.strictEqual(from[1].expr[1].table, 'c');
  assert.strictEqual(from[1].expr[1].join, 'INNER JOIN');
  assert.strictEqual(from[1].expr[1].on.operator, '=');
  assert.strictEqual(from[1].on.operator, '=');
});

test('LEFT JOIN group keeps LEFT on the outer join and the inner join is JOIN', () => {
  const from = parseFrom('SELECT * FROM a LEFT JOIN b JOIN c ON b.id = c.aid ON a.id = b.aid');
  assert.strictEqual(from[1].join, 'LEFT JOIN');
  assert.strictEqual(from[1].expr[1].table, 'c');
  assert.strictEqual(from[1].expr[1].join, 'INNER JOIN');
});

test('RIGHT JOIN group with INNER JOIN inside keeps both join types', () => {
  const from = parseFrom('SELECT * FROM a RIGHT JOIN b INNER JOIN c ON b.id = c.aid ON a.id = b.aid');
  assert.strictEqual(from[1].join, 'RIGHT JOIN');
  assert.strictEqual(from[1].expr[1].join, 'INNER JOIN');
});

test('inner LEFT JOIN inside the group keeps LEFT on the inner join', () => {
  const from = parseFrom('SELECT * FROM a JOIN b LEFT JOIN c ON b.id = c.aid ON a.id = b.aid');
  assert.strictEqual(from[1].join, 'INNER JOIN');
  assert.strictEqual(from[1].expr[1].table, 'c');
  assert.strictEqual(from[1].expr[1].join, 'LEFT JOIN');
});

test('a flat join chain still parses as separate items', () => {
  const from = parseFrom('SELECT * FROM a JOIN b ON a.id = b.aid JOIN c ON b.id = c.aid');
  assert.strictEqual(from.length, 3);
  assert.strictEqual(from[1].table, 'b');
  assert.strictEqual(from[2].table, 'c');
});

test('LEFT or RIGHT join group without an outer ON is rejected, as MySQL rejects it', () => {
  assertRejected('SELECT * FROM a LEFT JOIN b JOIN c ON b.id = c.aid');
  assertRejected('SELECT * FROM a RIGHT JOIN b JOIN c ON b.id = c.aid');
});
