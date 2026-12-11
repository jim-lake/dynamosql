-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT SQL_CACHE * FROM users;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users WHERE id = :id;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users WHERE data @> '{"name": "John"}';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users WHERE data <@ '{"name": "John"}';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users WHERE data ? 'name';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM "users" WHERE "id" = 1;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users WHERE created_at = DATETIME '2024-01-01 12:00:00';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users LIMIT 10 FOR UPDATE WAIT 5;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users LIMIT 10 LOCK IN SHARE MODE NOWAIT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users LIMIT 10 LOCK IN SHARE MODE SKIP LOCKED;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT * FROM users LIMIT 10 LOCK IN SHARE MODE WAIT 5;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
EXPLAIN SELECT PASSWORD(password) FROM users;
