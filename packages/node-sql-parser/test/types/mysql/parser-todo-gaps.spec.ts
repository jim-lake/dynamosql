import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isDesc, isShow, isDrop, isDropTable, isCreateSchema, isInsert_Replace } from './types.guard.ts';
import type { Binary, ColumnRefItem, CreateSchema, Desc, DropTable, Insert_Replace, ShowTables, ShowVariables, ValueExpr, Select, ShowCharacterSet, ShowColumnsIndexes, ShowCollationDatabases, ShowCreateDatabase, TableExpr } from '../../../types/mysql';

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

test('CREATE SCHEMA puts the name under the schema key', () => {
  const ast = parser.astify('CREATE SCHEMA db') as CreateSchema;
  assertType(isCreateSchema, ast);
  assert.deepStrictEqual(ast.schema?.schema, [{ type: 'default', value: 'db' }]);
});

test('db.t.* column ref carries db', () => {
  const ast = parser.astify('SELECT db.t.* FROM db.t') as Select;
  assertType(isSelect, ast);
  const col = (ast.columns as Array<{ expr: ColumnRefItem }>)[0].expr;
  assert.strictEqual(col.db, 'db');
  assert.strictEqual(col.table, 't');
  assert.strictEqual(col.column, '*');
});

test('LIKE pattern carries escape', () => {
  const ast = parser.astify("SELECT a LIKE 'p' ESCAPE 'c' FROM t") as Select;
  assertType(isSelect, ast);
  const bin = (ast.columns as Array<{ expr: Binary }>)[0].expr;
  const right = bin.right as ValueExpr;
  assert.strictEqual(bin.operator, 'LIKE');
  assert.deepStrictEqual(right.escape, { type: 'ESCAPE', value: { type: 'single_quote_string', value: 'c' } });
  const nul = parser.astify("SELECT a LIKE 'p' ESCAPE NULL FROM t") as Select;
  const nr = (nul.columns as Array<{ expr: Binary }>)[0].expr.right as ValueExpr;
  assert.deepStrictEqual(nr.escape, { type: 'ESCAPE', value: { type: 'null', value: null } });
});

test('INSERT row alias is typed', () => {
  const a = parser.astify('INSERT INTO t (a) VALUES (1) AS new (x) ON DUPLICATE KEY UPDATE a = new.x') as Insert_Replace;
  assertType(isInsert_Replace, a);
  assert.deepStrictEqual(a.on_duplicate_update?.row_alias, { name: 'new', columns: ['x'] });
  const b = parser.astify('INSERT INTO t (a) VALUES (1) AS new ON DUPLICATE KEY UPDATE a = new.a') as Insert_Replace;
  assert.deepStrictEqual(b.on_duplicate_update?.row_alias, { name: 'new', columns: null });
  const c = parser.astify('INSERT INTO t (a) VALUES (1) ON DUPLICATE KEY UPDATE a = 2') as Insert_Replace;
  assert.strictEqual(c.on_duplicate_update?.row_alias, null);
});

test('DESC column is a column ref or string', () => {
  const a = parser.astify('DESC tbl col') as Desc;
  assertType(isDesc, a);
  assert.strictEqual((a.column as ColumnRefItem).column, 'col');
  const b = parser.astify("DESC tbl 'wild'") as Desc;
  assert.deepStrictEqual(b.column, { type: 'single_quote_string', value: 'wild' });
});

test('SHOW [FULL] TABLES carries full, from and expr', () => {
  const a = parser.astify("SHOW FULL TABLES FROM db LIKE 'p'") as ShowTables;
  assertType(isShow, a);
  assert.strictEqual(a.full, 'full');
  assert.strictEqual(a.from, 'db');
  assert.strictEqual(a.expr && 'op' in a.expr ? a.expr.op : undefined, 'LIKE');
  const b = parser.astify('SHOW TABLES WHERE a = 1') as ShowTables;
  assert.strictEqual(b.full, undefined);
  assert.strictEqual(b.expr && 'operator' in b.expr ? b.expr.operator : undefined, '=');
});

test('SHOW VARIABLES is typed', () => {
  const a = parser.astify("SHOW GLOBAL VARIABLES LIKE 'p'") as ShowVariables;
  assertType(isShow, a);
  assert.strictEqual(a.keyword, 'variables');
  assert.strictEqual(a.scope, 'global');
  const b = parser.astify('SHOW SESSION VARIABLES WHERE a = 1') as ShowVariables;
  assert.strictEqual(b.scope, 'session');
  const c = parser.astify('SHOW VARIABLES') as ShowVariables;
  assert.strictEqual(c.scope, undefined);
  assert.strictEqual(c.expr, null);
});

test('SHOW TABLES IN db parses like FROM db', () => {
  const a = parser.astify("SHOW FULL TABLES IN db LIKE 'p'") as ShowTables;
  assertType(isShow, a);
  assert.strictEqual(a.full, 'full');
  assert.strictEqual(a.from, 'db');
  assert.strictEqual(a.expr && 'op' in a.expr ? a.expr.op : undefined, 'LIKE');
  assert.deepStrictEqual(parser.astify('SHOW TABLES IN db'), parser.astify('SHOW TABLES FROM db'));
});

test('SHOW TABLE STATUS has keyword table status', () => {
  const a = parser.astify("SHOW TABLE STATUS IN db LIKE 't'") as ShowTables;
  assertType(isShow, a);
  assert.strictEqual(a.keyword, 'table status');
  assert.strictEqual(a.from, 'db');
  assert.strictEqual(a.expr && 'op' in a.expr ? a.expr.op : undefined, 'LIKE');
});
