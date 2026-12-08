-- TRUNCATE tests
SELECT TRUNCATE(1.999, 1) AS truncate_1;
SELECT TRUNCATE(1.999, 0) AS truncate_0;
SELECT TRUNCATE(1.999, 2) AS truncate_2;
SELECT TRUNCATE(-1.999, 1) AS truncate_neg;
SELECT TRUNCATE(122, -2) AS truncate_neg_dec;
SELECT TRUNCATE(10.28, 1) AS truncate_simple;
SELECT TRUNCATE(10.28*100, 0) AS truncate_expr;
SELECT TRUNCATE(NULL, 1) AS truncate_null;
SELECT TRUNCATE(1.999, NULL) AS truncate_null_dec;

-- RAND tests (check range only, not exact values)
SELECT RAND() >= 0 AND RAND() <= 1 AS rand_range;
SELECT RAND(1) >= 0 AND RAND(1) <= 1 AS rand_seed_range;
SELECT RAND(1) = RAND(1) AS rand_seed_same;
SELECT RAND(2) != RAND(3) AS rand_seed_diff;
SELECT RAND(NULL) >= 0 AND RAND(NULL) <= 1 AS rand_null;

CREATE DATABASE IF NOT EXISTS fn_truncate_cols;
CREATE TEMPORARY TABLE fn_truncate_cols.probe (id INT PRIMARY KEY, b BIGINT, d DECIMAL(10,3), x DOUBLE, places INT);
INSERT INTO fn_truncate_cols.probe VALUES (1, 9223372036854775807, 12.345, 1.99, 2), (2, -1234567, -9.999, -0.55, -2), (3, NULL, NULL, NULL, NULL), (4, 1500, 2.5, 3.456, 0);
SELECT id, TRUNCATE(b, places) AS t_big, TRUNCATE(d, places) AS t_dec, TRUNCATE(x, places) AS t_dbl FROM fn_truncate_cols.probe ORDER BY id;
SELECT id, TRUNCATE(b, -3) AS t_big_neg, TRUNCATE(d, 1) AS t_dec_fixed FROM fn_truncate_cols.probe ORDER BY id;
SELECT SUM(TRUNCATE(d, 1)) AS sum_trunc_dec FROM fn_truncate_cols.probe;
SELECT SUM(TRUNCATE(12.345, 1)) AS sum_trunc_literal;
SELECT TRUNCATE(c, 1) AS a, TRUNCATE(c, 0) AS b, TRUNCATE(c, -1) AS d, TRUNCATE(c, 7) AS e FROM (SELECT CAST(12.345 AS DECIMAL(10,3)) AS c) AS t;
SELECT TRUNCATE(12.345, 1) AS lit_1, TRUNCATE(12.345, 0) AS lit_0, TRUNCATE(12.345, 5) AS lit_5;
SELECT TRUNCATE(c, 0) AS z FROM (SELECT CAST(0.123 AS DECIMAL(3,3)) AS c) AS t;
SELECT SUM(TRUNCATE(12.345, 1)) OVER () AS w FROM (SELECT 1 AS x UNION ALL SELECT 2) AS t;
DROP TEMPORARY TABLE fn_truncate_cols.probe;
