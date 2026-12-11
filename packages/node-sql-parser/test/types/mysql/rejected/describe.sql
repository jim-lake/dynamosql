-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
DESCRIBE "quoted_table";
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
DESC "quoted_table";
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
DESCRIBE 'single_quoted';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
DESC 'single_quoted';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
DESC mydb.users.id;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
DESC select;
