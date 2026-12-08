-- Text-family results merged through IF, COALESCE, IFNULL and MAX keep the wire type of the widest member
SELECT IF(1, REGEXP_REPLACE('abc', 'b', 'x'), 'q') AS text_merge_if_regexp;
SELECT IF(1, JSON_PRETTY('[1]'), 'q') AS text_merge_if_json_pretty;
SELECT COALESCE(REGEXP_REPLACE('a', 'a', 'b'), 'x') AS text_merge_coalesce_regexp;
SELECT IFNULL(NULL, REGEXP_REPLACE('a', 'a', 'b')) AS text_merge_ifnull_regexp;
SELECT IF(1, REPEAT('a', 3), 'q') AS text_merge_if_varchar;
CREATE DATABASE IF NOT EXISTS fn_text_merge_types;
CREATE TEMPORARY TABLE fn_text_merge_types.probe (s VARCHAR(10), lt LONGTEXT, mt MEDIUMTEXT, tt TEXT);
SELECT MAX(REGEXP_REPLACE(s, 'a', 'b')) AS text_merge_max_regexp, IF(1, lt, 'q') AS text_merge_if_longtext, IF(1, mt, 'q') AS text_merge_if_mediumtext, IF(1, tt, 'q') AS text_merge_if_text, COALESCE(lt, mt) AS text_merge_coalesce_columns, MAX(lt) AS text_merge_max_longtext, MAX(tt) AS text_merge_max_text FROM fn_text_merge_types.probe;
DROP TEMPORARY TABLE fn_text_merge_types.probe;
