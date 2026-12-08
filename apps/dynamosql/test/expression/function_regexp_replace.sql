-- REGEXP_REPLACE() basic replacements
SELECT REGEXP_REPLACE('abc123def', '[0-9]+', '#') AS regexp_replace_basic;
SELECT REGEXP_REPLACE('abc', 'x', 'y') AS regexp_replace_no_match;
SELECT REGEXP_REPLACE('abcabc', 'b', 'X') AS regexp_replace_all;
SELECT REGEXP_REPLACE('abcabc', 'b', 'X', 1, 2) AS regexp_replace_second_occurrence;
SELECT REGEXP_REPLACE('abcabc', 'b', 'X', 3) AS regexp_replace_from_pos;
SELECT REGEXP_REPLACE('abcabc', 'b', 'X', 1, 0) AS regexp_replace_occurrence_zero;
SELECT REGEXP_REPLACE('abcabc', 'b', 'X', 1, -1) AS regexp_replace_occurrence_negative;
SELECT REGEXP_REPLACE('abc', 'c', 'X', 4) AS regexp_replace_pos_end_plus_one;
SELECT REGEXP_REPLACE('xaa', '^a', 'Y', 2) AS regexp_replace_anchor_from_pos;
SELECT REGEXP_REPLACE('abc', 'x*', '-') AS regexp_replace_empty_matches;
SELECT REGEXP_REPLACE('', 'x*', '-') AS regexp_replace_empty_subject;
SELECT REGEXP_REPLACE('héllo', 'l', 'L') AS regexp_replace_unicode;
SELECT REGEXP_REPLACE('ABC', 'b', 'x') AS regexp_replace_default_ci;
SELECT REGEXP_REPLACE('ABC', 'b', 'x', 1, 0, 'c') AS regexp_replace_case_sensitive;
SELECT REGEXP_REPLACE('ABC', 'b', 'x', 1, 0, 'i') AS regexp_replace_ignore_case;
SELECT REGEXP_REPLACE('a\nb', '^b', 'X', 1, 0, 'm') AS regexp_replace_multiline;
SELECT REGEXP_REPLACE('a\nb', 'a.b', 'X', 1, 0, 'n') AS regexp_replace_dotall;
SELECT REGEXP_REPLACE('a1b2', '[[:digit:]]', '#') AS regexp_replace_posix_digit;
SELECT REGEXP_REPLACE('Ab C', '[[:space:][:upper:]]', '_') AS regexp_replace_posix_combined;
SELECT REGEXP_REPLACE('aB', '[[:upper:]]', 'x', 1, 0, 'c') AS regexp_replace_posix_upper_cs;

-- REGEXP_REPLACE() replacement templates
SELECT REGEXP_REPLACE('john smith', '([a-z]+) ([a-z]+)', '$2, $1') AS regexp_replace_backref_swap;
SELECT REGEXP_REPLACE('abc', 'b', '[$0]') AS regexp_replace_whole_match;
SELECT REGEXP_REPLACE('abc', 'b', '\\$') AS regexp_replace_escaped_dollar;
SELECT REGEXP_REPLACE('abc', '(b)', '$1$1') AS regexp_replace_repeated_group;
SELECT REGEXP_REPLACE('abc', 'b', 'X\\Y') AS regexp_replace_backslash_escape;

-- REGEXP_REPLACE() NULL handling
SELECT REGEXP_REPLACE(NULL, 'a', 'b') AS regexp_replace_null_subject;
SELECT REGEXP_REPLACE('a', NULL, 'b') AS regexp_replace_null_pattern;
SELECT REGEXP_REPLACE('a', 'a', NULL) AS regexp_replace_null_replacement;
SELECT REGEXP_REPLACE('a', 'a', 'b', NULL) AS regexp_replace_null_position;
SELECT REGEXP_REPLACE('a', 'a', 'b', 1, NULL) AS regexp_replace_null_occurrence;
SELECT REGEXP_REPLACE('a', 'a', 'b', 1, 0, NULL) AS regexp_replace_null_match_type;
SELECT REGEXP_REPLACE('abc', 'x', NULL) AS regexp_replace_null_replacement_no_match;

-- REGEXP_REPLACE() folding past an unselected IF arm
SELECT IF(1 = 1, REGEXP_REPLACE('abc', 'b', 'X'), REGEXP_REPLACE('abc', '(', 'X')) AS regexp_replace_if_taken_arm;

-- REGEXP_REPLACE() column operands, folding and aggregates
CREATE DATABASE IF NOT EXISTS fn_regexp_replace_cols;
CREATE TEMPORARY TABLE fn_regexp_replace_cols.probe (id INT PRIMARY KEY, s VARCHAR(20), p VARCHAR(20), r VARCHAR(10), b VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin, n INT);
INSERT INTO fn_regexp_replace_cols.probe VALUES (1, 'Apple', 'p', '#', 'Apple', 1), (2, 'banana', 'an', '[$0]', 'banana', 2), (3, NULL, 'x', 'y', NULL, 1), (4, 'xyz', NULL, 'z', 'xyz', 1), (5, 'Hello World', 'o', NULL, 'hello world', 3), (6, 'a1', '\\d', '<\\0>', 'A1', 1);
SELECT id, REGEXP_REPLACE(s, p, r) AS rr_plain, REGEXP_REPLACE(s, p, r, 1, n) AS rr_occurrence FROM fn_regexp_replace_cols.probe ORDER BY id;
SELECT id, REGEXP_REPLACE(b, 'APPLE', 'x') AS rr_bin_column_literal, REGEXP_REPLACE(s, 'APPLE', 'x') AS rr_ci_column_literal FROM fn_regexp_replace_cols.probe ORDER BY id;
SELECT COUNT(REGEXP_REPLACE(s, 'an', 'AN')) AS counted, MAX(REGEXP_REPLACE(s, 'an', 'AN')) AS max_result, GROUP_CONCAT(REGEXP_REPLACE(s, 'an', 'AN') ORDER BY id) AS joined FROM fn_regexp_replace_cols.probe;
SELECT id, REGEXP_REPLACE(s, 'an', 'AN') AS rr_over, MAX(REGEXP_REPLACE(s, 'an', 'AN')) OVER () AS max_over FROM fn_regexp_replace_cols.probe ORDER BY id;
DROP TEMPORARY TABLE fn_regexp_replace_cols.probe;
