import { test } from 'node:test';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isUnary, isBinary } from './types.guard.ts';

const parser = new Parser();
const mysql = { database: 'mysql' };

test('BINARY string is a unary BINARY expression', () => {
  const ast = parser.astify("SELECT BINARY 'a'", mysql);
  assertType(isSelect, ast);
  assertType(isUnary, ast.columns[0].expr);
  if (ast.columns[0].expr.operator !== 'BINARY') throw new Error('expected BINARY operator');
});

test('BINARY number and NULL are unary BINARY expressions', () => {
  for (const sql of ['SELECT BINARY 123', 'SELECT BINARY NULL']) {
    const ast = parser.astify(sql, mysql);
    assertType(isSelect, ast);
    assertType(isUnary, ast.columns[0].expr);
  }
});

test('BINARY on the left of a comparison is a binary expression over a unary operand', () => {
  const ast = parser.astify("SELECT BINARY 'a' = 'A'", mysql);
  assertType(isSelect, ast);
  assertType(isBinary, ast.columns[0].expr);
  assertType(isUnary, ast.columns[0].expr.left);
});
