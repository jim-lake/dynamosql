CREATE DATABASE IF NOT EXISTS leaf_values;
USE leaf_values;
-- Hex, bit and charset-introduced literals
SELECT x'41' AS result;
SELECT x'4142434445' AS result;
SELECT x'' AS result;
SELECT 0x41 AS result;
SELECT 0x123 AS result;
SELECT 0x4142434445464748 AS result;
SELECT b'101' AS result;
SELECT b'1111111100' AS result;
SELECT b'100000000' AS result;
SELECT 0b101 AS result;
SELECT b'' AS result;
SELECT _utf8mb4'abc' AS result;
SELECT N'abc' AS result;
SELECT N'a''b' AS result;
-- User variable types after SET
SET @leaf_int = 5;
SELECT @leaf_int AS result;
SET @leaf_dec = 2.50;
SELECT @leaf_dec AS result;
SET @leaf_str = 'x';
SELECT @leaf_str AS result;
SET @leaf_null = NULL;
SELECT @leaf_null AS result;
SET @leaf_str = 'abc';
SELECT CHAR_LENGTH(@leaf_str) AS result;
-- Unset user variable reads NULL
SELECT @leaf_unset_variable AS result;
-- Assignment inside SELECT across rows of a temporary table
CREATE TEMPORARY TABLE leaf_rows (id INT, v INT);
INSERT INTO leaf_rows VALUES (1, 10), (2, 20), (3, 30);
SET @leaf_running = 0;
SELECT id, (@leaf_running := @leaf_running + v) AS result FROM leaf_rows ORDER BY id;
DROP TEMPORARY TABLE leaf_rows;
-- System variables by type
SELECT @@sql_mode IS NOT NULL AS result;
SELECT @@session.group_concat_max_len AS result;
SELECT @@global.group_concat_max_len AS result;
SET @@session.time_zone = '+00:00';
SELECT @@session.time_zone AS result;
