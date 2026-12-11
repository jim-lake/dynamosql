import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isBinary, isFunction, isInterval, isCreateUser, isWindowFrameBetween, isAggrFunc } from './types.guard.ts';

const parser = new Parser();

function firstColumn(sql: string) {
  const ast = parser.astify(sql);
  assertType(isSelect, ast);
  return ast.columns[0].expr;
}

function binaryColumn(sql: string) {
  const expr = firstColumn(sql);
  assertType(isBinary, expr);
  return expr;
}

test('INTERVAL as right operand of +', () => {
  const expr = binaryColumn('SELECT NOW() + INTERVAL 1 DAY');
  assert.strictEqual(expr.operator, '+');
  assertType(isFunction, expr.left);
  assertType(isInterval, expr.right);
  assert.strictEqual(expr.right.unit, 'day');
  assert.deepStrictEqual(expr.right.expr, { type: 'number', value: 1 });
});

test('INTERVAL as right operand of -', () => {
  const expr = binaryColumn('SELECT NOW() - INTERVAL 2 HOUR');
  assert.strictEqual(expr.operator, '-');
  assertType(isInterval, expr.right);
  assert.strictEqual(expr.right.unit, 'hour');
  assert.deepStrictEqual(expr.right.expr, { type: 'number', value: 2 });
});

test('INTERVAL as left operand of +', () => {
  const expr = binaryColumn('SELECT INTERVAL 1 DAY + NOW()');
  assert.strictEqual(expr.operator, '+');
  assertType(isInterval, expr.left);
  assert.strictEqual(expr.left.unit, 'day');
  assertType(isFunction, expr.right);
});

test('parenthesized (INTERVAL 1 DAY + NOW())', () => {
  const expr = binaryColumn('SELECT (INTERVAL 1 DAY + NOW())');
  assert.strictEqual(expr.operator, '+');
  assert.strictEqual(expr.parentheses, true);
  assertType(isInterval, expr.left);
});

test('chain of + with two INTERVAL operands folds left to right', () => {
  const expr = binaryColumn('SELECT NOW() + INTERVAL 1 DAY + INTERVAL 2 HOUR');
  assert.strictEqual(expr.operator, '+');
  assertType(isInterval, expr.right);
  assert.strictEqual(expr.right.unit, 'hour');
  assertType(isBinary, expr.left);
  assertType(isInterval, expr.left.right);
  assert.strictEqual(expr.left.right.unit, 'day');
});

for (const name of ['DATE_ADD', 'DATE_SUB', 'ADDDATE', 'SUBDATE']) {
  test(`${name}(date, INTERVAL expr unit)`, () => {
    const fn = firstColumn(`SELECT ${name}(NOW(), INTERVAL 3 MONTH)`);
    assertType(isFunction, fn);
    assert.strictEqual(fn.name.name[0].value, name);
    assert.ok(fn.args);
    assert.strictEqual(fn.args.value?.length, 2);
    const iv = fn.args.value?.[1];
    assertType(isInterval, iv);
    assert.strictEqual(iv.unit, 'month');
    assert.deepStrictEqual(iv.expr, { type: 'number', value: 3 });
  });
}

test('ADDDATE(date, days) keeps a plain number argument', () => {
  const fn = firstColumn('SELECT ADDDATE(NOW(), 5)');
  assertType(isFunction, fn);
  assert.deepStrictEqual(fn.args?.value?.[1], { type: 'number', value: 5 });
});

test('window frame bounds accept INTERVAL', () => {
  const ast = parser.astify('SELECT SUM(x) OVER (ORDER BY d RANGE BETWEEN INTERVAL 1 DAY PRECEDING AND INTERVAL 2 HOUR FOLLOWING) FROM t');
  assertType(isSelect, ast);
  const agg = ast.columns[0].expr;
  assertType(isAggrFunc, agg);
  const over = agg.over;
  assert.ok(over && over.type === 'window');
  assert.ok(typeof over.as_window_specification !== 'string');
  const frame = over.as_window_specification.window_specification.window_frame_clause;
  assertType(isWindowFrameBetween, frame);
  const [start, end] = frame.right.value;
  assertType(isInterval, start);
  assert.strictEqual(start.unit, 'day');
  assert.deepStrictEqual(start.suffix, { type: 'origin', value: 'PRECEDING' });
  assertType(isInterval, end);
  assert.strictEqual(end.unit, 'hour');
  assert.deepStrictEqual(end.suffix, { type: 'origin', value: 'FOLLOWING' });
});

test('PASSWORD EXPIRE INTERVAL n DAY', () => {
  const ast = parser.astify("CREATE USER 'u'@'h' PASSWORD EXPIRE INTERVAL 90 DAY");
  assertType(isCreateUser, ast);
  const opt = ast.password_options?.[0];
  assert.strictEqual(opt?.keyword, 'password expire');
  assertType(isInterval, opt?.value);
  assert.strictEqual(opt.value.unit, 'day');
  assert.deepStrictEqual(opt.value.expr, { type: 'number', value: 90 });
});

test('INTERVAL(a, b, c) is still a function', () => {
  const fn = firstColumn('SELECT INTERVAL(5, 1, 10, 100)');
  assertType(isFunction, fn);
  assert.strictEqual(fn.name.name[0].value.toUpperCase(), 'INTERVAL');
  assert.strictEqual(fn.args?.value?.length, 4);
});

