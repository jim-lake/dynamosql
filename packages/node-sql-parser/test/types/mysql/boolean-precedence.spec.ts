import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isBinary, isUnary, isCase, isFunction, isJoin } from './types.guard.ts';

const parser = new Parser();

function parseSelect(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast;
}

function parseWhere(sql: string) {
  const ast = parseSelect(sql);
  assertType(isBinary, ast.where);
  return ast.where;
}

function parseColumnExpr(sql: string) {
  const ast = parseSelect(sql);
  return ast.columns[0].expr;
}

test('WHERE 1 OR 0 AND 0 groups as 1 OR (0 AND 0)', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 OR 0 AND 0');
  assert.strictEqual(where.operator, 'OR');
  assert.deepStrictEqual(where.left, { type: 'number', value: 1 });
  assertType(isBinary, where.right);
  assert.strictEqual(where.right.operator, 'AND');
  assert.deepStrictEqual(where.right.left, { type: 'number', value: 0 });
  assert.deepStrictEqual(where.right.right, { type: 'number', value: 0 });
});

test('WHERE 1 AND 0 OR 1 groups as (1 AND 0) OR 1', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 AND 0 OR 1');
  assert.strictEqual(where.operator, 'OR');
  assertType(isBinary, where.left);
  assert.strictEqual(where.left.operator, 'AND');
  assert.deepStrictEqual(where.right, { type: 'number', value: 1 });
});

test('WHERE parentheses override AND/OR precedence', () => {
  const where = parseWhere('SELECT * FROM t WHERE (1 OR 0) AND 0 = 0');
  assert.strictEqual(where.operator, 'AND');
  assertType(isBinary, where.left);
  assert.strictEqual(where.left.operator, 'OR');
});

test('WHERE 1 OR 0 AND 0 OR 1 groups as (1 OR (0 AND 0)) OR 1', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 OR 0 AND 0 OR 1');
  assert.strictEqual(where.operator, 'OR');
  assert.deepStrictEqual(where.right, { type: 'number', value: 1 });
  assertType(isBinary, where.left);
  assert.strictEqual(where.left.operator, 'OR');
  assertType(isBinary, where.left.right);
  assert.strictEqual(where.left.right.operator, 'AND');
});

test('WHERE 1 OR 0 AND 0 AND 1 groups AND tighter than OR', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 OR 0 AND 0 AND 1');
  assert.strictEqual(where.operator, 'OR');
  assertType(isBinary, where.right);
  assert.strictEqual(where.right.operator, 'AND');
  assertType(isBinary, where.right.left);
  assert.strictEqual(where.right.left.operator, 'AND');
});

test('WHERE NOT 0 AND 0 groups as (NOT 0) AND 0', () => {
  const where = parseWhere('SELECT * FROM t WHERE NOT 0 AND 0');
  assert.strictEqual(where.operator, 'AND');
  assertType(isUnary, where.left);
  assert.strictEqual(where.left.operator, 'NOT');
});

test('WHERE NOT 1 OR 0 AND 0 groups as (NOT 1) OR (0 AND 0)', () => {
  const where = parseWhere('SELECT * FROM t WHERE NOT 1 OR 0 AND 0');
  assert.strictEqual(where.operator, 'OR');
  assertType(isUnary, where.left);
  assert.strictEqual(where.left.operator, 'NOT');
  assertType(isBinary, where.right);
  assert.strictEqual(where.right.operator, 'AND');
});

test('WHERE 1 XOR 1 AND 0 groups as 1 XOR (1 AND 0)', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 XOR 1 AND 0');
  assert.strictEqual(where.operator, 'XOR');
  assert.deepStrictEqual(where.left, { type: 'number', value: 1 });
  assertType(isBinary, where.right);
  assert.strictEqual(where.right.operator, 'AND');
});

test('WHERE 1 OR 1 XOR 1 groups as 1 OR (1 XOR 1)', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 OR 1 XOR 1');
  assert.strictEqual(where.operator, 'OR');
  assertType(isBinary, where.right);
  assert.strictEqual(where.right.operator, 'XOR');
});

test('WHERE 1 XOR 0 XOR 1 folds XOR left to right', () => {
  const where = parseWhere('SELECT * FROM t WHERE 1 XOR 0 XOR 1');
  assert.strictEqual(where.operator, 'XOR');
  assertType(isBinary, where.left);
  assert.strictEqual(where.left.operator, 'XOR');
  assert.deepStrictEqual(where.right, { type: 'number', value: 1 });
});

test('WHERE a = 1 XOR b = 0 keeps the comparisons as XOR operands', () => {
  const where = parseWhere('SELECT * FROM t WHERE a = 1 XOR b = 0');
  assert.strictEqual(where.operator, 'XOR');
  assertType(isBinary, where.left);
  assert.strictEqual(where.left.operator, '=');
  assertType(isBinary, where.right);
  assert.strictEqual(where.right.operator, '=');
});

