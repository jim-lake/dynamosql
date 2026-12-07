-- REGEXP_INSTR() basic positions
SELECT REGEXP_INSTR('abc', 'b') AS regexp_instr_basic;
SELECT REGEXP_INSTR('abc', 'x') AS regexp_instr_no_match;
SELECT REGEXP_INSTR('abcabc', 'b', 3) AS regexp_instr_from_pos;
SELECT REGEXP_INSTR('abcabc', 'b', 1, 2) AS regexp_instr_second_occurrence;
SELECT REGEXP_INSTR('abcabc', 'b', 1, 3) AS regexp_instr_no_third;
SELECT REGEXP_INSTR('abcabc', 'bc', 1, 1, 1) AS regexp_instr_return_end;
SELECT REGEXP_INSTR('abcabc', 'bc', 1, 2, 1) AS regexp_instr_return_end_second;
SELECT REGEXP_INSTR('abc', 'x*', 2) AS regexp_instr_empty_match_middle;
SELECT REGEXP_INSTR('', 'x*') AS regexp_instr_empty_subject;
SELECT REGEXP_INSTR('héllo', 'l') AS regexp_instr_unicode_char;
SELECT REGEXP_INSTR('héllo', 'l', 1, 1, 1) AS regexp_instr_unicode_end;
SELECT REGEXP_INSTR('a\nb', '^b', 1, 1, 0, 'm') AS regexp_instr_multiline;
SELECT REGEXP_INSTR('a\nb', 'a.b', 1, 1, 0, 'n') AS regexp_instr_dotall;
SELECT REGEXP_INSTR('ABC', 'b') AS regexp_instr_default_ci;
SELECT REGEXP_INSTR('ABC', 'b', 1, 1, 0, 'c') AS regexp_instr_case_sensitive;
SELECT REGEXP_INSTR('ABC', 'b', 1, 1, 0, 'i') AS regexp_instr_ignore_case;

-- REGEXP_INSTR() NULL handling
SELECT REGEXP_INSTR(NULL, 'a') AS regexp_instr_null_subject;
SELECT REGEXP_INSTR('a', NULL) AS regexp_instr_null_pattern;
SELECT REGEXP_INSTR('a', 'a', NULL) AS regexp_instr_null_position;
SELECT REGEXP_INSTR('a', 'a', 1, NULL) AS regexp_instr_null_occurrence;
SELECT REGEXP_INSTR('a', 'a', 1, 1, NULL) AS regexp_instr_null_return;

-- REGEXP_INSTR() column operands, folding and aggregates
CREATE DATABASE IF NOT EXISTS fn_regexp_instr_cols;
CREATE TEMPORARY TABLE fn_regexp_instr_cols.probe (id INT PRIMARY KEY, s VARCHAR(20), p VARCHAR(20), b VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin, n INT);
INSERT INTO fn_regexp_instr_cols.probe VALUES (1, 'Apple', 'p', 'Apple', 1), (2, 'banana', 'an', 'banana', 2), (3, NULL, 'x', NULL, 1), (4, 'xyz', NULL, 'xyz', 1), (5, 'Hello World', 'o', 'hello world', 3), (6, 'a1', '\\d', 'A1', 1);
SELECT id, REGEXP_INSTR(s, p) AS ri_plain, REGEXP_INSTR(s, p, 1, n) AS ri_occurrence FROM fn_regexp_instr_cols.probe ORDER BY id;
SELECT id, REGEXP_INSTR(s, p, 1, 1, 1) AS ri_end FROM fn_regexp_instr_cols.probe ORDER BY id;
SELECT id, REGEXP_INSTR(b, 'APPLE') AS ri_bin_column_literal, REGEXP_INSTR(s, 'APPLE') AS ri_ci_column_literal FROM fn_regexp_instr_cols.probe ORDER BY id;
SELECT SUM(REGEXP_INSTR(s, 'an')) AS sum_positions, COUNT(REGEXP_INSTR(s, 'an')) AS counted FROM fn_regexp_instr_cols.probe;
SELECT id, REGEXP_INSTR(s, 'an') AS ri_over, SUM(REGEXP_INSTR(s, 'an')) OVER () AS total_positions FROM fn_regexp_instr_cols.probe ORDER BY id;
DROP TEMPORARY TABLE fn_regexp_instr_cols.probe;
