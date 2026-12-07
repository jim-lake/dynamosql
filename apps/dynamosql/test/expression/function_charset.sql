-- Test CHARSET()
SELECT CHARSET('test') AS charset_test;
SELECT CHARSET(123) AS charset_num;
SELECT CHARSET(NULL) AS charset_null;

-- Test COLLATION()
SELECT COLLATION('test') AS collation_test;
SELECT COLLATION(123) AS collation_num;
SELECT COLLATION(NULL) AS collation_null;

-- Test BIT_LENGTH()
SELECT BIT_LENGTH('test') AS bit_length_test;
SELECT BIT_LENGTH('') AS bit_length_empty;
SELECT BIT_LENGTH(NULL) AS bit_length_null;
SELECT BIT_LENGTH('hello') AS bit_length_hello;

-- Test SOUNDEX()
SELECT SOUNDEX('Hello') AS soundex_hello;
SELECT SOUNDEX('World') AS soundex_world;
SELECT SOUNDEX('') AS soundex_empty;
SELECT SOUNDEX(NULL) AS soundex_null;
SELECT SOUNDEX('Robert') AS soundex_robert;
SELECT SOUNDEX('Rupert') AS soundex_rupert;

-- Test QUOTE()
SELECT QUOTE('test') AS quote_test;
SELECT QUOTE("Don't") AS quote_apostrophe;
SELECT QUOTE(NULL) AS quote_null;
SELECT QUOTE('') AS quote_empty;
SELECT QUOTE(123) AS quote_num;

CREATE DATABASE IF NOT EXISTS fn_charset_cols;
CREATE TEMPORARY TABLE fn_charset_cols.probe (id INT PRIMARY KEY, s VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci, b VARBINARY(20), n INT);
INSERT INTO fn_charset_cols.probe VALUES (1, 'abc', 'abc', 5), (2, NULL, NULL, NULL);
SELECT id, CHARSET(s) AS cs, COLLATION(s) AS cl, CHARSET(b) AS cb, COLLATION(b) AS cbl, CHARSET(n) AS cn FROM fn_charset_cols.probe ORDER BY id;
DROP TEMPORARY TABLE fn_charset_cols.probe;
