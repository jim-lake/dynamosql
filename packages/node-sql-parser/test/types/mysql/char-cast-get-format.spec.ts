import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isFunction, isCast, isValueExpr } from './types.guard.ts';

const parser = new Parser();

function firstColumnExpr(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast.columns[0].expr;
}

test('CHAR with USING charset is a function whose last argument carries the charset suffix', () => {
  const expr = firstColumnExpr('SELECT CHAR(65 USING utf8mb4)');
  assertType(isFunction, expr);
  const [arg] = expr.args.value;
  assertType(isValueExpr, arg);
  assert.strictEqual(arg.suffix, 'USING UTF8MB4');
});

test('CAST to SIGNED INTEGER and UNSIGNED INTEGER yield SIGNED and UNSIGNED', () => {
  const signed = firstColumnExpr('SELECT CAST(1 AS SIGNED INTEGER)');
  assertType(isCast, signed);
  assert.strictEqual(signed.target[0].dataType, 'SIGNED');
  const unsigned = firstColumnExpr('SELECT CAST(1 AS UNSIGNED INTEGER)');
  assertType(isCast, unsigned);
  assert.strictEqual(unsigned.target[0].dataType, 'UNSIGNED');
});

test('CAST to DOUBLE PRECISION yields DOUBLE', () => {
  const expr = firstColumnExpr('SELECT CAST(1.5 AS DOUBLE PRECISION)');
  assertType(isCast, expr);
  assert.strictEqual(expr.target[0].dataType, 'DOUBLE');
});

test('GET_FORMAT first argument is an origin keyword, not a column reference', () => {
  const expr = firstColumnExpr("SELECT GET_FORMAT(DATE, 'EUR')");
  assertType(isFunction, expr);
  const [keyword] = expr.args.value;
  assert.deepStrictEqual(keyword, { type: 'origin', value: 'date' });
});
