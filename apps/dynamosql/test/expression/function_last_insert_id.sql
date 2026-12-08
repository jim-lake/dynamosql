SELECT LAST_INSERT_ID() AS fresh_id;
SELECT LAST_INSERT_ID(5) AS set_id;
SELECT LAST_INSERT_ID() AS kept_id;
SELECT LAST_INSERT_ID(NULL) AS null_arg;
SELECT LAST_INSERT_ID() AS after_null;
SELECT LAST_INSERT_ID(1.7) AS rounded_arg;
SELECT LAST_INSERT_ID() AS after_rounded;
SELECT LAST_INSERT_ID(-1) AS negative_arg;
SELECT LAST_INSERT_ID() AS after_negative;
SELECT LAST_INSERT_ID(42) + 1 AS arithmetic_arg;
SELECT LAST_INSERT_ID() AS after_arithmetic;

SELECT @@last_insert_id AS session_last_insert_id;

SELECT LAST_INSERT_ID(9);
SELECT @@last_insert_id AS a, @@session.last_insert_id AS b;
SET @@last_insert_id = 4;
SELECT LAST_INSERT_ID() AS a, @@last_insert_id AS b;
SELECT @@last_insert_id AS b, LAST_INSERT_ID(x) AS a FROM (SELECT 5 AS x UNION ALL SELECT 6) AS t;
