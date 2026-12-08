-- REGEXP_SUBSTR() basic matches
SELECT REGEXP_SUBSTR('abc123def', '[0-9]+') AS regexp_substr_basic;
SELECT REGEXP_SUBSTR('abc', 'x') AS regexp_substr_no_match;
SELECT REGEXP_SUBSTR('abcabc', 'b', 3) AS regexp_substr_from_pos;
SELECT REGEXP_SUBSTR('abcabc', 'b', 1, 2) AS regexp_substr_second_occurrence;
SELECT REGEXP_SUBSTR('abcabc', 'b', 1, 3) AS regexp_substr_no_third;
SELECT REGEXP_SUBSTR('abc', 'x*', 2) AS regexp_substr_empty_match;
SELECT REGEXP_SUBSTR('', 'x*') AS regexp_substr_empty_subject;
SELECT REGEXP_SUBSTR('héllo wörld', 'l+') AS regexp_substr_unicode;
SELECT REGEXP_SUBSTR('ABC', 'b') AS regexp_substr_default_ci;
SELECT REGEXP_SUBSTR('ABC', 'b', 1, 1, 'c') AS regexp_substr_case_sensitive;
SELECT REGEXP_SUBSTR('ABC', 'b', 1, 1, 'i') AS regexp_substr_ignore_case;
SELECT REGEXP_SUBSTR('a\nb', '^b', 1, 1, 'm') AS regexp_substr_multiline;
SELECT REGEXP_SUBSTR('a\nb', 'a.b', 1, 1, 'n') AS regexp_substr_dotall;
SELECT REGEXP_SUBSTR('xaa', '^a', 2) AS regexp_substr_anchor_from_pos;
SELECT REGEXP_SUBSTR('abc', 'c', 3) AS regexp_substr_pos_at_match;
SELECT REGEXP_SUBSTR('abc', 'x', 4) AS regexp_substr_pos_end_plus_one;
SELECT REGEXP_SUBSTR('abc', 'x', 1, 0) AS regexp_substr_occurrence_zero;
SELECT REGEXP_SUBSTR('abcabc', 'b', 1, -1) AS regexp_substr_occurrence_negative;
SELECT REGEXP_SUBSTR('ab12', '[[:digit:]]+') AS regexp_substr_posix_digit;
SELECT REGEXP_SUBSTR('ab12cd', '[^[:alpha:]]+') AS regexp_substr_posix_negated;
SELECT REGEXP_SUBSTR('aB c', '[[:upper:]]') AS regexp_substr_posix_upper_ci;
SELECT REGEXP_SUBSTR('aB c', '[[:upper:]]', 1, 1, 'c') AS regexp_substr_posix_upper_cs;
SELECT REGEXP_INSTR('ab12', '[[:digit:]]') AS regexp_instr_posix_digit;

-- REGEXP_SUBSTR() NULL handling
SELECT REGEXP_SUBSTR(NULL, 'a') AS regexp_substr_null_subject;
SELECT REGEXP_SUBSTR('a', NULL) AS regexp_substr_null_pattern;
SELECT REGEXP_SUBSTR('a', 'a', NULL) AS regexp_substr_null_position;
SELECT REGEXP_SUBSTR('a', 'a', 1, NULL) AS regexp_substr_null_occurrence;
SELECT REGEXP_SUBSTR('a', 'a', 1, 1, NULL) AS regexp_substr_null_match_type;

-- REGEXP_SUBSTR() folding past an unselected IF arm
SELECT IF(1 = 1, REGEXP_SUBSTR('abc', 'b'), REGEXP_SUBSTR('abc', '(')) AS regexp_substr_if_taken_arm;

-- REGEXP_SUBSTR() column operands, folding and aggregates
CREATE DATABASE IF NOT EXISTS fn_regexp_substr_cols;
CREATE TEMPORARY TABLE fn_regexp_substr_cols.probe (id INT PRIMARY KEY, s VARCHAR(20), p VARCHAR(20), b VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin, n INT);
INSERT INTO fn_regexp_substr_cols.probe VALUES (1, 'Apple', 'p+', 'Apple', 1), (2, 'banana', 'an', 'banana', 2), (3, NULL, 'x', NULL, 1), (4, 'xyz', NULL, 'xyz', 1), (5, 'Hello World', 'o', 'hello world', 3), (6, 'a1', '\\d', 'A1', 1);
SELECT id, REGEXP_SUBSTR(s, p) AS rs_plain, REGEXP_SUBSTR(s, p, 1, n) AS rs_occurrence FROM fn_regexp_substr_cols.probe ORDER BY id;
SELECT id, REGEXP_SUBSTR(b, 'APPLE') AS rs_bin_column_literal, REGEXP_SUBSTR(s, 'APPLE') AS rs_ci_column_literal FROM fn_regexp_substr_cols.probe ORDER BY id;
SELECT COUNT(REGEXP_SUBSTR(s, 'an')) AS counted, MAX(REGEXP_SUBSTR(s, 'an')) AS max_match FROM fn_regexp_substr_cols.probe;
SELECT id, REGEXP_SUBSTR(s, 'an') AS rs_over, MAX(REGEXP_SUBSTR(s, 'an')) OVER () AS max_over FROM fn_regexp_substr_cols.probe ORDER BY id;
DROP TEMPORARY TABLE fn_regexp_substr_cols.probe;
