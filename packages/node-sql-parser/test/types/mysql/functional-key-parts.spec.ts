import assert from 'node:assert';
import { test } from 'node:test';
import { Parser } from './parser-loader.mjs';
import { assertType } from './assert-type';
import { isAlter, isCreate, isCreateIndex } from './types.guard.ts';

const parser = new Parser();

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('CREATE TABLE functional INDEX part is a binary_expr with parentheses and no order_by', () => {
  const ast = parser.astify('CREATE TABLE t (a INT, b INT, INDEX ((a + b)))');
  assertType(isCreate, ast);
  const def = ast.create_definitions[2];
  assert.strictEqual(def.resource, 'index');
  assert.strictEqual(def.definition.length, 1);
  const part = def.definition[0];
  assert.strictEqual(part.type, 'binary_expr');
  assert.strictEqual(part.operator, '+');
  assert.strictEqual(part.parentheses, true);
  assert.strictEqual(part.order_by, null);
});

test('CREATE INDEX functional part value fields', () => {
  const ast = parser.astify('CREATE INDEX i ON t ((a + b) DESC)');
  assertType(isCreateIndex, ast);
  const cols = ast.index_columns ?? [];
  assert.strictEqual(cols.length, 1);
  const part = cols[0];
  assert.strictEqual(part.type, 'binary_expr');
  assert.strictEqual(part.operator, '+');
  assert.strictEqual(part.parentheses, true);
  assert.strictEqual(part.order_by, 'desc');
});

test('CREATE INDEX functional part sqlify round-trip', () => {
  const sql = parser.sqlify(parser.astify('CREATE INDEX i ON t ((a + b))'));
  assert.strictEqual(sql, 'CREATE INDEX `i` ON `t` ((`a` + `b`))');
});

test('CREATE INDEX mixed plain, functional and prefix parts keep the order and values', () => {
  const ast = parser.astify('CREATE INDEX i ON t (a, (a + b) DESC, b(10))');
  assertType(isCreateIndex, ast);
  const cols = ast.index_columns ?? [];
  assert.strictEqual(cols.length, 3);
  assert.strictEqual(cols[0].type, 'column_ref');
  assert.strictEqual(cols[0].column, 'a');
  assert.strictEqual(cols[1].type, 'binary_expr');
  assert.strictEqual(cols[1].order_by, 'desc');
  assert.strictEqual(cols[2].type, 'column_ref');
  assert.strictEqual(cols[2].column, 'b');
  assert.strictEqual(cols[2].suffix, '(10)');
});

test('CREATE INDEX prefix part sqlify keeps the prefix on the column', () => {
  const sql = parser.sqlify(parser.astify('CREATE INDEX i ON t (b(10) DESC)'));
  assert.strictEqual(sql, 'CREATE INDEX `i` ON `t` (`b`(10) DESC)');
});

test('CAST ... ARRAY functional part keeps cast type and array_suffix', () => {
  const ast = parser.astify("CREATE TABLE t (j JSON, INDEX zips ((CAST(j->'$.zips' AS UNSIGNED ARRAY))))");
  assertType(isCreate, ast);
  const part = ast.create_definitions[1].definition[0];
  assert.strictEqual(part.type, 'cast');
  assert.strictEqual(part.target[0].dataType, 'UNSIGNED');
  assert.strictEqual(part.target[0].array_suffix, true);
  assert.strictEqual(part.parentheses, true);
});

test('CHAR(12) ARRAY functional part keeps the length and array_suffix', () => {
  const ast = parser.astify("CREATE TABLE t (j JSON, KEY k ((CAST(j->'$.tags' AS CHAR(12) ARRAY)), j))");
  assertType(isCreate, ast);
  const part = ast.create_definitions[1].definition[0];
  assert.strictEqual(part.type, 'cast');
  assert.strictEqual(part.target[0].dataType, 'CHAR');
  assert.strictEqual(part.target[0].array_suffix, true);
});

test('ALTER ADD INDEX functional part is a parenthesized binary_expr', () => {
  const ast = parser.astify('ALTER TABLE t ADD INDEX k ((a + b))');
  assertType(isAlter, ast);
  const part = ast.expr[0].definition[0];
  assert.strictEqual(part.type, 'binary_expr');
  assert.strictEqual(part.operator, '+');
  assert.strictEqual(part.parentheses, true);
});

test('bare functional expression in index, primary key, unique key and create index is rejected', () => {
  assertRejected('CREATE TABLE t (a INT, b INT, INDEX (a + b))');
  assertRejected('CREATE TABLE t (a INT, b INT, PRIMARY KEY (a + b))');
  assertRejected('CREATE TABLE t (a INT, b INT, UNIQUE (a + b))');
  assertRejected('ALTER TABLE t ADD INDEX (a + b)');
  assertRejected('CREATE INDEX i ON t (a + b)');
  assertRejected('CREATE INDEX i ON t (a + 0, b)');
});

test('CREATE INDEX rejects a table or schema qualifier on a key part', () => {
  assertRejected('CREATE INDEX i ON t (t.a)');
  assertRejected('CREATE INDEX i ON t (db.t.a)');
});

test('functional key part rejects a prefix length after the parentheses', () => {
  assertRejected('CREATE INDEX i ON t ((a + b)(10))');
});
