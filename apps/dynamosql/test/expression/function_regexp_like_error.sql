-- REGEXP_LIKE() invalid pattern and match type errors
SELECT REGEXP_LIKE('a', '(') AS regexp_like_unclosed_group;
SELECT REGEXP_LIKE('abc', '') AS regexp_like_empty_pattern;
SELECT REGEXP_LIKE('a', 'a)') AS regexp_like_unmatched_paren;
SELECT REGEXP_LIKE('a', '[') AS regexp_like_unclosed_bracket;
SELECT REGEXP_LIKE('a', 'a\\') AS regexp_like_trailing_backslash;
SELECT REGEXP_LIKE('a', 'a{2,1}') AS regexp_like_interval_order;
SELECT REGEXP_LIKE('a', '(?z)') AS regexp_like_bad_group;
SELECT REGEXP_LIKE('a', 'a', 'x') AS regexp_like_bad_match_type;
SELECT REGEXP_LIKE('a', 'a', 'cI') AS regexp_like_upper_match_type;
SELECT REGEXP_LIKE(NULL, '(') AS regexp_like_null_subject_bad_pattern;
