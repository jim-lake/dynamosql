import { test } from 'node:test';
import assert from 'node:assert';
import { assertType } from './assert-type';
import { Parser } from './parser-loader.mjs';
import {
  isAlterUser,
  isCreateUser,
  isSetPassword,
  isDesc,
  isGrant,
  isInsert_Replace,
  isShowBinlogEvents,
  isShowLogs,
  isShowSimple,
  isTransaction,
  isUse,
} from './types.guard.ts';

const parser = new Parser();

function parseOne(sql: string) {
  const ast = parser.astify(sql);
  return Array.isArray(ast) ? ast[0] : ast;
}

function assertRejected(sql: string) {
  assert.throws(() => parser.astify(sql), undefined, sql);
}

test('DESC accepts a qualified name and rejects a quoted string table name', () => {
  const qualified = parseOne('DESC mydb.users id');
  assertType(isDesc, qualified);
  assert.strictEqual(qualified.table, 'mydb.users');
  assert.strictEqual(qualified.column?.column, 'id');

  const backticked = parseOne('DESCRIBE `mydb`.`users`');
  assertType(isDesc, backticked);
  assert.strictEqual(backticked.table, 'mydb.users');

  assertRejected('DESC "quoted_table"');
  assertRejected("DESC 'single_quoted'");
  assertRejected('DESC mydb.users.id');
  assertRejected('DESC select');
});

test('USE accepts a bare or backticked database and rejects quoted strings and qualified names', () => {
  const bare = parseOne('USE db');
  assertType(isUse, bare);
  assert.strictEqual(bare.db, 'db');

  const backticked = parseOne('USE `my-db`');
  assertType(isUse, backticked);
  assert.strictEqual(backticked.db, 'my-db');

  assertRejected("USE 'database'");
  assertRejected('USE "database"');
  assertRejected('USE db.t');
  assertRejected('USE select');
});

test('START TRANSACTION accepts only access modes and WITH CONSISTENT SNAPSHOT', () => {
  const plain = parseOne('START TRANSACTION');
  assertType(isTransaction, plain);
  assert.strictEqual(plain.expr.modes, null);

  const snapshot = parseOne('START TRANSACTION READ ONLY, WITH CONSISTENT SNAPSHOT');
  assertType(isTransaction, snapshot);
  assert.deepStrictEqual(snapshot.expr.modes, [
    { type: 'origin', value: 'read only' },
    { type: 'origin', value: 'with consistent snapshot' },
  ]);

  const repeated = parseOne('START TRANSACTION READ ONLY, READ ONLY');
  assertType(isTransaction, repeated);
  assert.strictEqual(repeated.expr.modes?.length, 2);

  assertRejected('START TRANSACTION ISOLATION LEVEL READ COMMITTED');
  assertRejected('START TRANSACTION NOT DEFERRABLE');
  assertRejected('START TRANSACTION READ ONLY, READ WRITE');
  assertRejected('START TRANSACTION WORK');
  assertRejected('START TRANSACTION, READ ONLY');
});

