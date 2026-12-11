import assert from 'node:assert';
import { test } from 'node:test';
import { Parser } from './parser-loader.mjs';
import { assertType } from './assert-type';
import { isAlter, isCreate, isCreateColumnDefinition, isCreateConstraintForeign } from './types.guard.ts';

const parser = new Parser();

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('column CHARACTER SET keeps the charset name and symbol is null', () => {
  const ast = parser.astify('CREATE TABLE t (name VARCHAR(50) CHARACTER SET utf8mb4)');
  assertType(isCreate, ast);
  assertType(isCreateColumnDefinition, ast.create_definitions[0]);
  const col = ast.create_definitions[0];
  assert.strictEqual(col.character_set?.type, 'CHARACTER SET');
  assert.strictEqual(col.character_set?.symbol, null);
});

test('column CHARACTER SET and COLLATE reject the = form', () => {
  assertRejected('CREATE TABLE t (name VARCHAR(50) CHARACTER SET = utf8mb4)');
  assertRejected('CREATE TABLE t (name VARCHAR(50) COLLATE = utf8mb4_bin)');
  assertRejected('CREATE TABLE t (name VARCHAR(50) CHARACTER SET utf8mb4 COLLATE = utf8mb4_bin)');
  assertRejected('ALTER TABLE t ADD COLUMN name VARCHAR(50) CHARACTER SET = utf8mb4');
  assertRejected('ALTER TABLE t MODIFY COLUMN name VARCHAR(50) COLLATE = utf8mb4_bin');
});

test('table-level DEFAULT CHARSET and COLLATE keep the = form', () => {
  const ast = parser.astify('CREATE TABLE t (a INT) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_bin');
  assertType(isCreate, ast);
  const text = JSON.stringify(ast);
  assert.ok(text.includes('utf8mb4'));
  assert.ok(text.includes('utf8mb4_bin'));
});

test('FK ON DELETE and ON UPDATE keep the five valid actions as lowercase origin values', () => {
  const ast = parser.astify('CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE NO ACTION)');
  assertType(isCreate, ast);
  const def = ast.create_definitions[1];
  assertType(isCreateConstraintForeign, def);
  const actions = def.reference_definition?.on_action ?? [];
  assert.strictEqual(actions.length, 2);
  assert.strictEqual(actions[0].type, 'on delete');
  assert.deepStrictEqual(actions[0].value, { type: 'origin', value: 'set null' });
  assert.strictEqual(actions[1].type, 'on update');
  assert.deepStrictEqual(actions[1].value, { type: 'origin', value: 'no action' });
});

test('FK action CASCADE, RESTRICT and SET DEFAULT are emitted as origin values', () => {
  const ast = parser.astify('CREATE TABLE orders (user_id INT REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT)');
  assertType(isCreate, ast);
  const ref = ast.create_definitions[0].reference_definition;
  assert.deepStrictEqual(ref?.on_action[0].value, { type: 'origin', value: 'cascade' });
  assert.deepStrictEqual(ref?.on_action[1].value, { type: 'origin', value: 'restrict' });
  const ast2 = parser.astify('CREATE TABLE orders (user_id INT REFERENCES users(id) ON DELETE SET DEFAULT)');
  assertType(isCreate, ast2);
  assert.deepStrictEqual(ast2.create_definitions[0].reference_definition?.on_action[0].value, { type: 'origin', value: 'set default' });
});

test('FK ON DELETE and ON UPDATE reject CURRENT_TIMESTAMP, NULL and NOW() actions', () => {
  assertRejected('CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CURRENT_TIMESTAMP)');
  assertRejected('CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CURRENT_TIMESTAMP(6))');
  assertRejected('CREATE TABLE orders (user_id INT REFERENCES users(id) ON DELETE NULL)');
  assertRejected('CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE NOW())');
});

test('DOUBLE with one precision argument is rejected, DOUBLE(M,D) keeps its scale', () => {
  assertRejected('CREATE TABLE attr_t (price DOUBLE(20))');
  assertRejected('CREATE TABLE attr_t (price DOUBLE(20) UNSIGNED)');
  assertRejected('CREATE TABLE attr_t (price DOUBLE PRECISION(20))');
  assertRejected('CREATE TABLE attr_t (price REAL(10))');
  assertRejected('ALTER TABLE attr_t ADD COLUMN price DOUBLE(20)');
  const ast = parser.astify('CREATE TABLE attr_t (price DOUBLE(10,2) UNSIGNED)');
  assertType(isCreate, ast);
  const dt = ast.create_definitions[0].definition;
  assert.strictEqual(dt.dataType, 'DOUBLE');
  assert.strictEqual(dt.length, 10);
  assert.strictEqual(dt.scale, 2);
  assert.deepStrictEqual(dt.suffix, ['UNSIGNED']);
});

