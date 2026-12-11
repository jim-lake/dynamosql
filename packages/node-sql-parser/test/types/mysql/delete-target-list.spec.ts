import { test } from 'node:test';
import assert from 'node:assert';
import { Parser } from './parser-loader.mjs';

const parser = new Parser();

function tableListOf(sql: string) {
  return parser.parse(sql).tableList;
}

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('every name in the DELETE target list is a delete target, joined or not', () => {
  const list = tableListOf('DELETE a, b FROM a JOIN b ON a.id = b.aid WHERE a.id = 1');
  assert.ok(list.includes('delete::null::a'));
  assert.ok(list.includes('delete::null::b'));
  assert.ok(!list.includes('select::null::a'));
  assert.ok(!list.includes('select::null::b'));
});

test('a joined table not in the target list stays select', () => {
  const list = tableListOf('DELETE a FROM a JOIN b ON a.id = b.aid WHERE a.id = 1');
  assert.ok(list.includes('delete::null::a'));
  assert.ok(list.includes('select::null::b'));
  assert.ok(!list.includes('delete::null::b'));
});

test('a target written as the alias of a FROM table is a delete target', () => {
  // MySQL requires the target list to use the alias, so a target "a x" is a syntax error.
  const list = tableListOf('DELETE x, b FROM a x JOIN b ON x.id = b.aid WHERE x.id = 1');
  assert.ok(list.includes('delete::null::a'));
  assert.ok(list.includes('delete::null::b'));
});

test('USING tables are select and a delete target stays delete only', () => {
  const list = tableListOf('DELETE FROM a USING a, b WHERE a.id = b.aid');
  assert.ok(list.includes('delete::null::a'));
  assert.ok(list.includes('select::null::b'));
  assert.ok(!list.includes('select::null::a'));
});

test('single-table DELETE records only the one table as delete', () => {
  assert.deepStrictEqual(tableListOf('DELETE FROM a WHERE id = 1'), ['delete::null::a']);
});

test('single-table DELETE rejects comma lists, joins and index hints', () => {
  assertRejected('DELETE FROM a, b WHERE a.id = b.id');
  assertRejected('DELETE FROM users u JOIN orders o ON u.id = o.user_id WHERE u.id = 1');
  assertRejected('DELETE FROM a USE INDEX (ia) WHERE id = 1');
  assertRejected('DELETE FROM a PARTITION (p0) JOIN b ON a.id = b.aid');
});

test('USING targets reject aliases and partitions', () => {
  assertRejected('DELETE FROM a x USING a x WHERE x.id = 1');
  assertRejected('DELETE FROM a PARTITION (p0) USING a WHERE id = 1');
});

test('USING with a join keeps the joined table select and both targets delete', () => {
  const list = tableListOf('DELETE FROM a, b USING a JOIN b ON a.id = b.aid WHERE a.id = 1');
  assert.ok(list.includes('delete::null::a'));
  assert.ok(list.includes('delete::null::b'));
});

test('LEFT and RIGHT joins need an ON clause in DELETE', () => {
  assertRejected('DELETE a FROM a LEFT JOIN b WHERE a.id = 1');
  assertRejected('DELETE a FROM a RIGHT JOIN b WHERE a.id = 1');
});
