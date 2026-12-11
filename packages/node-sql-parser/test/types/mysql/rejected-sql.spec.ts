import { test } from 'node:test';
import assert from 'node:assert';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Parser } from './parser-loader.mjs';

const parser = new Parser();

const rejectedDir = join(__dirname, 'rejected');

// Same split as readSqlFile in all-sql-test.spec.ts.
function splitSqlFile(path: string): string[] {
  const content = readFileSync(path, 'utf8');
  return content.split(';\n').filter(s => s.trim().length > 0);
}

const files = readdirSync(rejectedDir).filter(f => f.endsWith('.sql')).sort();

test('rejected/ directory is not empty', () => {
  assert.ok(files.length > 0, 'no .sql files in rejected/');
  let total = 0;
  for (const file of files) {
    total += splitSqlFile(join(rejectedDir, file)).length;
  }
  assert.ok(total > 0, 'rejected/ holds no statements');
});

for (const file of files) {
  const statements = splitSqlFile(join(rejectedDir, file));
  statements.forEach((sql, index) => {
    test(`rejected/${file} #${index}: MySQL rejects with a syntax error`, () => {
      let parsed = false;
      try {
        parser.astify(sql, { database: 'mysql' });
        parsed = true;
      } catch (e) {
        // expected: the parser must reject this statement
      }
      assert.ok(!parsed, `parsed but MySQL rejects: ${sql}`);
    });
  });
}
