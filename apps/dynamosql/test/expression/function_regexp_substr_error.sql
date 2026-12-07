-- REGEXP_SUBSTR() invalid argument errors
SELECT REGEXP_SUBSTR('a', '(') AS regexp_substr_unclosed_group;
SELECT REGEXP_SUBSTR('abc', '') AS regexp_substr_empty_pattern;
SELECT REGEXP_SUBSTR('abc', 'b', 0) AS regexp_substr_position_zero;
SELECT REGEXP_SUBSTR('abc', 'b', 5) AS regexp_substr_position_too_big;
SELECT REGEXP_SUBSTR('a', 'a', 1, 1, 'x') AS regexp_substr_bad_match_type;
SELECT IF(1 = 0, 'ok', REGEXP_SUBSTR('abc', '(')) AS regexp_substr_taken_bad_pattern;
