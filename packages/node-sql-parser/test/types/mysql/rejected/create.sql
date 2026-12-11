-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (name VARCHAR(50) CHARACTER SET = utf8mb4);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE USER 'user'@'localhost' REQUIRE SSL AND CIPHER 'cipher_string';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE USER 'user'@'localhost' REQUIRE X509 AND ISSUER 'issuer_string';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because COMMENT and ATTRIBUTE cannot both appear in CREATE USER
CREATE USER IF NOT EXISTS 'user'@'localhost' IDENTIFIED BY 'password' DEFAULT ROLE role1 REQUIRE SSL WITH MAX_QUERIES_PER_HOUR 100 PASSWORD EXPIRE NEVER ACCOUNT LOCK COMMENT 'Test user' ATTRIBUTE '{"key": "value"}';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CURRENT_TIMESTAMP);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CURRENT_TIMESTAMP);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CURRENT_TIMESTAMP(6));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (name VARCHAR(50) CHARACTER SET = utf8mb4);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (embedding VECTOR);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (embedding VECTOR(128));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (price DOUBLE(20));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (price DOUBLE(20) UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (created_at TIMESTAMP(6) UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (created_at TIMESTAMP(6) SIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (created_at TIMESTAMP(6) ZEROFILL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (created_at TIMESTAMP(6) UNSIGNED ZEROFILL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE FULLTEXT INDEX idx USING BTREE ON t (col);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE SPATIAL INDEX idx USING BTREE ON t (col);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (name VARCHAR(50) COLLATE = utf8_unicode_ci);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (name VARCHAR(50) CHARACTER SET = utf8mb4);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE NOW());
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT REFERENCES users(id) ON DELETE NULL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT REFERENCES users(id) ON UPDATE CURRENT_TIMESTAMP(6));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE orders (user_id INT, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CURRENT_TIMESTAMP(6) ON UPDATE CASCADE);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (embedding VECTOR(3));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (price DOUBLE(20));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (price DOUBLE(20) UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (created TIMESTAMP(6) UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (created TIMESTAMP(6) ZEROFILL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (created DATETIME(6) SIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (flag BIT ZEROFILL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (data JSON UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (c CHAR UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE attr_t (b BOOL UNSIGNED);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE users (id INT, INDEX idx_email (email) COMMENT = 'Email index');
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (a INT, PRIMARY KEY (a) WITH PARSER ngram);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (a INT, UNIQUE KEY u (a) WITH PARSER ngram);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE TABLE t (a INT, INDEX i (a) WITH PARSER ngram);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE INDEX idx ON t (a) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE USER 'user'@'localhost' REQUIRE SSL AND X509;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE USER 'user'@'localhost' REQUIRE NONE AND SSL;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE USER 'user'@'localhost' REQUIRE SSL X509;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
CREATE USER 'user'@'localhost' REQUIRE CIPHER 'a' AND SSL;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because ATTRIBUTE cannot precede COMMENT in CREATE USER
CREATE USER 'user'@'localhost' ATTRIBUTE '{"key": "value"}' COMMENT 'Test user';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because COMMENT and ATTRIBUTE cannot both appear in CREATE USER
CREATE USER 'user'@'localhost' COMMENT 'Test user' ATTRIBUTE '{"key": "value"}';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CREATE USER does not accept REPLACE in the IDENTIFIED BY clause (only ALTER USER does)
CREATE USER 'u'@'h' IDENTIFIED BY 'x' REPLACE 'y';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CREATE USER does not accept RETAIN CURRENT PASSWORD (only ALTER USER does)
CREATE USER 'u'@'h' IDENTIFIED BY 'x' RETAIN CURRENT PASSWORD;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT is not a value for CHARACTER SET in CREATE TABLE
CREATE TABLE t (id INT) CHARACTER SET = DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT is not a value for DEFAULT CHARACTER SET in CREATE TABLE
CREATE TABLE t (id INT) DEFAULT CHARACTER SET = DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT is not a value for COLLATE in CREATE TABLE
CREATE TABLE t (id INT) COLLATE = DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT is not a value for DEFAULT CHARSET in CREATE TABLE
CREATE TABLE t (id INT) DEFAULT CHARSET = DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CHARSET needs = or a value, not the bare DEFAULT keyword
CREATE TABLE t (id INT) CHARSET DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT is not a value for COLLATE after a quoted charset
CREATE TABLE t (id INT) CHARSET = 'utf8mb4' COLLATE = DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because NOT NULL cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE NOT NULL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because NOT NULL cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) NOT NULL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because NULL cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE NULL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) DEFAULT 1);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because COMMENT cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) COMMENT 'x');
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CHECK cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) CHECK (c > 0));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because PRIMARY KEY cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE PRIMARY KEY);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because UNIQUE cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) UNIQUE);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because AUTO_INCREMENT cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) AUTO_INCREMENT);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because COLLATE cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) COLLATE utf8mb4_bin);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because VISIBLE cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) VISIBLE);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a second REFERENCES cannot follow an inline REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) REFERENCES v(id));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because the ON DELETE action cannot be repeated in one REFERENCES clause
CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE ON DELETE SET NULL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a column option cannot follow the inline REFERENCES clause in ALTER TABLE ADD COLUMN
ALTER TABLE t ADD COLUMN c INT REFERENCES u(id) ON DELETE CASCADE NOT NULL;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a column option cannot follow the inline REFERENCES clause in ALTER TABLE MODIFY
ALTER TABLE t MODIFY c INT REFERENCES u(id) NOT NULL;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because an ON action with no REFERENCES target is not a column option
CREATE TABLE t (c INT ON DELETE CASCADE);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because an ON UPDATE action with no REFERENCES target is not a column option
CREATE TABLE t (c INT ON UPDATE CASCADE);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because ALTER TABLE ADD FOREIGN KEY needs a REFERENCES clause before ON DELETE
ALTER TABLE t ADD FOREIGN KEY (c) ON DELETE CASCADE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a table-level FOREIGN KEY needs a REFERENCES clause before ON DELETE
CREATE TABLE t (c INT, FOREIGN KEY (c) ON DELETE CASCADE);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT cannot follow an inline REFERENCES clause in ALTER TABLE ADD COLUMN
ALTER TABLE t ADD COLUMN c INT REFERENCES u(id) DEFAULT 1;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because MATCH must come before the ON actions in REFERENCES
CREATE TABLE t (c INT REFERENCES u(id) ON DELETE CASCADE MATCH FULL);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a functional key part needs its own parentheses inside INDEX
CREATE TABLE t (a INT, b INT, INDEX (a + b));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a functional key part needs its own parentheses inside PRIMARY KEY
CREATE TABLE t (a INT, b INT, PRIMARY KEY (a + b));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a functional key part needs its own parentheses inside UNIQUE
CREATE TABLE t (a INT, b INT, UNIQUE (a + b));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CREATE INDEX requires parentheses around a functional key part
CREATE INDEX i ON t (a + b);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because an unparenthesized expression is not a valid key part, even in a list
CREATE INDEX i ON t (a + 0, b);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a schema-qualified column is not a valid index key part
CREATE INDEX i ON t (db.t.a);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a prefix length cannot follow a functional key part
CREATE INDEX i ON t ((a + b)(10));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a trigger takes only FOR EACH ROW
CREATE TRIGGER my_trigger BEFORE INSERT ON users FOR EACH STATEMENT SET x = 1;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because FOR ROW needs the EACH keyword
CREATE TRIGGER my_trigger BEFORE INSERT ON users FOR ROW SET x = 1;