test('TIMESTAMP, DATETIME, DATE and TIME with a precision reject UNSIGNED/SIGNED/ZEROFILL', () => {
  assertRejected('CREATE TABLE attr_t (created TIMESTAMP(6) UNSIGNED)');
  assertRejected('CREATE TABLE attr_t (created TIMESTAMP(6) ZEROFILL)');
  assertRejected('CREATE TABLE attr_t (created DATETIME(6) SIGNED)');
  assertRejected('CREATE TABLE attr_t (created DATE UNSIGNED)');
  assertRejected('CREATE TABLE attr_t (created TIME(6) ZEROFILL)');
  assertRejected('ALTER TABLE attr_t ADD COLUMN created TIMESTAMP(6) UNSIGNED');
  const ast = parser.astify('CREATE TABLE attr_t (created TIMESTAMP(6))');
  assertType(isCreate, ast);
  assert.strictEqual(ast.create_definitions[0].definition.dataType, 'TIMESTAMP');
  assert.strictEqual(ast.create_definitions[0].definition.length, 6);
});

test('YEAR with a precision keeps its suffix', () => {
  const ast = parser.astify('CREATE TABLE attr_t (yr YEAR(4) UNSIGNED)');
  assertType(isCreate, ast);
  const dt = ast.create_definitions[0].definition;
  assert.strictEqual(dt.dataType, 'YEAR');
  assert.strictEqual(dt.length, 4);
  assert.deepStrictEqual(dt.suffix, ['UNSIGNED']);
});

test('VECTOR is not a MySQL data type', () => {
  assertRejected('CREATE TABLE attr_t (embedding VECTOR(3))');
  assertRejected('CREATE TABLE attr_t (embedding VECTOR)');
  assertRejected('ALTER TABLE attr_t ADD COLUMN embedding VECTOR(3)');
});

test('BIT, CHAR, BOOL and JSON reject UNSIGNED or ZEROFILL', () => {
  assertRejected('CREATE TABLE attr_t (flag BIT ZEROFILL)');
  assertRejected('CREATE TABLE attr_t (flag BIT UNSIGNED)');
  assertRejected('CREATE TABLE attr_t (c CHAR UNSIGNED)');
  assertRejected('CREATE TABLE attr_t (b BOOL UNSIGNED)');
  assertRejected('CREATE TABLE attr_t (data JSON UNSIGNED)');
});

test('FULLTEXT and SPATIAL indexes reject USING', () => {
  assertRejected('CREATE FULLTEXT INDEX idx ON t (col) USING BTREE');
  assertRejected('CREATE SPATIAL INDEX idx ON t (col) USING BTREE');
  assertRejected('CREATE TABLE t (a INT, FULLTEXT KEY f (a) USING BTREE)');
  assertRejected('CREATE TABLE t (a INT, SPATIAL KEY s (a) USING BTREE)');
  assertRejected('CREATE TABLE t (a INT, FULLTEXT KEY f (a) USING BTREE WITH PARSER ngram)');
  assertRejected('ALTER TABLE t ADD FULLTEXT INDEX f (a) USING BTREE');
});

test('FULLTEXT index options exclude USING and keep WITH PARSER', () => {
  const parser = new Parser();
  const ast = parser.astify('CREATE TABLE t (a INT, FULLTEXT KEY f (a) WITH PARSER ngram)', { database: 'mysql' });
  const def = (Array.isArray(ast) ? ast[0] : ast).create_definitions[1];
  assert.strictEqual(def.keyword, 'fulltext key');
  assert.deepStrictEqual(def.index_options, [{ type: 'with parser', expr: 'ngram' }]);
});

