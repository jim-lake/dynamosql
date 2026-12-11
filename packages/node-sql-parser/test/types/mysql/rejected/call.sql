-- reason: MySQL 8.4 rejects named parameters (:name) with error 1064 (syntax error)
CALL my_proc(:param1, :param2);
-- reason: MySQL 8.4 rejects named parameters (:name) with error 1064 (syntax error)
CALL my_proc(1, 'test', NULL, TRUE, @var, :param, col, func(), (1+2));
