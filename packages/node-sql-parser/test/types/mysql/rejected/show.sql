-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW MASTER LOGS;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW BINLOG EVENTS FROM users;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW BINLOG EVENTS IN 'mysql-bin.000001' FROM users LIMIT 10;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW BINLOG EVENTS NOT IN 'mysql-bin.000001';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW MASTER STATUS;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW SLAVE STATUS;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SHOW BINLOG EVENTS FROM 4 OFFSET 2;