test('HAVING COUNT(*) = 0 OR 1 AND 0 groups as OR with AND on the right', () => {
  const ast = parseSelect('SELECT a, COUNT(*) AS n FROM t GROUP BY a HAVING COUNT(*) = 0 OR 1 AND 0');
  assertType(isBinary, ast.having);
  assert.strictEqual(ast.having.operator, 'OR');
  assertType(isBinary, ast.having.left);
  assert.strictEqual(ast.having.left.operator, '=');
  assertType(isBinary, ast.having.right);
  assert.strictEqual(ast.having.right.operator, 'AND');
});

test('HAVING COUNT(*) = 1 XOR COUNT(*) = 2 AND 0 groups as XOR with AND on the right', () => {
  const ast = parseSelect('SELECT a, COUNT(*) AS n FROM t GROUP BY a HAVING COUNT(*) = 1 XOR COUNT(*) = 2 AND 0');
  assertType(isBinary, ast.having);
  assert.strictEqual(ast.having.operator, 'XOR');
  assertType(isBinary, ast.having.right);
  assert.strictEqual(ast.having.right.operator, 'AND');
});

test('JOIN ON 1 OR 0 AND 0 groups as OR with AND on the right', () => {
  const ast = parseSelect('SELECT COUNT(*) AS c FROM t x JOIN t y ON x.a = y.a OR 0 AND 0');
  assertType(isJoin, ast.from[1]);
  const on = ast.from[1].on;
  assertType(isBinary, on);
  assert.strictEqual(on.operator, 'OR');
  assertType(isBinary, on.left);
  assert.strictEqual(on.left.operator, '=');
  assertType(isBinary, on.right);
  assert.strictEqual(on.right.operator, 'AND');
});

test('JOIN ON x = y XOR z = 1 AND 0 groups as XOR with AND on the right', () => {
  const ast = parseSelect('SELECT COUNT(*) AS c FROM t x JOIN t y ON x.a = y.a XOR y.b = 1 AND 0');
  assertType(isJoin, ast.from[1]);
  const on = ast.from[1].on;
  assertType(isBinary, on);
  assert.strictEqual(on.operator, 'XOR');
  assertType(isBinary, on.right);
  assert.strictEqual(on.right.operator, 'AND');
});

test('select list 1 OR 0 AND 0 groups as 1 OR (0 AND 0)', () => {
  const expr = parseColumnExpr('SELECT 1 OR 0 AND 0 AS v');
  assertType(isBinary, expr);
  assert.strictEqual(expr.operator, 'OR');
  assertType(isBinary, expr.right);
  assert.strictEqual(expr.right.operator, 'AND');
});

test('select list 1 XOR 1 AND 0 groups as 1 XOR (1 AND 0)', () => {
  const expr = parseColumnExpr('SELECT 1 XOR 1 AND 0 AS v');
  assertType(isBinary, expr);
  assert.strictEqual(expr.operator, 'XOR');
  assertType(isBinary, expr.right);
  assert.strictEqual(expr.right.operator, 'AND');
});

test('select list 1 OR 1 XOR 1 groups as 1 OR (1 XOR 1)', () => {
  const expr = parseColumnExpr('SELECT 1 OR 1 XOR 1 AS v');
  assertType(isBinary, expr);
  assert.strictEqual(expr.operator, 'OR');
  assertType(isBinary, expr.right);
  assert.strictEqual(expr.right.operator, 'XOR');
});

test('select list NOT 1 XOR 0 AND 0 groups as ((NOT 1) XOR (0 AND 0))', () => {
  const expr = parseColumnExpr('SELECT NOT 1 XOR 0 AND 0 AS v');
  assertType(isBinary, expr);
  assert.strictEqual(expr.operator, 'XOR');
  assertType(isUnary, expr.left);
  assert.strictEqual(expr.left.operator, 'NOT');
  assertType(isBinary, expr.right);
  assert.strictEqual(expr.right.operator, 'AND');
});

test('CASE WHEN 1 OR 0 AND 0 uses OR with AND on the right as the condition', () => {
  const expr = parseColumnExpr(`SELECT CASE WHEN 1 OR 0 AND 0 THEN 'T' ELSE 'F' END AS v`);
  assertType(isCase, expr);
  const when = expr.args[0];
  assert.strictEqual(when.type, 'when');
  assertType(isBinary, when.cond);
  assert.strictEqual(when.cond.operator, 'OR');
  assertType(isBinary, when.cond.right);
  assert.strictEqual(when.cond.right.operator, 'AND');
});

test('IF(1 OR 0 AND 0, ...) uses OR with AND on the right as the first argument', () => {
  const expr = parseColumnExpr(`SELECT IF(1 OR 0 AND 0, 'T', 'F') AS v`);
  assertType(isFunction, expr);
  const first = expr.args?.value[0];
  assertType(isBinary, first);
  assert.strictEqual(first.operator, 'OR');
  assertType(isBinary, first.right);
  assert.strictEqual(first.right.operator, 'AND');
});

test('IF(1 XOR 1 AND 0, ...) uses XOR with AND on the right as the first argument', () => {
  const expr = parseColumnExpr(`SELECT IF(1 XOR 1 AND 0, 'T', 'F') AS v`);
  assertType(isFunction, expr);
  const first = expr.args?.value[0];
  assertType(isBinary, first);
  assert.strictEqual(first.operator, 'XOR');
  assertType(isBinary, first.right);
  assert.strictEqual(first.right.operator, 'AND');
});
