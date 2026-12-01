import { test } from 'node:test';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isFunction, isBinary } from './types.guard.ts';

const parser = new Parser();

test('Select._open_parens and _close_parens for nested parenthesized union on the left', () => {
  const ast = parser.astify('(SELECT 1 UNION SELECT 2) UNION SELECT 3');
  assertType(isSelect, ast);
  assertType((x: any) => x._open_parens === 1 && x.set_op === 'union', ast);
  assertType(isSelect, ast._next);
  assertType((x: any) => x._next._close_parens === 1, ast);
});

test('Select.columns[0].expr as function for bare LOCALTIME', () => {
  const ast = parser.astify('SELECT LOCALTIME');
  assertType(isSelect, ast);
  assertType(isFunction, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.name.name[0].value === 'LOCALTIME', ast);
});

test('Select.columns[0].expr as function for bare LOCALTIMESTAMP', () => {
  const ast = parser.astify('SELECT LOCALTIMESTAMP');
  assertType(isSelect, ast);
  assertType(isFunction, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.name.name[0].value === 'LOCALTIMESTAMP', ast);
});

test('Select.columns[0].expr as function for bare CURRENT_USER', () => {
  const ast = parser.astify('SELECT CURRENT_USER');
  assertType(isSelect, ast);
  assertType(isFunction, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.name.name[0].value === 'CURRENT_USER', ast);
});

test('Select.columns[0].expr as function with FROM separator for SUBSTRING(str FROM pos)', () => {
  const ast = parser.astify("SELECT SUBSTRING('abc' FROM 2)");
  assertType(isSelect, ast);
  assertType(isFunction, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.args.value.length === 2, ast);
  assertType((x: any) => x.columns[0].expr.separator === ' FROM ', ast);
});

test('Select.columns[0].expr as function with args for SUBSTRING(str FROM pos FOR len)', () => {
  const ast = parser.astify("SELECT SUBSTRING('abc' FROM 2 FOR 1)");
  assertType(isSelect, ast);
  assertType(isFunction, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.args.value.length === 3, ast);
});

test('Select.columns[0].expr as binary IS with origin UNKNOWN right side', () => {
  const ast = parser.astify('SELECT a IS UNKNOWN FROM t');
  assertType(isSelect, ast);
  assertType(isBinary, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.operator === 'IS' && x.columns[0].expr.right.type === 'origin' && x.columns[0].expr.right.value === 'UNKNOWN', ast);
});

test('Select.columns[0].expr as binary IS NOT with origin UNKNOWN right side', () => {
  const ast = parser.astify('SELECT a IS NOT UNKNOWN FROM t');
  assertType(isSelect, ast);
  assertType(isBinary, ast.columns[0].expr);
  assertType((x: any) => x.columns[0].expr.operator === 'IS NOT' && x.columns[0].expr.right.type === 'origin' && x.columns[0].expr.right.value === 'UNKNOWN', ast);
});
