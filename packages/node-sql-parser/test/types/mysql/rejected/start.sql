-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION ISOLATION LEVEL READ COMMITTED;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION ISOLATION LEVEL REPEATABLE READ;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION ISOLATION LEVEL SERIALIZABLE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION READ ONLY, ISOLATION LEVEL SERIALIZABLE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION READ ONLY, READ WRITE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION NOT DEFERRABLE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION WORK;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
START TRANSACTION, READ ONLY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BEGIN takes no TRANSACTION keyword (only START TRANSACTION does)
BEGIN TRANSACTION;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BEGIN does not accept an access mode
BEGIN READ ONLY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BEGIN does not accept an access mode
BEGIN READ WRITE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BEGIN does not accept an isolation level
BEGIN ISOLATION LEVEL SERIALIZABLE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BEGIN does not accept WITH CONSISTENT SNAPSHOT
BEGIN WITH CONSISTENT SNAPSHOT;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because BEGIN WORK does not accept an access mode
BEGIN WORK READ ONLY;
