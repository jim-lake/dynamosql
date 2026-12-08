-- REGEXP_LIKE() basic matching
SELECT REGEXP_LIKE('abc', 'b') AS regexp_like_match;
SELECT REGEXP_LIKE('abc', '^b') AS regexp_like_anchor_miss;
SELECT REGEXP_LIKE('abc', '^a.c$') AS regexp_like_anchor_hit;
SELECT REGEXP_LIKE('abc', 'x') AS regexp_like_no_match;
SELECT REGEXP_LIKE('', '^$') AS regexp_like_empty;
SELECT REGEXP_LIKE('a1b22c', '[0-9]{2}') AS regexp_like_repeat;
SELECT REGEXP_LIKE('foo.bar', 'o\\.b') AS regexp_like_escaped_dot;
SELECT REGEXP_LIKE('ABC', 'abc') AS regexp_like_default_ci;
SELECT REGEXP_LIKE('ABC', 'abc', 'c') AS regexp_like_case_sensitive;
SELECT REGEXP_LIKE('ABC', 'abc', 'i') AS regexp_like_ignore_case;
SELECT REGEXP_LIKE('ABC', 'abc', 'ci') AS regexp_like_last_wins;
SELECT REGEXP_LIKE('a\nb', 'a.b', 'n') AS regexp_like_dotall;
SELECT REGEXP_LIKE('a\nb', 'a.b') AS regexp_like_dot_no_newline;
SELECT REGEXP_LIKE('a\nb', '^b', 'm') AS regexp_like_multiline;
SELECT REGEXP_LIKE('a\nb', '^b') AS regexp_like_no_multiline;
SELECT REGEXP_LIKE('a', 'a', 'u') AS regexp_like_unicode_flag;
SELECT REGEXP_LIKE('a', 'a', '') AS regexp_like_empty_match_type;
SELECT REGEXP_LIKE('A', 'a', 'ci') AS regexp_like_ci_expr_flag;

-- REGEXP_LIKE() POSIX bracket classes
SELECT REGEXP_LIKE('aZ5 _é', '[[:alpha:]]') AS posix_alpha_mixed;
SELECT REGEXP_LIKE('5', '[[:alpha:]]') AS posix_alpha_miss;
SELECT REGEXP_LIKE('aZ5 _é', '[[:digit:]]') AS posix_digit_mixed;
SELECT REGEXP_LIKE('aZ5 _é', '[[:space:]]') AS posix_space_mixed;
SELECT REGEXP_LIKE('aZ5 _é', '[[:lower:]]') AS posix_lower_mixed;
SELECT REGEXP_LIKE('aZ5 _é', '[[:upper:]]') AS posix_upper_mixed;
SELECT REGEXP_LIKE('aZ5 _é', '[[:punct:]]') AS posix_punct_mixed;
SELECT REGEXP_LIKE('$', '[[:punct:]]') AS posix_punct_dollar_miss;
SELECT REGEXP_LIKE('aZ5 _é', '[[:alnum:]]') AS posix_alnum_mixed;
SELECT REGEXP_LIKE('g', '[[:xdigit:]]') AS posix_xdigit_miss;
SELECT REGEXP_LIKE('aF9', '^[[:xdigit:]]+$') AS posix_xdigit_hit;
SELECT REGEXP_LIKE(' ', '[[:blank:]]') AS posix_blank_hit;
SELECT REGEXP_LIKE('a', '[[:cntrl:]]') AS posix_cntrl_miss;
SELECT REGEXP_LIKE('aZ5 _é', '[[:graph:]]') AS posix_graph_mixed;
SELECT REGEXP_LIKE(' ', '[[:graph:]]') AS posix_graph_space_miss;
SELECT REGEXP_LIKE(' ', '[[:print:]]') AS posix_print_space_hit;
SELECT REGEXP_LIKE('aZ5 _é', '[[:print:]]') AS posix_print_mixed;
SELECT REGEXP_LIKE('aZ5 _é', '^[[:alnum:][:space:]_é]+$') AS posix_combined_set;
SELECT REGEXP_LIKE('a-1', '^[[:alpha:]-]+$') AS posix_with_literal_dash_miss;
SELECT REGEXP_LIKE('a-', '^[[:alpha:]-]+$') AS posix_with_literal_dash_hit;
SELECT REGEXP_LIKE('b', '[a[:digit:]]') AS posix_with_literal_miss;
SELECT REGEXP_LIKE('5', '[a[:digit:]]') AS posix_with_literal_digit_hit;
SELECT REGEXP_LIKE('a1', '^[^[:alpha:]]') AS posix_negated_miss;
SELECT REGEXP_LIKE('1a', '^[^[:alpha:]]') AS posix_negated_hit;
SELECT REGEXP_LIKE('a', '[[:upper:]]') AS posix_upper_ci_lower_subject;
SELECT REGEXP_LIKE('a', '[[:upper:]]', 'c') AS posix_upper_cs_lower_subject;
SELECT REGEXP_LIKE('A', '[[:lower:]]', 'c') AS posix_lower_cs_upper_subject;
SELECT REGEXP_LIKE('A', '[[:upper:]]', 'c') AS posix_upper_cs_upper_subject;

-- REGEXP_LIKE() NULL handling
SELECT REGEXP_LIKE(NULL, 'a') AS regexp_like_null_subject;
SELECT REGEXP_LIKE('a', NULL) AS regexp_like_null_pattern;
SELECT REGEXP_LIKE('a', 'a', NULL) AS regexp_like_null_match_type;
SELECT IF(1, 'a', REGEXP_LIKE('a', '(')) AS regexp_like_unselected_bad_arm;
SELECT IF(0, REGEXP_LIKE('a', '('), 'b') AS regexp_like_unselected_bad_arm_hit;

CREATE DATABASE IF NOT EXISTS fn_regexp_like_cols;
CREATE TEMPORARY TABLE fn_regexp_like_cols.probe (id INT PRIMARY KEY, s VARCHAR(20), p VARCHAR(20), t VARCHAR(4));
INSERT INTO fn_regexp_like_cols.probe VALUES (1, 'Apple', '^a', 'i'), (2, 'banana', 'an{2}', NULL), (3, NULL, 'x', 'c'), (4, 'xyz', NULL, 'c'), (5, 'Hello World', 'o w', ''), (6, 'a1', '\\d', 'c');
SELECT id, REGEXP_LIKE(s, p) AS rl_plain, REGEXP_LIKE(s, p, t) AS rl_flags FROM fn_regexp_like_cols.probe ORDER BY id;
SELECT id, REGEXP_LIKE(s, 'APPLE') AS rl_col_subject FROM fn_regexp_like_cols.probe ORDER BY id;
SELECT SUM(REGEXP_LIKE(s, 'an')) AS matched_rows FROM fn_regexp_like_cols.probe;
DROP TEMPORARY TABLE fn_regexp_like_cols.probe;
