-- REGEXP_INSTR() invalid argument errors
SELECT REGEXP_INSTR('a', '(') AS regexp_instr_unclosed_group;
SELECT REGEXP_INSTR('abc', '') AS regexp_instr_empty_pattern;
SELECT REGEXP_INSTR('abc', 'b', 0) AS regexp_instr_position_zero;
SELECT REGEXP_INSTR('abc', 'b', 5) AS regexp_instr_position_too_big;
SELECT REGEXP_INSTR('abc', 'b', 1, 1, 2) AS regexp_instr_bad_return_option;
SELECT REGEXP_INSTR('a', 'a', 1, 1, 0, 'x') AS regexp_instr_bad_match_type;