test('two leading INTERVAL operands before a non-INTERVAL operand', () => {
  const expr = binaryColumn('SELECT INTERVAL 1 DAY + INTERVAL 2 HOUR + NOW()');
  assert.strictEqual(expr.operator, '+');
  assertType(isFunction, expr.right);
  assertType(isBinary, expr.left);
  assert.strictEqual(expr.left.operator, '+');
  assertType(isInterval, expr.left.left);
  assert.strictEqual(expr.left.left.unit, 'day');
  assertType(isInterval, expr.left.right);
  assert.strictEqual(expr.left.right.unit, 'hour');
});

test('three leading INTERVAL operands before a non-INTERVAL operand', () => {
  const expr = binaryColumn('SELECT INTERVAL 1 DAY + INTERVAL 2 HOUR + INTERVAL 3 MINUTE + NOW()');
  assertType(isFunction, expr.right);
  assertType(isBinary, expr.left);
  assertType(isInterval, expr.left.right);
  assert.strictEqual(expr.left.right.unit, 'minute');
  assertType(isBinary, expr.left.left);
  assertType(isInterval, expr.left.left.left);
  assert.strictEqual(expr.left.left.left.unit, 'day');
  assertType(isInterval, expr.left.left.right);
  assert.strictEqual(expr.left.left.right.unit, 'hour');
});

test('leading INTERVAL run followed by - INTERVAL keeps the final operator', () => {
  const expr = binaryColumn('SELECT INTERVAL 1 DAY + INTERVAL 1 DAY + NOW() - INTERVAL 1 HOUR');
  assert.strictEqual(expr.operator, '-');
  assertType(isInterval, expr.right);
  assert.strictEqual(expr.right.unit, 'hour');
  assertType(isBinary, expr.left);
  assert.strictEqual(expr.left.operator, '+');
  assertType(isFunction, expr.left.right);
});

test('leading INTERVAL, non-INTERVAL, then - INTERVAL', () => {
  const expr = binaryColumn('SELECT INTERVAL 1 DAY + NOW() - INTERVAL 1 DAY');
  assert.strictEqual(expr.operator, '-');
  assertType(isInterval, expr.right);
  assertType(isBinary, expr.left);
  assert.strictEqual(expr.left.operator, '+');
  assertType(isInterval, expr.left.left);
});

for (const sql of [
  'SELECT INTERVAL 1 DAY - INTERVAL 1 DAY + NOW()',
  'SELECT INTERVAL 1 DAY + INTERVAL 1 DAY - NOW()',
  'SELECT INTERVAL 1 DAY + INTERVAL 1 DAY',
]) {
  test(`rejects ${sql}`, () => {
    assert.throws(() => parser.astify(sql));
  });
}

test('unary minus on a leading INTERVAL', () => {
  const expr = binaryColumn('SELECT -INTERVAL 1 DAY + NOW()');
  assert.strictEqual(expr.operator, '+');
  assertType(isFunction, expr.right);
  const left = expr.left;
  assert.ok(left && !Array.isArray(left) && left.type === 'unary_expr');
  assert.strictEqual(left.operator, '-');
  assertType(isInterval, left.expr);
  assert.strictEqual(left.expr.unit, 'day');
  assert.deepStrictEqual(left.expr.expr, { type: 'number', value: 1 });
});

for (const op of ['+', '~', '!']) {
  test(`unary ${op} on a leading INTERVAL`, () => {
    const expr = binaryColumn(`SELECT ${op}INTERVAL 1 DAY + NOW()`);
    const left = expr.left;
    assert.ok(left && !Array.isArray(left) && left.type === 'unary_expr');
    assert.strictEqual(left.operator, op);
    assertType(isInterval, left.expr);
  });
}

test('doubled unary minus on a leading INTERVAL nests two unary nodes', () => {
  const expr = binaryColumn('SELECT - -INTERVAL 1 DAY + NOW()');
  const outer = expr.left;
  assert.ok(outer && !Array.isArray(outer) && outer.type === 'unary_expr');
  assert.strictEqual(outer.operator, '-');
  const inner = outer.expr;
  assert.ok(inner.type === 'unary_expr');
  assert.strictEqual(inner.operator, '-');
  assertType(isInterval, inner.expr);
});

test('unary minus INTERVAL followed by an INTERVAL run then a non-INTERVAL', () => {
  const expr = binaryColumn('SELECT -INTERVAL 1 DAY + INTERVAL 1 DAY + NOW()');
  assertType(isFunction, expr.right);
  assertType(isBinary, expr.left);
  assertType(isInterval, expr.left.right);
});

for (const sql of [
  'SELECT -INTERVAL 1 DAY',
  'SELECT NOW() + -INTERVAL 1 DAY',
  'SELECT NOW() - -INTERVAL 1 DAY',
  'SELECT -INTERVAL 1 DAY - NOW()',
  'SELECT -INTERVAL 1 DAY * 2',
  'SELECT ABS(-INTERVAL 1 DAY)',
]) {
  test(`rejects ${sql}`, () => {
    assert.throws(() => parser.astify(sql));
  });
}
