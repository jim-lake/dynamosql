import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import { isSelect, isDelete, isUpdate, isFrom } from './types.guard.ts';

const parser = new Parser();

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('SELECT FROM table PARTITION sets partition on the table entry', () => {
  const ast = parser.astify('SELECT * FROM users PARTITION (p0)');
  assertType(isSelect, ast);
  assert.strictEqual(ast.from.length, 1);
  assertType(isFrom, ast.from[0]);
  assert.deepStrictEqual(ast.from[0].partition, ['p0']);
  assert.strictEqual(ast.from[0].table, 'users');
  assert.strictEqual(ast.from[0].as, null);
});

test('SELECT FROM table PARTITION with several names keeps source order', () => {
  const ast = parser.astify('SELECT id FROM users PARTITION (p1, p0) WHERE id > 0');
  assertType(isSelect, ast);
  assert.deepStrictEqual(ast.from[0].partition, ['p1', 'p0']);
});

test('PARTITION with alias, with and without AS', () => {
  const withAs = parser.astify('SELECT * FROM users PARTITION (p0) AS u');
  assertType(isSelect, withAs);
  assert.deepStrictEqual(withAs.from[0].partition, ['p0']);
  assert.strictEqual(withAs.from[0].as, 'u');
  const withoutAs = parser.astify('SELECT * FROM users PARTITION (p0) u');
  assertType(isSelect, withoutAs);
  assert.deepStrictEqual(withoutAs.from[0].partition, ['p0']);
  assert.strictEqual(withoutAs.from[0].as, 'u');
});

test('PARTITION before index hints keeps both on the table entry', () => {
  const ast = parser.astify('SELECT * FROM users PARTITION (p1) AS u IGNORE INDEX (PRIMARY) WHERE u.id = 12');
  assertType(isSelect, ast);
  const ref = ast.from[0];
  assert.deepStrictEqual(ref.partition, ['p1']);
  assert.strictEqual(ref.as, 'u');
  assert.strictEqual(ref.index_hints[0].action, 'IGNORE');
  assert.deepStrictEqual(ref.index_hints[0].indexes, ['PRIMARY']);
});

test('Table without a partition clause has no partition property', () => {
  const ast = parser.astify('SELECT * FROM users');
  assertType(isSelect, ast);
  assert.strictEqual('partition' in ast.from[0], false);
});

test('Partition is on the joined table, not the leading table', () => {
  const ast = parser.astify('SELECT * FROM orders JOIN users PARTITION (p0, p1) AS u ON u.id = orders.user_id');
  assertType(isSelect, ast);
  assert.strictEqual('partition' in ast.from[0], false);
  const joined = ast.from[1];
  assertType(isFrom, joined);
  assert.strictEqual(joined.join, 'INNER JOIN');
  assert.deepStrictEqual(joined.partition, ['p0', 'p1']);
  assert.strictEqual(joined.as, 'u');
});

test('Partition on the leading table of a join', () => {
  const ast = parser.astify('SELECT * FROM users PARTITION (p0) JOIN orders ON orders.user_id = users.id');
  assertType(isSelect, ast);
  assert.deepStrictEqual(ast.from[0].partition, ['p0']);
  assert.strictEqual(ast.from[1].join, 'INNER JOIN');
  assert.strictEqual('partition' in ast.from[1], false);
});

test('Each join keyword keeps the partition on its table', () => {
  const cases: Array<[string, string]> = [
    ['LEFT JOIN', 'SELECT * FROM orders LEFT JOIN users PARTITION (p0) u ON u.id = orders.user_id'],
    ['LEFT JOIN', 'SELECT * FROM orders LEFT OUTER JOIN users PARTITION (p0) ON users.id = orders.user_id'],
    ['RIGHT JOIN', 'SELECT * FROM orders RIGHT JOIN users PARTITION (p1) ON users.id = orders.user_id'],
    ['CROSS JOIN', 'SELECT * FROM orders CROSS JOIN users PARTITION (p0)'],
    ['NATURAL JOIN', 'SELECT * FROM orders NATURAL JOIN users PARTITION (p0)'],
    ['STRAIGHT_JOIN', 'SELECT * FROM orders STRAIGHT_JOIN users PARTITION (p0) ON users.id = orders.user_id'],
  ];
  for (const [join, sql] of cases) {
    const ast = parser.astify(sql);
    assertType(isSelect, ast);
    assert.strictEqual(ast.from[1].join, join, sql);
    assert.ok(Array.isArray(ast.from[1].partition), sql);
    assert.ok(ast.from[1].partition.length >= 1, sql);
  }
});

test('Comma join keeps the partition on the table after the comma', () => {
  const ast = parser.astify('SELECT * FROM orders, users PARTITION (p0) AS u WHERE u.id = orders.user_id');
  assertType(isSelect, ast);
  assert.strictEqual('partition' in ast.from[0], false);
  assert.strictEqual(ast.from[1].table, 'users');
  assert.deepStrictEqual(ast.from[1].partition, ['p0']);
  assert.strictEqual(ast.from[1].as, 'u');
});

test('Parenthesized partitioned table keeps the partition', () => {
  const ast = parser.astify('SELECT * FROM (users PARTITION (p0))');
  assertType(isSelect, ast);
  assert.deepStrictEqual(ast.from.expr[0].partition, ['p0']);
});

test('DELETE FROM table PARTITION', () => {
  const ast = parser.astify('DELETE FROM users PARTITION (p0, p1) WHERE id = 99');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.from[0].partition, ['p0', 'p1']);
});

