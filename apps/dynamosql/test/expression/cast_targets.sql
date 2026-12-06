-- CONVERT with a numeric target
SELECT CONVERT(42.5, SIGNED) AS c_signed;
SELECT CONVERT('17', UNSIGNED) AS c_unsigned;
SELECT CONVERT(3.25, DECIMAL(5,1)) AS c_decimal;
SELECT CONVERT(2.5, DOUBLE) AS c_double;

-- Two-word integer and double targets
SELECT CAST(42.7 AS SIGNED INTEGER) AS t_signed_integer;
SELECT CAST('42' AS UNSIGNED INTEGER) AS t_unsigned_integer;
SELECT CAST(1.25 AS DOUBLE PRECISION) AS t_double_precision;

-- NULL operands for each target
SELECT CAST(NULL AS SIGNED) AS n_signed;
SELECT CAST(NULL AS CHAR(4)) AS n_char;
SELECT CAST(NULL AS DATE) AS n_date;
SELECT CAST(NULL AS TIME(3)) AS n_time;
SELECT CAST(NULL AS DATETIME) AS n_datetime;

-- DECIMAL with non-finite text
SELECT CAST('-Infinity' AS DECIMAL(6,2)) AS inf_neg;

-- BINARY with and without length
SELECT CAST('abc' AS BINARY) AS b_bare;
SELECT CAST('abcdef' AS BINARY(3)) AS b_truncate;
SELECT CAST('ab' AS BINARY(4)) AS b_pad;
SELECT CAST(12 AS BINARY(4)) AS b_number_pad;
SELECT CAST(1.5 AS BINARY(2)) AS b_decimal_truncate;
SELECT CAST(TRUE AS BINARY) AS b_bool;
SELECT CAST(NULL AS BINARY(3)) AS b_null;

-- YEAR: valid, out of range, and two-digit text
SELECT CAST(2024 AS YEAR) AS y_valid;
SELECT CAST(0 AS YEAR) AS y_zero;
SELECT CAST(1900 AS YEAR) AS y_below_range;
SELECT CAST(2156 AS YEAR) AS y_above_range;
SELECT CAST(2024.7 AS YEAR) AS y_round_up;
SELECT CAST(24 AS YEAR) AS y_two_digit_low;
SELECT CAST(70 AS YEAR) AS y_two_digit_70;
SELECT CAST(69 AS YEAR) AS y_two_digit_69;
SELECT CAST(99 AS YEAR) AS y_two_digit_99;
SELECT CAST('70' AS YEAR) AS y_text_70;
SELECT CAST('0' AS YEAR) AS y_text_zero;
SELECT CAST('1.5' AS YEAR) AS y_text_decimal;
SELECT CAST(' 2024abc' AS YEAR) AS y_text_prefix;
SELECT CAST('abc' AS YEAR) AS y_text_invalid;
SELECT CAST('2156' AS YEAR) AS y_text_above_range;

-- FLOAT and REAL
SELECT CAST(1234567.89 AS FLOAT) AS f_single_round;
SELECT CAST(1.0000001 AS FLOAT(10)) AS f_precision_arg;
SELECT CAST(1e-50 AS FLOAT) AS f_underflow;
SELECT CAST('abc' AS FLOAT) AS f_text_invalid;
SELECT CAST(1.25 AS REAL) AS r_real;

-- CONVERT ... USING charset
SELECT CONVERT('abc' USING binary) AS cu_binary;
SELECT CONVERT(12 USING binary) AS cu_binary_number;
SELECT CONVERT('héllo' USING utf8mb4) AS cu_utf8mb4;
SELECT CONVERT('héllo' USING utf8mb3) AS cu_utf8mb3;
SELECT CONVERT('héllo€' USING latin1) AS cu_latin1;
SELECT CONVERT('héllo€' USING ascii) AS cu_ascii;
SELECT CONVERT(1.5e0 USING latin1) AS cu_latin1_number;