test('USING stays valid on plain INDEX and UNIQUE indexes', () => {
  const parser = new Parser();
  const ast = parser.astify('CREATE TABLE t (a INT, UNIQUE u (a) USING BTREE)', { database: 'mysql' });
  const def = (Array.isArray(ast) ? ast[0] : ast).create_definitions[1];
  assert.deepStrictEqual(def.index_options, [{ keyword: 'using', type: 'btree' }]);
});

test('RENAME COLUMN keeps TO as the prefix', () => {
  const ast = parser.astify('ALTER TABLE t RENAME COLUMN a TO b');
  assertType(isAlter, ast);
  const expr = ast.expr[0];
  assert.strictEqual(expr.resource, 'column');
  assert.strictEqual(expr.action, 'rename');
  assert.strictEqual(expr.prefix, 'to');
  assert.strictEqual(expr.old_column.column, 'a');
  assert.strictEqual(expr.column.column, 'b');
});

test('RENAME COLUMN rejects AS and the bare form with no keyword', () => {
  assertRejected('ALTER TABLE t RENAME COLUMN a AS b');
  assertRejected('ALTER TABLE t RENAME COLUMN a b');
});

test('index COMMENT takes no = and keeps a null symbol', () => {
  const ast = parser.astify("ALTER TABLE t ADD INDEX idx (a) COMMENT 'x'");
  assertType(isAlter, ast);
  const opt = ast.expr[0].index_options?.[0];
  assert.strictEqual(opt?.type, 'comment');
  assert.strictEqual(opt?.symbol, null);
  assert.strictEqual(parser.sqlify(ast), "ALTER TABLE `t` ADD INDEX idx (`a`) COMMENT 'x'");
  assertRejected("ALTER TABLE t ADD INDEX idx (a) COMMENT = 'x'");
  assertRejected("ALTER TABLE t ADD UNIQUE INDEX idx (a) COMMENT = 'x'");
  assertRejected("ALTER TABLE t ADD FULLTEXT INDEX idx (a) COMMENT = 'x'");
  assertRejected("CREATE TABLE t (a INT, INDEX idx (a) COMMENT = 'x')");
});

test('table-level COMMENT = still parses after the index COMMENT change', () => {
  const ast = parser.astify("CREATE TABLE t (a INT) COMMENT = 'x'");
  assertType(isCreate, ast);
  assert.strictEqual(ast.table_options?.[0]?.symbol, '=');
});

test('WITH PARSER on FULLTEXT keeps the parser name', () => {
  const ast = parser.astify('ALTER TABLE t ADD FULLTEXT INDEX idx (a) WITH PARSER ngram');
  assertType(isAlter, ast);
  const opts = ast.expr[0].index_options;
  assert.ok(opts);
  assert.strictEqual(opts[0].type, 'with parser');
  assert.strictEqual(opts[0].expr, 'ngram');
});

test('WITH PARSER is rejected on plain, unique, primary, spatial and CREATE INDEX forms', () => {
  assertRejected('ALTER TABLE t ADD INDEX idx (a) WITH PARSER ngram');
  assertRejected('ALTER TABLE t ADD UNIQUE INDEX idx (a) WITH PARSER ngram');
  assertRejected('ALTER TABLE t ADD SPATIAL INDEX idx (a) WITH PARSER ngram');
  assertRejected('ALTER TABLE t ADD CONSTRAINT c UNIQUE (a) WITH PARSER ngram');
  assertRejected('CREATE TABLE t (a INT, PRIMARY KEY (a) WITH PARSER ngram)');
  assertRejected('CREATE TABLE t (a INT, UNIQUE KEY u (a) WITH PARSER ngram)');
  assertRejected('CREATE TABLE t (a INT, INDEX i (a) WITH PARSER ngram)');
  assertRejected('CREATE INDEX idx ON t (a) WITH PARSER ngram');
});

test('CREATE FULLTEXT INDEX accepts WITH PARSER before or after COMMENT', () => {
  const a = parser.astify("CREATE FULLTEXT INDEX idx ON t (a) COMMENT 'x' WITH PARSER ngram");
  assertType(isCreate, a);
  assert.strictEqual(a.index_options?.[0]?.type, 'comment');
  assert.strictEqual(a.index_options?.[1]?.type, 'with parser');
});

