-- LIKE and NOT LIKE with the default backslash escape
SELECT 'A_B' LIKE 'A\\_B' AS like_default_backslash_underscore;
SELECT 'AXB' LIKE 'A\\_B' AS like_default_backslash_no_match;
SELECT 'a\\\\b' LIKE 'a\\\\\\\\b' AS like_default_backslash_escape;
SELECT 'a\\\\b' LIKE 'a\\\\\\\\\\\\\\\\b' AS like_default_backslash_literal;
SELECT 'AXB' NOT LIKE 'A\\_B' AS not_like_default_backslash;
SELECT 'A\\B' LIKE 'A\\\\B' AS like_backslash_literal_default;

-- LIKE with a custom ESCAPE character
SELECT 'a_b' LIKE 'a!_b' ESCAPE '!' AS like_escape_underscore;
SELECT 'ab' LIKE 'a!_b' ESCAPE '!' AS like_escape_underscore_no_match;
SELECT 'a%' LIKE 'a!%' ESCAPE '!' AS like_escape_percent;
SELECT 'ab' LIKE 'a!%' ESCAPE '!' AS like_escape_percent_no_match;
SELECT 'a!b' LIKE 'a!!b' ESCAPE '!' AS like_escape_char_itself;
SELECT 'a!' LIKE 'a!!' ESCAPE '!' AS like_escape_char_itself_trailing;
SELECT 'a!' LIKE 'a!' ESCAPE '!' AS like_escape_trailing;
SELECT 'ab' LIKE 'a!b' ESCAPE '!' AS like_escape_non_special;
SELECT 'a%' LIKE 'a%%' ESCAPE '%' AS like_escape_percent_as_escape;
SELECT 'ab' LIKE 'a%%' ESCAPE '%' AS like_escape_percent_as_escape_no_match;
SELECT 'a' NOT LIKE 'a!' ESCAPE '!' AS not_like_escape;
SELECT 'a!' NOT LIKE 'a!!' ESCAPE '!' AS not_like_escape_char_itself;
SELECT NULL LIKE 'a!_' ESCAPE '!' AS like_escape_null_subject;
SELECT 'x' LIKE NULL ESCAPE '!' AS like_escape_null_pattern;
SELECT 'x' NOT LIKE NULL ESCAPE '!' AS not_like_escape_null_pattern;

-- ESCAPE '' disables escaping
SELECT 'a\b' LIKE 'a\b' ESCAPE '' AS like_escape_empty_literal;
SELECT 'a_b' LIKE 'a\_b' ESCAPE '' AS like_escape_empty_no_escape;
SELECT 'ab' LIKE 'a\_b' ESCAPE '' AS like_escape_empty_no_match;

-- ESCAPE NULL falls back to the default backslash
SELECT 'a_b' LIKE 'a\_b' ESCAPE NULL AS like_escape_null_default;
SELECT 'a\b' LIKE 'a\\b' ESCAPE NULL AS like_escape_null_default_backslash;
CREATE TEMPORARY TABLE _dynamodb.like_escape_col (id INT PRIMARY KEY, code VARCHAR(20), pat VARCHAR(20)) ENGINE=MEMORY;
INSERT INTO _dynamodb.like_escape_col VALUES (1, 'A_B', 'A!_B'), (2, 'AXB', 'A!_B'), (3, NULL, 'A%'), (4, 'A%B', NULL);
SELECT id, code LIKE 'A!_B' ESCAPE '!' AS m FROM _dynamodb.like_escape_col ORDER BY id;
SELECT id, code NOT LIKE 'A!_B' ESCAPE '!' AS m FROM _dynamodb.like_escape_col ORDER BY id;
SELECT id, code LIKE pat ESCAPE '!' AS m FROM _dynamodb.like_escape_col ORDER BY id;
SELECT id FROM _dynamodb.like_escape_col WHERE code LIKE 'A!%B' ESCAPE '!' ORDER BY id;
DROP TEMPORARY TABLE _dynamodb.like_escape_col;
