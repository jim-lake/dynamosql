CREATE DATABASE IF NOT EXISTS ctas_types_db;
USE ctas_types_db;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS t_lit;
CREATE TEMPORARY TABLE t_lit AS SELECT 1 AS a, 12345678901 AS b, 1.25 AS c, 1e3 AS d, 'abc' AS e, NULL AS f, TRUE AS g;
SHOW COLUMNS FROM t_lit;
DROP TEMPORARY TABLE t_lit;

DROP DATABASE ctas_types_db;
