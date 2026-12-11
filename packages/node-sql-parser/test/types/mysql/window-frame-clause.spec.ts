import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isAggrFunc, isFunction, isWindowSpec, isWindowFrameClause, isBinary, isWindowFrameBetween } from './types.guard.ts';

const parser = new Parser();

const windowSpec = (ast: any) => ast.columns[0].expr.over.as_window_specification.window_specification;

test('AggrFunc.over - window with ROWS frame', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o ROWS 2 PRECEDING) FROM t');
  assertType(isSelect, ast);
  assertType(isAggrFunc, ast.columns[0].expr);
  assertType(isWindowSpec, windowSpec(ast));
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - ROWS BETWEEN n FOLLOWING AND UNBOUNDED FOLLOWING', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o ROWS BETWEEN 2 FOLLOWING AND UNBOUNDED FOLLOWING) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - ROWS UNBOUNDED PRECEDING', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o ROWS UNBOUNDED PRECEDING) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - ROWS CURRENT ROW', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o ROWS CURRENT ROW) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - ROWS BETWEEN ... AND ... is a binary_expr', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
  assertType(isBinary, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - ROWS BETWEEN n PRECEDING AND n FOLLOWING', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o ROWS BETWEEN 2 PRECEDING AND 1 FOLLOWING) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - null without a frame', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o) FROM t');
  assertType(isWindowSpec, windowSpec(ast));
  assertType(isAggrFunc, ast.columns[0].expr);
});

test('Function.over - window on a non-aggregate function', () => {
  const ast = parser.astify('SELECT ROW_NUMBER() OVER (ORDER BY o ROWS 2 PRECEDING) FROM t');
  assertType(isSelect, ast);
  assertType(isFunction, ast.columns[0].expr);
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - RANGE n PRECEDING', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o RANGE 2 PRECEDING) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
  assert.equal(windowSpec(ast).window_frame_clause.type, 'range');
});

test('WindowSpec.window_frame_clause - RANGE CURRENT ROW', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o RANGE CURRENT ROW) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
  assertType(isBinary, windowSpec(ast).window_frame_clause);
});

test('WindowSpec.window_frame_clause - RANGE INTERVAL n unit PRECEDING', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o RANGE INTERVAL 1 DAY PRECEDING) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
  assert.equal(windowSpec(ast).window_frame_clause.expr.type, 'interval');
});

test('WindowSpec.window_frame_clause - RANGE BETWEEN INTERVAL ... AND INTERVAL ...', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY o RANGE BETWEEN INTERVAL 1 DAY PRECEDING AND INTERVAL 2 HOUR FOLLOWING) FROM t');
  assertType(isWindowFrameClause, windowSpec(ast).window_frame_clause);
  assertType(isWindowFrameBetween, windowSpec(ast).window_frame_clause);
});