test('ALTER CHECK and ALTER CONSTRAINT keep the keyword and ENFORCED state', () => {
  const a = parser.astify('ALTER TABLE users ALTER CHECK chk_age NOT ENFORCED');
  assertType(isAlter, a);
  const e = a.expr[0];
  assert.strictEqual(e.action, 'alter');
  assert.strictEqual(e.keyword, 'check');
  assert.strictEqual(e.constraint, 'chk_age');
  assert.strictEqual(e.enforced, 'not enforced');
  const c = parser.astify('ALTER TABLE users ALTER CONSTRAINT chk_age ENFORCED');
  assertType(isAlter, c);
  assert.strictEqual(c.expr[0].keyword, 'constraint');
  assert.strictEqual(c.expr[0].enforced, 'enforced');
  assert.strictEqual(parser.sqlify(c), 'ALTER TABLE `users` ALTER CONSTRAINT `chk_age` ENFORCED');
});

test('SQL-Server WITH CHECK CHECK CONSTRAINT and NOCHECK CONSTRAINT are rejected', () => {
  assertRejected('ALTER TABLE users WITH CHECK CHECK CONSTRAINT chk_age');
  assertRejected('ALTER TABLE users NOCHECK CONSTRAINT chk_age');
});

test('DROP CHECK and DROP CONSTRAINT keep their keyword', () => {
  const d = parser.astify('ALTER TABLE users DROP CHECK chk_age');
  assertType(isAlter, d);
  assert.strictEqual(d.expr[0].action, 'drop');
  assert.strictEqual(d.expr[0].keyword, 'check');
  assert.strictEqual(d.expr[0].constraint, 'chk_age');
});

test('ALTER CHARACTER SET and COLLATE accept quoted and bare values with sqlify round-trip', () => {
  const cases: Array<[string, string]> = [
    ["ALTER TABLE t CHARACTER SET = 'utf8mb4'", "ALTER TABLE `t` CHARACTER SET = utf8mb4"],
    ['ALTER TABLE t CHARACTER SET = "utf8mb4"', "ALTER TABLE `t` CHARACTER SET = utf8mb4"],
    ['ALTER TABLE t CHARACTER SET = `utf8mb4`', "ALTER TABLE `t` CHARACTER SET = utf8mb4"],
    ["ALTER TABLE t COLLATE = 'utf8mb4_bin'", "ALTER TABLE `t` COLLATE = utf8mb4_bin"],
    ['ALTER TABLE t DEFAULT COLLATE = `utf8mb4_bin`', 'ALTER TABLE `t` DEFAULT COLLATE = utf8mb4_bin'],
    ['ALTER TABLE t DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_bin', 'ALTER TABLE `t` DEFAULT CHARSET = utf8mb4, COLLATE = utf8mb4_bin'],
  ];
  for (const [sql, expected] of cases) {
    const ast = parser.astify(sql);
    assertType(isAlter, ast);
    assert.strictEqual(parser.sqlify(ast), expected, sql);
  }
  const quoted = parser.astify("ALTER TABLE t CHARACTER SET = 'utf8mb4'");
  assertType(isAlter, quoted);
  assert.strictEqual(quoted.expr[0].resource, 'character set');
  assert.strictEqual(quoted.expr[0].keyword, 'character set');
  assert.strictEqual(quoted.expr[0]['character set'].type, 'single_quote_string');
  assert.strictEqual(quoted.expr[0]['character set'].value, 'utf8mb4');
});

test('ALTER CONVERT TO CHARSET keeps action convert and the optional COLLATE', () => {
  const plain = parser.astify("ALTER TABLE t CONVERT TO CHARSET 'utf8mb4'");
  assertType(isAlter, plain);
  assert.strictEqual(plain.expr[0].action, 'convert');
  assert.strictEqual(plain.expr[0].resource, 'charset');
  assert.strictEqual(parser.sqlify(plain), 'ALTER TABLE `t` CONVERT TO CHARACTER SET `utf8mb4`');

  const withCollate = parser.astify('ALTER TABLE t CONVERT TO CHARSET utf8mb4 COLLATE utf8mb4_bin');
  assertType(isAlter, withCollate);
  assert.strictEqual(withCollate.expr[0].action, 'convert');
  assert.strictEqual(withCollate.expr[0].collate, 'utf8mb4_bin');
  assert.strictEqual(
    parser.sqlify(withCollate),
    'ALTER TABLE `t` CONVERT TO CHARACTER SET `utf8mb4` COLLATE `utf8mb4_bin`',
  );

  const defaultValue = parser.astify('ALTER TABLE t CONVERT TO CHARSET DEFAULT COLLATE utf8mb4_bin');
  assertType(isAlter, defaultValue);
  assert.strictEqual(
    parser.sqlify(defaultValue),
    'ALTER TABLE `t` CONVERT TO CHARACTER SET DEFAULT COLLATE `utf8mb4_bin`',
  );
});

