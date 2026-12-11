-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
REPLACE IGNORE INTO users (id) VALUES (1);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
REPLACE INTO users (id, name) VALUES (1, 'John') ON DUPLICATE KEY UPDATE name = 'Updated';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
REPLACE HIGH_PRIORITY INTO users (id) VALUES (1);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
REPLACE QUICK INTO users (id) VALUES (1);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
REPLACE LOW_PRIORITY DELAYED INTO users (id) VALUES (1);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
REPLACE INTO users (id) SELECT 1 ON DUPLICATE KEY UPDATE id = 2;