test('SET TRANSACTION still accepts isolation levels', () => {
  const ast = parseOne('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
  assert.ok(ast);
  assert.strictEqual(ast.type, 'set');
});

test('SHOW BINARY LOGS is the only logs form', () => {
  const logs = parseOne('SHOW BINARY LOGS');
  assertType(isShowLogs, logs);
  assert.strictEqual(logs.keyword, 'binary');
  assert.strictEqual(logs.suffix, 'logs');

  assertRejected('SHOW MASTER LOGS');
});

test('SHOW BINLOG EVENTS takes a numeric FROM position and IN only', () => {
  const inFrom = parseOne("SHOW BINLOG EVENTS IN 'mysql-bin.000001' FROM 4");
  assertType(isShowBinlogEvents, inFrom);
  assert.deepStrictEqual(inFrom.in, { op: 'IN', right: { type: 'single_quote_string', value: 'mysql-bin.000001' } });
  assert.deepStrictEqual(inFrom.from, { type: 'number', value: 4 });
  assert.strictEqual(inFrom.limit, null);

  const limited = parseOne('SHOW BINLOG EVENTS FROM 4 LIMIT 2');
  assertType(isShowBinlogEvents, limited);
  assert.strictEqual(limited.in, null);
  assert.deepStrictEqual(limited.from, { type: 'number', value: 4 });
  assert.ok(limited.limit);

  assertRejected('SHOW BINLOG EVENTS FROM users');
  assertRejected("SHOW BINLOG EVENTS IN 'mysql-bin.000001' FROM users LIMIT 10");
  assertRejected("SHOW BINLOG EVENTS NOT IN 'mysql-bin.000001'");
  assertRejected('SHOW BINLOG EVENTS FROM 4 OFFSET 2');
});

test('SHOW REPLICAS, SHOW BINARY LOG STATUS and SHOW REPLICA STATUS parse with their keywords', () => {
  const replicas = parseOne('SHOW REPLICAS');
  assertType(isShowSimple, replicas);
  assert.strictEqual(replicas.keyword, 'replicas');

  assert.ok(parseOne('SHOW BINARY LOG STATUS'));
  assert.ok(parseOne('SHOW REPLICA STATUS'));

  assertRejected('SHOW MASTER STATUS');
  assertRejected('SHOW SLAVE STATUS');
});

test('REPLACE accepts VALUES, SET and SELECT with priority and optional INTO', () => {
  const low = parseOne('REPLACE LOW_PRIORITY INTO users (id) VALUES (1)');
  assertType(isInsert_Replace, low);
  assert.strictEqual(low.type, 'replace');
  assert.strictEqual(low.prefix, 'low_priority into');
  assert.strictEqual(low.on_duplicate_update, null);

  const delayed = parseOne('REPLACE DELAYED users SET id = 1');
  assertType(isInsert_Replace, delayed);
  assert.strictEqual(delayed.prefix, 'delayed');
  assert.ok(delayed.set);
  assert.strictEqual(delayed.values, undefined);

  const select = parseOne('REPLACE INTO users (id) SELECT 1');
  assertType(isInsert_Replace, select);
  assert.strictEqual(select.prefix, 'into');

  assertRejected('REPLACE IGNORE INTO users (id) VALUES (1)');
  assertRejected('REPLACE INTO users (id) VALUES (1) ON DUPLICATE KEY UPDATE id = 2');
  assertRejected('REPLACE HIGH_PRIORITY INTO users (id) VALUES (1)');
  assertRejected('REPLACE QUICK INTO users (id) VALUES (1)');
  assertRejected('REPLACE LOW_PRIORITY DELAYED INTO users (id) VALUES (1)');
});

test('GRANT PROXY takes WITH GRANT OPTION and role grants take WITH ADMIN OPTION', () => {
  const proxy = parseOne("GRANT PROXY ON 'user1'@'localhost' TO 'user2'@'localhost' WITH GRANT OPTION");
  assertType(isGrant, proxy);
  assert.strictEqual(proxy.keyword, 'proxy');
  assert.ok(proxy.with);

  const role = parseOne('GRANT role1 TO user1 WITH ADMIN OPTION');
  assertType(isGrant, role);
  assert.strictEqual(role.keyword, 'role');
  assert.ok(role.with);

  assertRejected("GRANT PROXY ON 'user1'@'localhost' TO 'user2'@'localhost' WITH ADMIN OPTION");
  assertRejected('GRANT role1 TO user1 WITH GRANT OPTION');
  assertRejected('GRANT SELECT ON db.* TO u WITH ADMIN OPTION');
});

test('REQUIRE NONE, SSL and X509 stand alone and cipher, issuer and subject form an AND-optional list', () => {
  for (const kind of ['NONE', 'SSL', 'X509']) {
    const ast = parseOne(`CREATE USER 'u'@'h' REQUIRE ${kind}`);
    assertType(isCreateUser, ast);
    assert.deepStrictEqual(ast.require?.value, { type: 'origin', value: kind });
  }

  const withAnd = parseOne("CREATE USER 'u'@'h' REQUIRE CIPHER 'a' AND ISSUER 'b' AND SUBJECT 'c'");
  assertType(isCreateUser, withAnd);
  const outer = withAnd.require?.value;
  assert.ok(outer && outer.type === 'binary_expr');
  assert.strictEqual(outer.operator, 'AND');
  assert.deepStrictEqual(outer.right, { type: 'single_quote_string', value: 'c', prefix: 'subject' });
  assert.strictEqual(outer.left.type, 'binary_expr');

  const noAnd = parseOne("CREATE USER 'u'@'h' REQUIRE CIPHER 'a' ISSUER 'b' SUBJECT 'c'");
  assertType(isCreateUser, noAnd);
  assert.deepStrictEqual(noAnd.require, withAnd.require);

  assertRejected("CREATE USER 'u'@'h' REQUIRE SSL AND CIPHER 'x'");
  assertRejected("CREATE USER 'u'@'h' REQUIRE X509 AND ISSUER 'x'");
  assertRejected("CREATE USER 'u'@'h' REQUIRE SSL AND X509");
  assertRejected("CREATE USER 'u'@'h' REQUIRE NONE AND SSL");
  assertRejected("CREATE USER 'u'@'h' REQUIRE SSL X509");
  assertRejected("CREATE USER 'u'@'h' REQUIRE CIPHER 'a' AND SSL");
});

test('CREATE USER takes COMMENT or ATTRIBUTE alone and rejects both in either order', () => {
  const comment = parseOne("CREATE USER 'u'@'h' ACCOUNT LOCK COMMENT 'x'");
  assertType(isCreateUser, comment);
  assert.deepStrictEqual(comment.comment?.value, { type: 'single_quote_string', value: 'x' });
  assert.strictEqual(comment.attribute, null);

  const attribute = parseOne(`CREATE USER 'u'@'h' ACCOUNT LOCK ATTRIBUTE '{"k": 1}'`);
  assertType(isCreateUser, attribute);
  assert.strictEqual(attribute.attribute?.value, '{"k": 1}');
  assert.strictEqual(attribute.attribute?.prefix, 'attribute');
  assert.strictEqual(attribute.comment, null);

  assertRejected("CREATE USER 'u'@'h' COMMENT 'x' ATTRIBUTE '{}'");
  assertRejected("CREATE USER 'u'@'h' ATTRIBUTE '{}' COMMENT 'x'");
});

test('SET PASSWORD takes a quoted value, TO RANDOM, or CURRENT_USER() as the target', () => {
  const literal = parseOne("SET PASSWORD FOR 'u'@'h' = 'x'");
  assertType(isSetPassword, literal);
  assert.strictEqual(literal.keyword, 'password');
  assert.deepStrictEqual(literal.user?.name, { type: 'single_quote_string', value: 'u' });
  assert.strictEqual(literal.value.type, 'by');
  assert.deepStrictEqual(literal.value.value, { type: 'single_quote_string', value: 'x' });
  assert.strictEqual(literal.value.replace, null);
  assert.strictEqual(literal.retain_current_password, null);

  const random = parseOne("SET PASSWORD FOR 'u'@'h' TO RANDOM");
  assertType(isSetPassword, random);
  assert.strictEqual(random.value.type, 'random');
  assert.strictEqual(random.value.value, null);

  const current = parseOne("SET PASSWORD FOR CURRENT_USER() = 'x'");
  assertType(isSetPassword, current);
  assert.deepStrictEqual(current.user?.name, { type: 'origin', value: 'current_user()' });

  const replaced = parseOne("SET PASSWORD = 'x' REPLACE 'y'");
  assertType(isSetPassword, replaced);
  assert.strictEqual(replaced.user, null);
  assert.deepStrictEqual(replaced.value.replace, { type: 'single_quote_string', value: 'y' });

  const retained = parseOne("SET PASSWORD FOR 'u'@'h' = 'x' RETAIN CURRENT PASSWORD");
  assertType(isSetPassword, retained);
  assert.deepStrictEqual(retained.retain_current_password, { type: 'origin', value: 'retain current password' });

  assertRejected("SET PASSWORD FOR 'u'@'h' TO 'x'");
  assertRejected("SET PASSWORD FOR 'u'@'h' TO RANDOM PASSWORD");
  assertRejected("SET PASSWORD FOR 'u'@'h'");
  assertRejected("SET PASSWORD FOR CURRENT_USER() TO 'x'");
  assertRejected("SET PASSWORD FOR 'u'@'h' = RANDOM PASSWORD");
});

test('ALTER USER takes REPLACE and RETAIN CURRENT PASSWORD, and PASSWORD EXPIRE without an interval', () => {
  const replaced = parseOne("ALTER USER 'u'@'h' IDENTIFIED BY 'x' REPLACE 'y' RETAIN CURRENT PASSWORD");
  assertType(isAlterUser, replaced);
  assert.strictEqual(replaced.type, 'alter');
  assert.strictEqual(replaced.keyword, 'user');
  const auth = replaced.user[0].auth_option;
  assert.strictEqual(auth?.keyword, 'identified');
  assert.deepStrictEqual(auth?.value, { type: 'single_quote_string', value: 'x', prefix: 'by' });
  assert.deepStrictEqual(auth?.replace, { type: 'single_quote_string', value: 'y' });
  assert.deepStrictEqual(auth?.retain_current_password, { type: 'origin', value: 'retain current password' });

  const expire = parseOne("ALTER USER IF EXISTS 'u'@'h' PASSWORD EXPIRE");
  assertType(isAlterUser, expire);
  assert.strictEqual(expire.if_exists, 'if exists');
  assert.deepStrictEqual(expire.password_options, [{ keyword: 'password expire', value: null }]);

  const createExpire = parseOne("CREATE USER 'u'@'h' PASSWORD EXPIRE");
  assertType(isCreateUser, createExpire);
  assert.deepStrictEqual(createExpire.password_options, [{ keyword: 'password expire', value: null }]);

  assertRejected("CREATE USER 'u'@'h' IDENTIFIED BY 'x' REPLACE 'y'");
  assertRejected("CREATE USER 'u'@'h' IDENTIFIED BY 'x' RETAIN CURRENT PASSWORD");
  assertRejected("ALTER USER 'u'@'h' PASSWORD EXPIRE REQUIRE SSL");
});

test('BEGIN takes only an optional WORK and rejects TRANSACTION and access or isolation modes', () => {
  const plain = parseOne('BEGIN');
  assertType(isTransaction, plain);
  assert.deepStrictEqual(plain.expr.action, { type: 'origin', value: 'begin' });
  assert.strictEqual(plain.expr.keyword, null);
  assert.strictEqual(plain.expr.modes, undefined);

  const work = parseOne('BEGIN WORK');
  assertType(isTransaction, work);
  assert.deepStrictEqual(work.expr.action, { type: 'origin', value: 'begin' });
  assert.strictEqual(work.expr.keyword, 'WORK');

  assertRejected('BEGIN TRANSACTION');
  assertRejected('BEGIN READ ONLY');
  assertRejected('BEGIN READ WRITE');
  assertRejected('BEGIN ISOLATION LEVEL SERIALIZABLE');
  assertRejected('BEGIN WITH CONSISTENT SNAPSHOT');
  assertRejected('BEGIN WORK READ ONLY');
});

test('GRANT accepts CURRENT_USER and CURRENT_USER() as a target with no host, and rejects a host on them', () => {
  const proxy = parseOne('GRANT PROXY ON CURRENT_USER() TO CURRENT_USER');
  assertType(isGrant, proxy);
  assert.strictEqual(proxy.keyword, 'proxy');
  assert.deepStrictEqual(proxy.on, { name: { type: 'origin', value: 'current_user()' }, host: null });
  assert.deepStrictEqual(proxy.user_or_roles, [{ name: { type: 'origin', value: 'current_user' }, host: null }]);

  const privTarget = parseOne('GRANT SELECT ON db.* TO CURRENT_USER()');
  assertType(isGrant, privTarget);
  assert.deepStrictEqual(privTarget.user_or_roles, [{ name: { type: 'origin', value: 'current_user()' }, host: null }]);

  const role = parseOne('GRANT role1 TO CURRENT_USER WITH ADMIN OPTION');
  assertType(isGrant, role);
  assert.strictEqual(role.keyword, 'role');
  assert.deepStrictEqual(role.with, { type: 'origin', value: 'with admin option' });

  assertRejected('GRANT SELECT ON db.* TO CURRENT_USER@\'h\'');
  assertRejected('GRANT SELECT ON db.* TO CURRENT_USER()@\'h\'');
  assertRejected('GRANT PROXY ON CURRENT_USER@\'h\' TO CURRENT_USER');
  assertRejected('GRANT SELECT ON db.* TO CURRENT_USER WITH ADMIN OPTION');
  assertRejected('CREATE USER \'u\'@\'h\' DEFAULT ROLE CURRENT_USER');
});
