import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isCreate, isCreateColumnDefinition } from './types.guard.ts';

const parser = new Parser();

function suffixOf(type: string): string[] | undefined {
  const ast = parser.astify(`CREATE TABLE t (c ${type})`);
  assertType(isCreate, ast);
  const col = ast.create_definitions[0];
  assertType(isCreateColumnDefinition, col);
  return (col.definition as { suffix?: string[] }).suffix;
}

test('ZEROFILL before UNSIGNED is normalized to the UNSIGNED ZEROFILL order', () => {
  assert.deepStrictEqual(suffixOf('INT ZEROFILL UNSIGNED'), ['UNSIGNED', 'ZEROFILL']);
  assert.deepStrictEqual(suffixOf('INT(5) ZEROFILL UNSIGNED'), ['UNSIGNED', 'ZEROFILL']);
  assert.deepStrictEqual(suffixOf('DECIMAL(10,2) ZEROFILL UNSIGNED'), ['UNSIGNED', 'ZEROFILL']);
  assert.deepStrictEqual(suffixOf('MEDIUMINT ZEROFILL UNSIGNED'), ['UNSIGNED', 'ZEROFILL']);
  assert.deepStrictEqual(suffixOf('YEAR(4) ZEROFILL UNSIGNED'), ['UNSIGNED', 'ZEROFILL']);
});

test('ZEROFILL before SIGNED is normalized to the SIGNED ZEROFILL order', () => {
  assert.deepStrictEqual(suffixOf('INT ZEROFILL SIGNED'), ['SIGNED', 'ZEROFILL']);
  assert.deepStrictEqual(suffixOf('YEAR ZEROFILL SIGNED'), ['SIGNED', 'ZEROFILL']);
});

test('the existing suffix orders keep their AST', () => {
  assert.deepStrictEqual(suffixOf('INT UNSIGNED ZEROFILL'), ['UNSIGNED', 'ZEROFILL']);
  assert.deepStrictEqual(suffixOf('INT ZEROFILL'), ['ZEROFILL']);
  assert.deepStrictEqual(suffixOf('INT UNSIGNED'), ['UNSIGNED']);
  assert.deepStrictEqual(suffixOf('YEAR(4) UNSIGNED ZEROFILL'), ['UNSIGNED', 'ZEROFILL']);
});

test('sqlify writes the UNSIGNED ZEROFILL order', () => {
  const sql = parser.sqlify(parser.astify('CREATE TABLE t (c INT ZEROFILL UNSIGNED)'));
  assert.strictEqual(sql, 'CREATE TABLE `t` (`c` INT UNSIGNED ZEROFILL)');
});

test('BIT with attributes is rejected', () => {
  assert.throws(() => parser.astify('CREATE TABLE t (c BIT ZEROFILL UNSIGNED)'));
});