test('ALTER table option runs are space separated only between table options', () => {
  const engineComment = parser.astify("ALTER TABLE t ENGINE = InnoDB COMMENT = 'x'");
  assertType(isAlter, engineComment);
  assert.strictEqual(engineComment.expr.length, 2);
  assert.strictEqual(parser.sqlify(engineComment), "ALTER TABLE `t` ENGINE = INNODB, COMMENT = 'x'");

  const threeOptions = parser.astify('ALTER TABLE t ENGINE = InnoDB AUTO_INCREMENT = 10 CHARSET = utf8mb4');
  assertType(isAlter, threeOptions);
  assert.strictEqual(threeOptions.expr.length, 3);
  assert.strictEqual(
    parser.sqlify(threeOptions),
    'ALTER TABLE `t` ENGINE = INNODB, AUTO_INCREMENT = 10, CHARSET = utf8mb4',
  );

  const collateEngine = parser.astify('ALTER TABLE t COLLATE utf8mb4_bin ENGINE = InnoDB');
  assertType(isAlter, collateEngine);
  assert.strictEqual(collateEngine.expr.length, 2);
  assert.strictEqual(parser.sqlify(collateEngine), 'ALTER TABLE `t` COLLATE utf8mb4_bin, ENGINE = INNODB');
});

test('ALTER table options and other actions need a comma between them', () => {
  assertRejected('ALTER TABLE t CONVERT TO CHARSET utf8mb4 ENGINE = InnoDB');
  assertRejected('ALTER TABLE t ADD COLUMN a INT ENGINE = InnoDB');
  assertRejected('ALTER TABLE t ENGINE = InnoDB ADD COLUMN a INT');
  assertRejected('ALTER TABLE t ENGINE = InnoDB DROP COLUMN a');
  assertRejected('ALTER TABLE t ENGINE = InnoDB CONVERT TO CHARSET utf8mb4');
  assertRejected('ALTER TABLE t ENGINE = InnoDB RENAME TO t2');
  assertRejected('ALTER TABLE t CHARSET = DEFAULT');
  assertRejected('ALTER TABLE t CONVERT TO CHARSET utf8mb4 COLLATE DEFAULT');
});

test('YEAR takes UNSIGNED, SIGNED or ZEROFILL with or without a precision', () => {
  const bare = parser.astify('CREATE TABLE t (y YEAR UNSIGNED)');
  assertType(isCreate, bare);
  const bareDef = bare.create_definitions[0].definition;
  assert.strictEqual(bareDef.dataType, 'YEAR');
  assert.strictEqual(bareDef.length, undefined);
  assert.strictEqual(bareDef.parentheses, undefined);
  assert.deepStrictEqual(bareDef.suffix, ['UNSIGNED']);
  assert.strictEqual(parser.sqlify(bare), 'CREATE TABLE `t` (`y` YEAR UNSIGNED)');

  const zero = parser.astify('CREATE TABLE t (y YEAR ZEROFILL)');
  assertType(isCreate, zero);
  assert.deepStrictEqual(zero.create_definitions[0].definition.suffix, ['ZEROFILL']);

  const signed = parser.astify('CREATE TABLE t (y YEAR SIGNED)');
  assertType(isCreate, signed);
  assert.deepStrictEqual(signed.create_definitions[0].definition.suffix, ['SIGNED']);

  const both = parser.astify('CREATE TABLE t (y YEAR UNSIGNED ZEROFILL)');
  assertType(isCreate, both);
  assert.deepStrictEqual(both.create_definitions[0].definition.suffix, ['UNSIGNED', 'ZEROFILL']);
  assert.strictEqual(parser.sqlify(both), 'CREATE TABLE `t` (`y` YEAR UNSIGNED ZEROFILL)');

  const withPrecision = parser.astify('CREATE TABLE t (y YEAR(4) UNSIGNED)');
  assertType(isCreate, withPrecision);
  const precDef = withPrecision.create_definitions[0].definition;
  assert.strictEqual(precDef.dataType, 'YEAR');
  assert.strictEqual(precDef.length, 4);
  assert.strictEqual(precDef.parentheses, true);
  assert.deepStrictEqual(precDef.suffix, ['UNSIGNED']);

  const alter = parser.astify('ALTER TABLE t ADD COLUMN y YEAR UNSIGNED');
  assertType(isAlter, alter);
  assert.strictEqual(parser.sqlify(alter), 'ALTER TABLE `t` ADD COLUMN `y` YEAR UNSIGNED');
});

