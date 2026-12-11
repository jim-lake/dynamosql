-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users RENAME COLUMN old_name AS new_name;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users ADD INDEX idx_email (email) COMMENT = 'Email index';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users ADD INDEX idx_email (email) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users WITH CHECK CHECK CONSTRAINT chk_age;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users NOCHECK CONSTRAINT chk_age;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users ADD INDEX idx_email (email) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users NOCHECK CONSTRAINT chk_age;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users RENAME COLUMN old_name AS new_name;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users ADD INDEX idx_email (email) COMMENT = 'Email index';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE t ADD COLUMN name VARCHAR(50) CHARACTER SET = utf8mb4;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE t MODIFY COLUMN name VARCHAR(50) COLLATE = utf8mb4_bin;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE orders ADD CONSTRAINT fk1 FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CURRENT_TIMESTAMP;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE orders ADD COLUMN user_id INT REFERENCES users(id) ON DELETE NULL;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE attr_t ADD COLUMN embedding VECTOR(3);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE attr_t ADD COLUMN price DOUBLE(20);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE attr_t ADD COLUMN data JSON UNSIGNED;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE attr_t ADD COLUMN created TIMESTAMP(6) UNSIGNED;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users RENAME COLUMN old_name new_name;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users ADD UNIQUE INDEX idx_email (email) COMMENT = 'Email index';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE users ADD FULLTEXT INDEX idx_bio (bio) COMMENT = 'Bio index';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE t ADD INDEX idx (a) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE t ADD UNIQUE INDEX idx (a) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE t ADD SPATIAL INDEX idx (a) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
ALTER TABLE t ADD CONSTRAINT c UNIQUE (a) WITH PARSER ngram;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because REQUIRE must come before PASSWORD EXPIRE in ALTER USER
ALTER USER 'u'@'h' PASSWORD EXPIRE REQUIRE SSL;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DEFAULT is not a value for CHARSET in ALTER TABLE
ALTER TABLE t CHARSET = DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CONVERT TO CHARSET takes no COLLATE DEFAULT
ALTER TABLE t CONVERT TO CHARSET utf8mb4 COLLATE DEFAULT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a table option cannot follow CONVERT TO CHARSET with no comma
ALTER TABLE t CONVERT TO CHARSET utf8mb4 ENGINE = InnoDB;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a table option cannot follow a column action with no comma
ALTER TABLE t ADD COLUMN a INT ENGINE = InnoDB;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because ADD COLUMN cannot follow a table option with no comma
ALTER TABLE t ENGINE = InnoDB ADD COLUMN a INT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because DROP COLUMN cannot follow a table option with no comma
ALTER TABLE t ENGINE = InnoDB DROP COLUMN a;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because CONVERT TO CHARSET cannot follow a table option with no comma
ALTER TABLE t ENGINE = InnoDB CONVERT TO CHARSET utf8mb4;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because RENAME TO cannot follow a table option with no comma
ALTER TABLE t ENGINE = InnoDB RENAME TO t2;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a functional key part needs its own parentheses in ADD INDEX
ALTER TABLE t ADD INDEX (a + b);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a bare ON DELETE action is only valid after REFERENCES
ALTER TABLE t ADD COLUMN c INT ON DELETE CASCADE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because a bare ON UPDATE action is only valid after REFERENCES
ALTER TABLE t MODIFY c INT ON UPDATE CASCADE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BIT takes no numeric attributes
ALTER TABLE users ADD COLUMN zf BIT ZEROFILL UNSIGNED;
