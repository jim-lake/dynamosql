import { test } from 'node:test';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import assert from 'node:assert';
import { isDelete, isFrom, isBinary, isUnary, isFunction } from './types.guard.ts';

const parser = new Parser();

test('Delete.from as Array<From>', () => {
  const ast = parser.astify('DELETE FROM users');
  assertType(isDelete, ast);
  assertType(isFrom, ast.from[0]);
});

test('Delete.where as Binary', () => {
  const ast = parser.astify('DELETE FROM users WHERE id = 1');
  assertType(isDelete, ast);
  assertType(isBinary, ast.where);
});

test('Delete.where as Unary', () => {
  const ast = parser.astify('DELETE FROM users WHERE NOT active');
  assertType(isDelete, ast);
  assertType(isUnary, ast.where);
});

test('Delete.where as Function', () => {
  const ast = parser.astify('DELETE FROM users WHERE ISNULL(deleted_at)');
  assertType(isDelete, ast);
  assertType(isFunction, ast.where);
});

test('DELETE QUICK puts quick in priority and leaves the quick field null', () => {
  const ast = parser.astify('DELETE QUICK FROM users WHERE id = 1');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.priority, ['quick']);
  assert.strictEqual(ast.quick, null);
});

test('DELETE LOW_PRIORITY QUICK IGNORE keeps both modifiers in priority order', () => {
  const ast = parser.astify('DELETE LOW_PRIORITY QUICK IGNORE FROM users WHERE id = 1');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.priority, ['low_priority', 'quick']);
  assert.strictEqual(ast.quick, null);
  assert.strictEqual(ast.ignore, 'ignore');
});

test('multi-table DELETE QUICK keeps quick null and the target table list', () => {
  const ast = parser.astify('DELETE QUICK users FROM users JOIN orders ON users.id = orders.user_id');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.priority, ['quick']);
  assert.strictEqual(ast.quick, null);
  assert.deepStrictEqual(ast.table, [{ db: null, table: 'users', as: null }]);
});
