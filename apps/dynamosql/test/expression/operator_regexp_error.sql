-- REGEXP / RLIKE invalid pattern errors
SELECT 'a' REGEXP '(' AS regexp_unclosed_group;
SELECT 'a' RLIKE 'a)' AS rlike_unmatched_paren;
SELECT 'a' REGEXP '[' AS regexp_unclosed_bracket;
SELECT 'a' NOT REGEXP '' AS not_regexp_empty_pattern;
SELECT NULL REGEXP '(' AS regexp_null_subject_bad_pattern;
SELECT 'a' REGEXP 'a{2,1}' AS regexp_interval_order;
