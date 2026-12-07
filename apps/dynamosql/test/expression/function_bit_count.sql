-- BIT_COUNT() tests
SELECT BIT_COUNT(0) AS bit_count_zero;
SELECT BIT_COUNT(1) AS bit_count_one;
SELECT BIT_COUNT(7) AS bit_count_seven;
SELECT BIT_COUNT(255) AS bit_count_255;
SELECT BIT_COUNT(64) AS bit_count_64;
SELECT BIT_COUNT(-1) AS bit_count_neg1;
SELECT BIT_COUNT(-5) AS bit_count_neg5;
SELECT BIT_COUNT(NULL) AS bit_count_null;
SELECT BIT_COUNT('15') AS bit_count_string;
SELECT BIT_COUNT(3.7) AS bit_count_float;

CREATE DATABASE IF NOT EXISTS fn_bit_count_cols;
CREATE TEMPORARY TABLE fn_bit_count_cols.probe (id INT PRIMARY KEY, b BIGINT, u BIGINT UNSIGNED, d DECIMAL(10,2), s VARCHAR(20), x DOUBLE);
INSERT INTO fn_bit_count_cols.probe VALUES (1, 9223372036854775807, 18446744073709551615, 3.25, '255', 7.5), (2, -9223372036854775808, 0, NULL, NULL, NULL), (3, 9007199254740993, 1, -1.5, 'abc', -2);
SELECT id, BIT_COUNT(b) AS bc_big, BIT_COUNT(u) AS bc_unsigned, BIT_COUNT(d) AS bc_dec, BIT_COUNT(s) AS bc_str, BIT_COUNT(x) AS bc_dbl FROM fn_bit_count_cols.probe ORDER BY id;
SELECT SUM(BIT_COUNT(b)) AS total_bits FROM fn_bit_count_cols.probe;
DROP TEMPORARY TABLE fn_bit_count_cols.probe;
