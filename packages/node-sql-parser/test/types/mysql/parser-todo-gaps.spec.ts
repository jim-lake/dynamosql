import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isDesc, isShow, isDrop, isDropTable } from './types.guard.ts';
import type { Desc, DropTable, Select, ShowCharacterSet, ShowColumnsIndexes, ShowCollationDatabases, ShowCreateDatabase, TableExpr } from '../../../types/mysql';

const parser = new Parser();

test('EXPLAIN tbl parses as Desc with keyword explain', () => {
  const ast = parser.astify('EXPLAIN tbl') as Desc;
  assertType(isDesc, ast);
  assert.strictEqual(ast.keyword, 'explain');
  assert.strictEqual(ast.table, 'tbl');
  assert.strictEqual(parser.sqlify(ast), 'EXPLAIN `tbl`');
});

test('SHOW CHARSET LIKE has keyword charset and no suffix', () => {
  const ast = parser.astify("SHOW CHARSET LIKE 'u%'") as ShowCharacterSet;
  assertType(isShow, ast);
  assert.strictEqual(ast.keyword, 'charset');
  assert.strictEqual(ast.suffix, undefined);
  assert.strictEqual(ast.expr?.op, 'LIKE');
});

test('SHOW SCHEMAS has keyword schemas', () => {
  const ast = parser.astify("SHOW SCHEMAS LIKE 'a%'") as ShowCollationDatabases;
  assertType(isShow, ast);
  assert.strictEqual(ast.keyword, 'schemas');
  assert.strictEqual(ast.expr?.op, 'LIKE');
});

test('SHOW CREATE SCHEMA and IF NOT EXISTS are ShowCreateDatabase', () => {
  const a = parser.astify('SHOW CREATE SCHEMA db') as ShowCreateDatabase;
  assertType(isShow, a);
  assert.strictEqual(a.suffix, 'schema');
  assert.strictEqual(a.database, 'db');
  const b = parser.astify('SHOW CREATE DATABASE IF NOT EXISTS db') as ShowCreateDatabase;
  assertType(isShow, b);
  assert.strictEqual(b.suffix, 'database');
  assert.strictEqual(b.if_not_exists, 'IF NOT EXISTS');
});

test('SHOW CREATE DATABASE accepts backtick names', () => {
  const ast = parser.astify('SHOW CREATE DATABASE `my db`') as ShowCreateDatabase;
  assertType(isShow, ast);
  assert.strictEqual(ast.database, 'my db');
});

test('SHOW COLUMNS with LIKE and WHERE keeps expr', () => {
  const like = parser.astify("SHOW COLUMNS FROM tbl LIKE 'p'") as ShowColumnsIndexes;
  assertType(isShow, like);
  assert.strictEqual(like.expr?.op, 'LIKE');
  const where = parser.astify("SHOW COLUMNS FROM tbl WHERE Field = 'a'") as ShowColumnsIndexes;
  assertType(isShow, where);
  assert.strictEqual((where.expr as any)?.type, 'binary_expr');
  assert.strictEqual(where.full, undefined);
});

test('ESCAPE NULL parses', () => {
  const ast = parser.astify("SELECT 'a' LIKE 'a' ESCAPE NULL") as Select;
  assertType(isSelect, ast);
  const right = (ast.columns as any)[0].expr.right;
  assert.strictEqual(right.escape.type, 'ESCAPE');
  assert.strictEqual(right.escape.value.type, 'null');
});

test('derived table column alias list', () => {
  const ast = parser.astify('SELECT * FROM (SELECT 1, 2) AS d(x, y)') as Select;
  assertType(isSelect, ast);
  const from = (ast.from as TableExpr[])[0];
  assert.strictEqual(from.as, 'd');
  assert.deepStrictEqual(from.column_aliases, ['x', 'y']);
});

test('WINDOW clause followed by ORDER BY keeps orderby on the select', () => {
  const ast = parser.astify('SELECT a FROM t WINDOW w AS (ORDER BY id) ORDER BY 1 DESC') as any;
  assertType(isSelect, ast);
  assert.strictEqual(ast.orderby.length, 1);
  assert.strictEqual(ast.orderby[0].type, 'DESC');
  assert.strictEqual(ast._orderby, undefined);
  assert.strictEqual(ast.window.expr[0].name, 'w');
});

test('OVER (w ORDER BY id) stores the base window name', () => {
  const ast = parser.astify('SELECT SUM(a) OVER (w ORDER BY id) FROM t WINDOW w AS (PARTITION BY x)') as any;
  assertType(isSelect, ast);
  const spec = ast.columns[0].expr.over.as_window_specification.window_specification;
  assert.strictEqual(spec.name, 'w');
  assert.strictEqual(spec.orderby.length, 1);
  const plain = parser.astify('SELECT SUM(a) OVER (ORDER BY id) FROM t') as any;
  assert.strictEqual(plain.columns[0].expr.over.as_window_specification.window_specification.name, null);
});

test('DROP TEMPORARY TABLE has temporary on DropTable', () => {
  const ast = parser.astify('DROP TEMPORARY TABLE t1') as DropTable;
  assertType(isDrop, ast);
  assertType(isDropTable, ast);
  assert.strictEqual(ast.temporary, 'temporary');
});
