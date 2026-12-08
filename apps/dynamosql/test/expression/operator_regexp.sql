-- REGEXP / RLIKE static operands
SELECT 'abc' REGEXP 'b' AS regexp_static_match;
SELECT 'abc' REGEXP '^b' AS regexp_static_anchor_miss;
SELECT 'abc' RLIKE '^a.c$' AS rlike_static_anchor_hit;
SELECT 'abc' NOT REGEXP 'x' AS not_regexp_static_no_match;
SELECT 'abc' NOT RLIKE 'b' AS not_rlike_static_match;
SELECT 'ABC' REGEXP 'abc' AS regexp_default_ci;
SELECT 'a1b22c' REGEXP '[0-9]{2}' AS regexp_repeat;
SELECT 'héllo' REGEXP '^h.llo$' AS regexp_unicode_dot;
SELECT 'x9' REGEXP '[[:digit:]]' AS regexp_posix_digit;
SELECT 'xy' REGEXP '[[:digit:]]' AS regexp_posix_digit_miss;
SELECT 'ab' NOT REGEXP '^[^[:alpha:]]+$' AS not_regexp_posix_negated;
SELECT 'a_b' RLIKE '^[[:alnum:]_]+$' AS rlike_posix_combined;

-- REGEXP / RLIKE NULL handling
SELECT NULL REGEXP 'a' AS regexp_null_subject;
SELECT NULL RLIKE 'a' AS rlike_null_subject;
SELECT NULL NOT REGEXP 'a' AS not_regexp_null_subject;

-- REGEXP / RLIKE column operands and case sensitivity by collation
CREATE DATABASE IF NOT EXISTS op_regexp_cols;
CREATE TEMPORARY TABLE op_regexp_cols.probe (id INT PRIMARY KEY, s VARCHAR(20), p VARCHAR(20), b VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin);
INSERT INTO op_regexp_cols.probe VALUES (1, 'Apple', '^a', 'Apple'), (2, 'banana', 'an{2}', 'banana'), (3, NULL, 'x', NULL), (4, 'xyz', NULL, 'xyz'), (5, 'Hello World', 'o w', 'hello world'), (6, 'a1', '\\d', 'A1');
SELECT id, s REGEXP p AS re_col_pattern, s RLIKE 'APPLE' AS rl_col_subject FROM op_regexp_cols.probe ORDER BY id;
SELECT id, s NOT REGEXP p AS nre_col_pattern FROM op_regexp_cols.probe ORDER BY id;
SELECT id, s REGEXP '^a' AS re_ci_literal, b REGEXP '^a' AS re_cs_column FROM op_regexp_cols.probe ORDER BY id;
SELECT id, b REGEXP 'APPLE' AS re_bin_column_literal FROM op_regexp_cols.probe ORDER BY id;
SELECT id, s REGEXP b AS re_ci_column_pair FROM op_regexp_cols.probe ORDER BY id;
SELECT SUM(s REGEXP 'an') AS matched_rows, COUNT(s NOT RLIKE 'an') AS unmatched_rows FROM op_regexp_cols.probe;
SELECT id, s REGEXP 'an' AS re_over, SUM(s REGEXP 'an') OVER () AS total_matches FROM op_regexp_cols.probe ORDER BY id;
DROP TEMPORARY TABLE op_regexp_cols.probe;
