import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isBinary, isVar } from './types.guard.ts';

const parser = new Parser();

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('FOR UPDATE OF with NOWAIT keeps the table and modifier', () => {
  const ast = parser.astify('SELECT * FROM t FOR UPDATE OF t NOWAIT');
  assertType(isSelect, ast);
  assert.strictEqual(ast.locking_read, 'FOR UPDATE OF t NOWAIT');
});

test('LOCK IN SHARE MODE has no modifier', () => {
  const ast = parser.astify('SELECT * FROM t LOCK IN SHARE MODE');
  assertType(isSelect, ast);
  assert.strictEqual(ast.locking_read, 'LOCK IN SHARE MODE');
});

test('LIMIT before FOR UPDATE keeps the limit', () => {
  const ast = parser.astify('SELECT * FROM t LIMIT 10 FOR UPDATE');
  assertType(isSelect, ast);
  assert.strictEqual(ast.locking_read, 'FOR UPDATE');
  assert.deepStrictEqual(ast.limit?.value, [{ type: 'number', value: 10 }]);
});

test('SQL_CACHE is an identifier, not a select option', () => {
  const ast = parser.astify('SELECT SQL_CACHE id FROM t');
  assertType(isSelect, ast);
  assert.strictEqual(ast.options, null);
});

test('SQL_NO_CACHE stays a select option', () => {
  const ast = parser.astify('SELECT SQL_NO_CACHE id FROM t');
  assertType(isSelect, ast);
  assert.deepStrictEqual(ast.options, ['SQL_NO_CACHE']);
});

test('-> JSON extraction parses as a binary operator', () => {
  const ast = parser.astify("SELECT data->'$.name' FROM t");
  assertType(isSelect, ast);
  const expr = ast.columns[0].expr;
  assertType(isBinary, expr);
  assert.strictEqual(expr.operator, '->');
});

test('@ and @@ variables keep their prefix', () => {
  const ast = parser.astify('SELECT @x, @@y FROM t');
  assertType(isSelect, ast);
  const [at, atat] = ast.columns.map(c => c.expr);
  assertType(isVar, at);
  assertType(isVar, atat);
  assert.strictEqual(at.prefix, '@');
  assert.strictEqual(atat.prefix, '@@');
});

test('$ identifiers are column names, not variables', () => {
  const ast = parser.astify('SELECT 1 AS $a FROM t');
  assertType(isSelect, ast);
  assert.strictEqual(ast.columns[0].as, '$a');
});

test('bare ? placeholder is kept in WHERE', () => {
  const ast = parser.astify('SELECT * FROM t WHERE a = ?');
  assertType(isSelect, ast);
  assert.deepStrictEqual(ast.where, {
    type: 'binary_expr',
    operator: '=',
    left: { type: 'column_ref', table: null, column: 'a', collate: null },
    right: { type: 'origin', value: '?' },
  });
});

test('rejected: PASSWORD() function, JSON containment, and named params', () => {
  assertRejected("SELECT PASSWORD('abc')");
  assertRejected("SELECT * FROM t WHERE data @> '{\"a\": 1}'");
  assertRejected("SELECT * FROM t WHERE data <@ '{\"a\": 1}'");
  assertRejected('SELECT * FROM t WHERE a = :name');
});

test('rejected: SQL_CACHE as an option and locking clauses MySQL 8.4 refuses', () => {
  assertRejected('SELECT SQL_CACHE * FROM t');
  assertRejected('SELECT * FROM t FOR UPDATE WAIT 5');
  assertRejected('SELECT * FROM t LOCK IN SHARE MODE NOWAIT');
  assertRejected('SELECT * FROM t FOR UPDATE LIMIT 10');
});

test('rejected: a set operation after a locking clause', () => {
  assertRejected('SELECT id FROM t FOR UPDATE NOWAIT UNION SELECT id FROM t1');
});

test('rejected: double-quoted identifiers in table positions', () => {
  assertRejected('SELECT * FROM "t"');
  assertRejected('SELECT t."col" FROM t');
  assertRejected('SELECT * FROM t AS "a"');
});

test('locking clause on a parenthesized query expression is kept on the select', () => {
  const ast = parser.astify('(SELECT id FROM t) FOR UPDATE NOWAIT');
  assertType(isSelect, ast);
  assert.strictEqual(ast._locking_read, 'FOR UPDATE NOWAIT');
  assert.strictEqual(ast.locking_read, null);
  assert.strictEqual(parser.sqlify(ast), '(SELECT `id` FROM `t`) FOR UPDATE NOWAIT');
});

test('locking clause after UNION is kept on the set operation, with ORDER BY and LIMIT before it', () => {
  const ast = parser.astify('SELECT 1 FROM t UNION SELECT 1 FROM u FOR UPDATE NOWAIT');
  assertType(isSelect, ast);
  assert.strictEqual(ast._next?.locking_read, 'FOR UPDATE NOWAIT');
  assert.strictEqual(parser.sqlify(ast), 'SELECT 1 FROM `t` UNION SELECT 1 FROM `u` FOR UPDATE NOWAIT');
  const ordered = parser.astify('(SELECT id FROM t) UNION (SELECT id FROM u) ORDER BY id LIMIT 1 LOCK IN SHARE MODE');
  assertType(isSelect, ordered);
  assert.strictEqual(ordered._locking_read, 'LOCK IN SHARE MODE');
});

test('locking clause on a parenthesized operand of a set operation is accepted', () => {
  const ast = parser.astify('(SELECT id FROM t FOR UPDATE) UNION (SELECT id FROM u FOR UPDATE)');
  assertType(isSelect, ast);
  assert.strictEqual(ast.locking_read, 'FOR UPDATE');
  assert.strictEqual(ast._next?.locking_read, 'FOR UPDATE');
});

test('several locking clauses are joined in one string, and table names keep their case', () => {
  const ast = parser.astify('SELECT * FROM t1, t2 for update of t1, T2 nowait for share of t2 skip locked');
  assertType(isSelect, ast);
  assert.strictEqual(ast.locking_read, 'for update OF t1, T2 nowait for share OF t2 skip locked');
  assert.strictEqual(
    parser.sqlify(ast),
    'SELECT * FROM `t1`, `t2` FOR UPDATE OF t1, T2 NOWAIT FOR SHARE OF t2 SKIP LOCKED'
  );
  const upper = parser.astify('SELECT * FROM T1 FOR UPDATE OF T1');
  assertType(isSelect, upper);
  assert.strictEqual(parser.sqlify(upper), 'SELECT * FROM `T1` FOR UPDATE OF T1');
});

test('$ inside an identifier is part of the name, not an alias', () => {
  const ast = parser.astify('SELECT a$b, t.c$ FROM t');
  assertType(isSelect, ast);
  assert.deepStrictEqual(
    ast.columns.map(c => c.as),
    [null, null]
  );
  assert.strictEqual(parser.sqlify(ast), 'SELECT `a$b`, `t`.`c$` FROM `t`');
});

test('rejected: locking clause before a set operation and before a trailing LIMIT', () => {
  assertRejected('SELECT id FROM t FOR UPDATE UNION SELECT id FROM u');
  assertRejected('SELECT id FROM t UNION SELECT id FROM u FOR UPDATE LIMIT 1');
});
