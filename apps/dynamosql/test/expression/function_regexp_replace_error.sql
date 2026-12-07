-- REGEXP_REPLACE() invalid argument errors
SELECT REGEXP_REPLACE('a', '(', 'b') AS regexp_replace_unclosed_group;
SELECT REGEXP_REPLACE('abc', '', 'x') AS regexp_replace_empty_pattern;
SELECT REGEXP_REPLACE('abc', 'b', 'x', 0) AS regexp_replace_position_zero;
SELECT REGEXP_REPLACE('abc', 'b', 'x', 5) AS regexp_replace_position_too_big;
SELECT REGEXP_REPLACE('abc', 'b', 'x', 1, 0, 'x') AS regexp_replace_bad_match_type;
SELECT REGEXP_REPLACE('abc', 'b', '$') AS regexp_replace_bare_dollar;
SELECT REGEXP_REPLACE('abc', 'b', '$9') AS regexp_replace_group_out_of_range;
SELECT REGEXP_REPLACE('abc', 'b', '${1}') AS regexp_replace_braced_group;
SELECT IF(1 = 0, 'ok', REGEXP_REPLACE('abc', '(', 'x')) AS regexp_replace_taken_bad_pattern;
