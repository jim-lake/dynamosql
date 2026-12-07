-- FIND_IN_SET tests
SELECT FIND_IN_SET('b', 'a,b,c') AS fis_found;
SELECT FIND_IN_SET('d', 'a,b,c') AS fis_missing;
SELECT FIND_IN_SET('B', 'a,b,c') AS fis_case;
SELECT FIND_IN_SET('', 'a,,c') AS fis_empty_item;
SELECT FIND_IN_SET('a', '') AS fis_empty_set;
SELECT FIND_IN_SET(2, '1,2,3') AS fis_number;
SELECT FIND_IN_SET(1.5, '1.5,2') AS fis_decimal;
SELECT FIND_IN_SET(NULL, 'a,b') AS fis_null_item;
SELECT FIND_IN_SET('a', NULL) AS fis_null_set;

CREATE DATABASE IF NOT EXISTS fn_find_in_set;
CREATE TEMPORARY TABLE fn_find_in_set.probe (id INT PRIMARY KEY, item VARCHAR(20), list VARCHAR(64), n INT);
INSERT INTO fn_find_in_set.probe VALUES (1, 'b', 'a,b,c', 2), (2, 'z', 'a,b,c', 3), (3, NULL, 'a,b', NULL), (4, 'a', NULL, 1);
SELECT id, FIND_IN_SET(item, list) AS pos FROM fn_find_in_set.probe ORDER BY id;
SELECT id, FIND_IN_SET(n, '1,2,3') AS pos_num FROM fn_find_in_set.probe ORDER BY id;
SELECT SUM(FIND_IN_SET(item, 'a,b,c')) AS total_pos FROM fn_find_in_set.probe;
DROP TEMPORARY TABLE fn_find_in_set.probe;
