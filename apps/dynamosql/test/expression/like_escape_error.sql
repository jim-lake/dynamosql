-- Multi-character ESCAPE strings raise ER_WRONG_ARGUMENTS
SELECT 'a' LIKE 'a' ESCAPE 'ab' AS like_escape_multi_char;
SELECT 'a' NOT LIKE 'a' ESCAPE '!!' AS not_like_escape_multi_char;
SELECT 'a' LIKE 'a' ESCAPE 'ab' AS like_escape_multi_char_where FROM DUAL WHERE 0;