test('YEAR without precision and with a suffix keeps the suffix after NOT NULL and DEFAULT', () => {
  const ast = parser.astify('CREATE TABLE t (y YEAR UNSIGNED NOT NULL DEFAULT 2020)');
  assertType(isCreate, ast);
  const def = ast.create_definitions[0];
  assert.strictEqual(def.definition.dataType, 'YEAR');
  assert.deepStrictEqual(def.definition.suffix, ['UNSIGNED']);
  assert.strictEqual(def.nullable?.type, 'not null');
});

test('DATE, DATETIME, TIMESTAMP and TIME still reject a suffix', () => {
  assertRejected('CREATE TABLE t (y DATE UNSIGNED)');
  assertRejected('CREATE TABLE t (y DATETIME(6) UNSIGNED)');
  assertRejected('CREATE TABLE t (y TIMESTAMP UNSIGNED)');
  assertRejected('CREATE TABLE t (y TIME ZEROFILL)');
});

test('inline REFERENCES takes only ON and MATCH options after it', () => {
  const ast = parser.astify('CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE ON UPDATE SET NULL)');
  assertType(isCreate, ast);
  const def = ast.create_definitions[0];
  assert.strictEqual(def.reference_definition?.table[0].table, 'u');
  assert.strictEqual(def.reference_definition?.on_action.length, 2);
  assert.deepStrictEqual(def.reference_definition?.on_action[0].value, { type: 'origin', value: 'cascade' });
  assert.deepStrictEqual(def.reference_definition?.on_action[1].value, { type: 'origin', value: 'set null' });
  assert.strictEqual(parser.sqlify(ast), 'CREATE TABLE `t` (`c` INT REFERENCES `u` (`id`) ON DELETE CASCADE ON UPDATE SET NULL)');

  const matchFirst = parser.astify('CREATE TABLE t (c INT REFERENCES u(id) MATCH FULL ON DELETE CASCADE)');
  assertType(isCreate, matchFirst);
  assert.strictEqual(matchFirst.create_definitions[0].reference_definition?.match, 'match full');
});

test('column options before an inline REFERENCES clause keep their order and fields', () => {
  const ast = parser.astify('CREATE TABLE t (c INT NOT NULL DEFAULT 1 COMMENT \'x\' REFERENCES u(id) ON DELETE CASCADE)');
  assertType(isCreate, ast);
  const def = ast.create_definitions[0];
  assert.strictEqual(def.nullable?.type, 'not null');
  assert.strictEqual(def.default_val?.value?.value, 1);
  assert.strictEqual(def.comment?.value.value, 'x');
  assert.strictEqual(def.reference_definition?.table[0].table, 'u');
  assert.strictEqual(def.reference_definition?.on_action[0].type, 'on delete');
});

test('column options after an inline REFERENCES clause and bare ON actions are rejected', () => {
  assertRejected('CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE NOT NULL)');
  assertRejected('CREATE TABLE t (c INT REFERENCES u(id) NOT NULL)');
  assertRejected('CREATE TABLE t (c INT REFERENCES u(id) DEFAULT 1)');
  assertRejected("CREATE TABLE t (c INT REFERENCES u(id) COMMENT 'x')");
  assertRejected('CREATE TABLE t (c INT REFERENCES u(id) REFERENCES v(id))');
  assertRejected('CREATE TABLE t (c INT ON DELETE CASCADE)');
  assertRejected('CREATE TABLE t (c INT, FOREIGN KEY (c) ON DELETE CASCADE)');
  assertRejected('ALTER TABLE t ADD FOREIGN KEY (c) ON DELETE CASCADE');
  assertRejected('ALTER TABLE t ADD COLUMN c INT REFERENCES u(id) NOT NULL');
});
