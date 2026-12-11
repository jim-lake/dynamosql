import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isBinary, isCreate } from './types.guard.ts';

const parser = new Parser();

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql));
}

test('column ON UPDATE in CREATE TABLE is kept as on_update', () => {
  const ast = parser.astify(
    'CREATE TABLE t1 (ts TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6))',
  );
  assertType(isCreate, ast);
  const def = ast.create_definitions?.[0];
  assert.ok(def);
  assert.deepStrictEqual(def.on_update, {
    type: 'on update',
    keyword: 'CURRENT_TIMESTAMP',
    parentheses: true,
    expr: { type: 'expr_list', value: [{ type: 'number', value: 6 }] },
  });
});

test('ON UPDATE in expressions is rejected', () => {
  assertRejected('SET @var = NOW() ON UPDATE NOW()');
  assertRejected('SELECT NOW() ON UPDATE NOW()');
  assertRejected('SELECT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
});

test('CAST target keeps the DECIMAL precision and scale', () => {
  const ast = parser.astify('SELECT CAST(a AS DECIMAL(12,2)) FROM t');
  assertType(isSelect, ast);
  const expr = ast.columns[0].expr;
  assert.strictEqual(expr.type, 'cast');
  assert.strictEqual(expr.target[0].dataType, 'DECIMAL');
  assert.strictEqual(expr.target[0].length, 12);
  assert.strictEqual(expr.target[0].scale, 2);
});

test('CAST and CONVERT with MySQL-rejected targets are rejected', () => {
  assertRejected('SELECT CAST(a AS INT) FROM t');
  assertRejected('SELECT CAST(a AS INT64) FROM t');
  assertRejected('SELECT CAST(a AS BIGINT) FROM t');
  assertRejected('SELECT CAST(a AS INT(11)) FROM t');
  assertRejected('SELECT CAST(a AS STRING) FROM t');
  assertRejected('SELECT CONVERT(a, INTEGER) FROM t');
  assertRejected('SELECT CONVERT(a, VARCHAR(10)) FROM t');
});

test('IN with a parenthesized list keeps the list as the right operand', () => {
  const ast = parser.astify('SELECT * FROM t WHERE a IN (@x, @y)');
  assertType(isSelect, ast);
  assertType(isBinary, ast.where);
  assert.strictEqual(ast.where.operator, 'IN');
  assert.strictEqual(ast.where.right.type, 'expr_list');
  assert.strictEqual(ast.where.right.value.length, 2);
});

test('IN with a bare variable is rejected', () => {
  assertRejected('SELECT * FROM t WHERE a IN @var_list');
  assertRejected('SELECT * FROM t WHERE a IN $var_list');
});
