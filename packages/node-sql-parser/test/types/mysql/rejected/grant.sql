-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT PROXY ON 'user1'@'localhost' TO 'user2'@'localhost' WITH ADMIN OPTION;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT role1 TO user1 WITH GRANT OPTION;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT SELECT ON db.* TO u WITH ADMIN OPTION;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT SELECT ON db.* TO CURRENT_USER@'h';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT SELECT ON db.* TO CURRENT_USER()@'h';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT PROXY ON CURRENT_USER@'h' TO CURRENT_USER;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
GRANT SELECT ON db.* TO CURRENT_USER WITH ADMIN OPTION;