test('Multi-table DELETE keeps the partition on the FROM table', () => {
  const ast = parser.astify('DELETE users FROM users PARTITION (p0) AS users WHERE users.id = 99');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.from[0].partition, ['p0']);
  assert.strictEqual(ast.from[0].as, 'users');
});

test('UPDATE table PARTITION with and without AS', () => {
  const withAs = parser.astify(`UPDATE users PARTITION (p0) AS u SET u.status = 'x' WHERE u.id = 99`);
  assertType(isUpdate, withAs);
  assert.deepStrictEqual(withAs.table[0].partition, ['p0']);
  assert.strictEqual(withAs.table[0].as, 'u');
  const withoutAs = parser.astify(`UPDATE users PARTITION (p0, p1) SET status = 'x' WHERE id = 99`);
  assertType(isUpdate, withoutAs);
  assert.deepStrictEqual(withoutAs.table[0].partition, ['p0', 'p1']);
});

test('PARTITION sqlify output contains the clause and re-parses', () => {
  const sqls = [
    'SELECT * FROM users PARTITION (p0)',
    'SELECT * FROM users PARTITION (p0, p1) AS u WHERE u.id = 1',
    'SELECT * FROM orders JOIN users PARTITION (p0) AS u ON u.id = orders.user_id',
    'DELETE FROM users PARTITION (p0) WHERE id = 1',
    'UPDATE users PARTITION (p0) SET status = \'x\' WHERE id = 1',
  ];
  for (const sql of sqls) {
    const ast = parser.astify(sql);
    const out = parser.sqlify(ast);
    assert.ok(/PARTITION \(`p0`/.test(out), out);
    const reparsed = parser.astify(out);
    assert.strictEqual(parser.sqlify(reparsed), out, sql);
  }
});

test('Rejected PARTITION forms match MySQL 8.4', () => {
  assertRejected('SELECT * FROM (b PARTITION (p0)) x');
  assertRejected('SELECT * FROM users AS u PARTITION (p0)');
  assertRejected('SELECT * FROM users u PARTITION (p0)');
  assertRejected('SELECT * FROM users USE INDEX (PRIMARY) PARTITION (p0)');
  assertRejected('SELECT * FROM users PARTITION ()');
  assertRejected('SELECT * FROM users PARTITION p0');
  assertRejected(`UPDATE users AS u PARTITION (p0) SET u.status = 'x' WHERE u.id = 1`);
  assertRejected('DELETE users FROM users AS u PARTITION (p0) WHERE u.id = 1');
  assertRejected(`INSERT INTO users AS u PARTITION (p0) (id, name) VALUES (3, 'c')`);
});

test('Single-table DELETE accepts alias before PARTITION, with and without AS', () => {
  const withoutAs = parser.astify('DELETE FROM users x PARTITION (p0) WHERE x.id = 99');
  assertType(isDelete, withoutAs);
  const ref = withoutAs.from[0];
  assert.strictEqual(ref.table, 'users');
  assert.strictEqual(ref.as, 'x');
  assert.deepStrictEqual(ref.partition, ['p0']);
  const withAs = parser.astify('DELETE FROM users AS x PARTITION (p0) WHERE x.id = 99');
  assertType(isDelete, withAs);
  assert.strictEqual(withAs.from[0].as, 'x');
  assert.deepStrictEqual(withAs.from[0].partition, ['p0']);
});

test('Single-table DELETE with alias keeps partition names and modifiers', () => {
  const ast = parser.astify('DELETE LOW_PRIORITY QUICK IGNORE FROM users x PARTITION (p0, p1) WHERE x.id = 99 ORDER BY x.id LIMIT 1');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.priority, ['low_priority', 'quick']);
  assert.strictEqual(ast.ignore, 'ignore');
  assert.deepStrictEqual(ast.from[0].partition, ['p0', 'p1']);
  assert.strictEqual(ast.from[0].as, 'x');
  assert.strictEqual(ast.limit.value[0].value, 1);
});

test('Single-table DELETE without alias keeps partition and no alias', () => {
  const ast = parser.astify('DELETE FROM users PARTITION (p0) WHERE id = 99');
  assertType(isDelete, ast);
  assert.deepStrictEqual(ast.from[0].partition, ['p0']);
  assert.strictEqual(ast.from[0].as, null);
});

test('Single-table DELETE alias before PARTITION sqlify keeps MySQL order and re-parses', () => {
  const sqls = [
    'DELETE FROM users x PARTITION (p0) WHERE x.id = 99',
    'DELETE FROM users AS x PARTITION (p0, p1) WHERE x.id = 99 ORDER BY x.id LIMIT 1',
  ];
  for (const sql of sqls) {
    const out = parser.sqlify(parser.astify(sql));
    assert.ok(/`x` PARTITION \(/.test(out), out);
    assert.strictEqual(parser.sqlify(parser.astify(out)), out, sql);
  }
});

test('Single-table DELETE with PARTITION before alias is rejected', () => {
  assertRejected('DELETE FROM users PARTITION (p0) AS x WHERE x.id = 99');
  assertRejected('DELETE FROM users PARTITION (p0) x WHERE x.id = 99');
  assertRejected('DELETE FROM users PARTITION (p0) AS x ORDER BY x.id LIMIT 1');
});

test('Single-table DELETE rejects alias plus PARTITION followed by a list or join', () => {
  assertRejected('DELETE FROM users x PARTITION (p0) USING orders WHERE x.id = 99');
  assertRejected('DELETE FROM users x PARTITION (p0) JOIN orders ON x.id = orders.user_id WHERE x.id = 99');
  assertRejected('DELETE FROM users x PARTITION (p0), orders WHERE x.id = 99');
});
