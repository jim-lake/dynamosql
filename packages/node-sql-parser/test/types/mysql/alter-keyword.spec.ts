import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isAlter, isAlterUser } from './types.guard.ts';
import type { Alter, AlterUser } from '../../../types/mysql.d.ts';

const parser = new Parser();

function parseAlter(sql: string): Alter {
  const ast = parser.astify(sql);
  assertType(isAlter, ast);
  assert.ok(isAlter(ast));
  return ast;
}

function parseAlterUser(sql: string): AlterUser {
  const ast = parser.astify(sql);
  assertType(isAlterUser, ast);
  assert.ok(isAlterUser(ast));
  return ast;
}

// Compiles only if `keyword` discriminates Alter from AlterUser. The default
// branch forces every case to be handled.
function describeAlter(ast: Alter | AlterUser): string {
  switch (ast.keyword) {
    case 'table':
      assert.strictEqual(ast.table[0].table, 'users');
      return `table:${ast.expr.length}`;
    case 'user':
      return `user:${ast.user.length}`;
    default: {
      const unreachable: never = ast;
      return unreachable;
    }
  }
}

test('ALTER TABLE emits type alter and keyword table', () => {
  const ast = parseAlter('ALTER TABLE users ADD COLUMN email VARCHAR(255)');
  assert.strictEqual(ast.type, 'alter');
  assert.strictEqual(ast.keyword, 'table');
  assert.strictEqual(isAlterUser(ast), false);
});

test('ALTER TABLE DROP COLUMN emits keyword table', () => {
  const ast = parseAlter('ALTER TABLE users DROP COLUMN email');
  assert.strictEqual(ast.keyword, 'table');
  const [expr] = ast.expr;
  assert.ok('action' in expr);
  assert.strictEqual(expr.action, 'drop');
});

test('ALTER TABLE RENAME TO emits keyword table', () => {
  const ast = parseAlter('ALTER TABLE users RENAME TO customers');
  assert.strictEqual(ast.keyword, 'table');
  assert.strictEqual(ast.table[0].table, 'users');
});

test('ALTER TABLE table options emit keyword table on the statement', () => {
  const ast = parseAlter('ALTER TABLE t ENGINE = InnoDB AUTO_INCREMENT = 10');
  assert.strictEqual(ast.keyword, 'table');
  assert.strictEqual(ast.expr.length, 2);
  // Table option items keep their option name in `keyword`; they are AlterExpr, not the statement.
  const [engine, autoIncrement] = ast.expr;
  assert.ok('keyword' in engine);
  assert.ok('keyword' in autoIncrement);
  assert.strictEqual(engine.keyword, 'engine');
  assert.strictEqual(autoIncrement.keyword, 'auto_increment');
});

test('ALTER USER emits keyword user and passes isAlterUser', () => {
  const ast = parseAlterUser('ALTER USER u1@localhost IDENTIFIED BY \'x\'');
  assert.strictEqual(ast.type, 'alter');
  assert.strictEqual(ast.keyword, 'user');
  assert.strictEqual(isAlter(ast), false);
});

test('describeAlter narrows Alter and AlterUser by keyword', () => {
  assert.strictEqual(describeAlter(parseAlter('ALTER TABLE users ADD COLUMN email VARCHAR(255)')), 'table:1');
  assert.strictEqual(describeAlter(parseAlterUser('ALTER USER u1@localhost IDENTIFIED BY \'x\'')), 'user:1');
});

test('sqlify round trip of ALTER TABLE is unchanged', () => {
  const sql = 'ALTER TABLE users ADD COLUMN email VARCHAR(255)';
  const ast = parseAlter(sql);
  assert.strictEqual(parser.sqlify(ast, { database: 'mysql' }), 'ALTER TABLE `users` ADD COLUMN `email` VARCHAR(255)');
});
