import { test } from 'node:test';
import assert from 'node:assert';
import { Parser } from './parser-loader.mjs';

const parser = new Parser();

function roundTrip(sql: string): string {
  return parser.sqlify(parser.astify(sql));
}

test('SET PASSWORD sqlify writes the statement back', () => {
  assert.strictEqual(roundTrip("SET PASSWORD = 'x'"), "SET PASSWORD = 'x'");
  assert.strictEqual(roundTrip("SET PASSWORD FOR 'u'@'h' = 'x'"), "SET PASSWORD FOR 'u'@'h' = 'x'");
  assert.strictEqual(roundTrip("SET PASSWORD FOR 'u'@'h' TO RANDOM"), "SET PASSWORD FOR 'u'@'h' TO RANDOM");
  assert.strictEqual(roundTrip("SET PASSWORD = 'x' REPLACE 'y'"), "SET PASSWORD = 'x' REPLACE 'y'");
  assert.strictEqual(roundTrip("SET PASSWORD = 'x' RETAIN CURRENT PASSWORD"), "SET PASSWORD = 'x' RETAIN CURRENT PASSWORD");
  assert.strictEqual(roundTrip("SET PASSWORD FOR CURRENT_USER() = 'x'"), "SET PASSWORD FOR CURRENT_USER() = 'x'");
});
