CREATE DATABASE IF NOT EXISTS div_fields;
USE div_fields;

CREATE TEMPORARY TABLE div_fields_src (v VARCHAR(10), w VARCHAR(3), c CHAR(5), x TEXT, vb VARBINARY(8), i INT, d DECIMAL(5,2), d30 DECIMAL(30,0), e10 DECIMAL(30,10), u8 BIGINT UNSIGNED, s1 VARCHAR(1));

SELECT CAST(v AS UNSIGNED) AS a0, v DIV 1 AS a1, w DIV 1 AS a2, c DIV 1 AS a3, x DIV 1 AS a4, vb DIV 1 AS a5, 1 DIV v AS b1, 1 DIV w AS b2, 1 DIV c AS b3, i DIV v AS b4, d DIV v AS b5, v DIV d AS b6, v DIV v AS b7, '123' DIV 1 AS b8, 1 DIV '123' AS b9, '12.5' DIV 1 AS b10, 1 DIV '1.25' AS b11, CONCAT('1','2') DIV 1 AS b12, 1 DIV CONCAT('1','2') AS b13 FROM div_fields_src;
SELECT d30 DIV e10 AS q1, e10 DIV d30 AS q2, d30 DIV d30 AS q3, d DIV 1 AS q4, 1 DIV d AS q5 FROM div_fields_src;
SELECT u8 DIV 1 AS q6, 1 DIV u8 AS q7, u8 DIV v AS q8, v DIV u8 AS q9 FROM div_fields_src;
SELECT i DIV s1 AS q11, 1 DIV 1.5 AS q12, s1 DIV s1 AS q13 FROM div_fields_src;

DROP TEMPORARY TABLE div_fields_src;
DROP DATABASE div_fields;
