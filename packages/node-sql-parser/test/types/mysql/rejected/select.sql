-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT (INTERVAL 1 DAY);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT ABS(INTERVAL 1 DAY);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT DATE_ADD(INTERVAL 1 DAY, NOW());
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT NOW() * INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT 2 * INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT NOW() < INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY - NOW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY + INTERVAL 2 HOUR;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT DATE_SUB(NOW(), 1);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY - INTERVAL 1 DAY + NOW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY + INTERVAL 1 DAY - NOW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY + INTERVAL 1 HOUR - INTERVAL 1 MINUTE + NOW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT INTERVAL 1 DAY + INTERVAL 1 DAY + INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT -INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT NOW() + -INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT NOW() - -INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT NOW() + +INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT -INTERVAL 1 DAY - NOW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT -INTERVAL 1 DAY * 2;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT NOW() * -INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT -INTERVAL 1 DAY + INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT ABS(-INTERVAL 1 DAY);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT DATE_ADD(NOW(), -INTERVAL 1 DAY);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS VARCHAR(10)) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS VARBINARY(10)) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS TIMESTAMP) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS INT) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS INTEGER) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS BIGINT) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS TEXT) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS BLOB) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS BOOL) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS DOUBLE(10,2)) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS CHAR(5) COLLATE utf8mb4_bin) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CAST(c AS DECIMAL(11) UNSIGNED) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CONVERT(c, VARCHAR(10)) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CONVERT(c, INT) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CONVERT(c, BIGINT) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CONVERT(c, DOUBLE(10,2)) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CONVERT(c, CHAR(5) COLLATE utf8mb4_bin) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT CONVERT(c, DECIMAL(11) UNSIGNED) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); ARRAY cannot repeat
SELECT CAST(col AS CHAR(12) ARRAY ARRAY) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); ARRAY cannot repeat
SELECT CAST(col AS SIGNED ARRAY ARRAY) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); ARRAY must end the target
SELECT CAST(col AS CHAR(5) ARRAY BINARY) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); ARRAY must end the target
SELECT CAST(col AS CHAR(12) ARRAY CHARSET utf8mb4) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); ARRAY needs a type before it
SELECT CAST(col AS ARRAY) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); CONVERT does not take ARRAY
SELECT CONVERT(col, CHAR(12) ARRAY) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error); CAST needs AS
SELECT CAST(col) FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT PASSWORD('abc');
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t WHERE data @> '{"a": 1}';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t WHERE data <@ '{"a": 1}';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t WHERE data ? 'name';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t WHERE data ?| array['a'];
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t WHERE data ?& array['a'];
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT SQL_CACHE * FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t FOR UPDATE WAIT 5;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t LOCK IN SHARE MODE NOWAIT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t LOCK IN SHARE MODE SKIP LOCKED;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t LOCK IN SHARE MODE OF t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t FOR UPDATE LIMIT 10;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t FOR UPDATE NOWAIT LIMIT 10;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t LOCK IN SHARE MODE LIMIT 10;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT id FROM t FOR UPDATE NOWAIT UNION SELECT id FROM t1;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t WHERE a = :name;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT $a$b FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT $$ FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT 1 AS $a$;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t AS "a";
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT t."col" FROM t;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM "t";
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t FOR UPDATE OF "t";
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SELECT * FROM t LIMIT "1";
-- reason: MySQL 8.4 gives a syntax error for LIMIT after a locking clause on a set operation
SELECT id FROM t UNION SELECT id FROM u FOR UPDATE LIMIT 1;
