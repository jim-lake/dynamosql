DROP TABLE IF EXISTS _dynamodb.ctas_raw_src;
CREATE TABLE _dynamodb.ctas_raw_src (id VARCHAR(768) PRIMARY KEY, other JSON, comment JSON);
INSERT INTO _dynamodb.ctas_raw_src (id, other, comment) VALUES ('c1', '4', '"alpha"'), ('c2', '5', '"beta"'), ('c3', '5', '"gamma"'), ('c4', NULL, NULL);

DROP TABLE IF EXISTS _dynamodb.ctas_raw_num;
CREATE TABLE _dynamodb.ctas_raw_num (id VARCHAR(768) PRIMARY KEY, doubled JSON)
  AS SELECT id, other * 2 AS doubled FROM _dynamodb.ctas_raw_src WHERE other IS NOT NULL;
SELECT COUNT(*) = 3 AS assert_count FROM _dynamodb.ctas_raw_num;
SELECT doubled = 8 AS assert_c1 FROM _dynamodb.ctas_raw_num WHERE id = 'c1';
SELECT doubled = 10 AS assert_c2 FROM _dynamodb.ctas_raw_num WHERE id = 'c2';
DROP TABLE _dynamodb.ctas_raw_num;

DROP TABLE IF EXISTS _dynamodb.ctas_raw_str;
CREATE TABLE _dynamodb.ctas_raw_str (id VARCHAR(768) PRIMARY KEY, label JSON)
  AS SELECT id, CONCAT(id, '_x') AS label FROM _dynamodb.ctas_raw_src WHERE other IS NOT NULL;
SELECT COUNT(*) = 3 AS assert_count FROM _dynamodb.ctas_raw_str;
SELECT label = 'c1_x' AS assert_c1 FROM _dynamodb.ctas_raw_str WHERE id = 'c1';
DROP TABLE _dynamodb.ctas_raw_str;

DROP TABLE IF EXISTS _dynamodb.ctas_raw_grp;
CREATE TABLE _dynamodb.ctas_raw_grp (g VARCHAR(768) PRIMARY KEY, c JSON, m JSON)
  AS SELECT CONCAT('v', other) AS g, COUNT(*) AS c, MAX(comment) AS m
     FROM _dynamodb.ctas_raw_src WHERE other IS NOT NULL GROUP BY other;
SELECT COUNT(*) = 2 AS assert_count FROM _dynamodb.ctas_raw_grp;
SELECT c = 1 AS assert_c4 FROM _dynamodb.ctas_raw_grp WHERE g = 'v4';
SELECT c = 2 AS assert_c5 FROM _dynamodb.ctas_raw_grp WHERE g = 'v5';
SELECT m = 'gamma' AS assert_m5 FROM _dynamodb.ctas_raw_grp WHERE g = 'v5';
DROP TABLE _dynamodb.ctas_raw_grp;

DROP TABLE IF EXISTS _dynamodb.ctas_raw_ignore;
CREATE TABLE _dynamodb.ctas_raw_ignore (id VARCHAR(768) PRIMARY KEY, other JSON, comment JSON) IGNORE
  AS SELECT 'dup' AS id, s.other, s.comment FROM _dynamodb.ctas_raw_src AS s WHERE s.other = 5 ORDER BY s.id;
SELECT COUNT(*) = 1 AS assert_count FROM _dynamodb.ctas_raw_ignore;
SELECT comment = 'beta' AS assert_first FROM _dynamodb.ctas_raw_ignore;
DROP TABLE _dynamodb.ctas_raw_ignore;

DROP TABLE IF EXISTS _dynamodb.ctas_raw_replace;
CREATE TABLE _dynamodb.ctas_raw_replace (id VARCHAR(768) PRIMARY KEY, other JSON, comment JSON) REPLACE
  AS SELECT 'dup' AS id, s.other, s.comment FROM _dynamodb.ctas_raw_src AS s WHERE s.other = 5 ORDER BY s.id;
SELECT COUNT(*) = 1 AS assert_count FROM _dynamodb.ctas_raw_replace;
SELECT comment = 'gamma' AS assert_last FROM _dynamodb.ctas_raw_replace;
DROP TABLE _dynamodb.ctas_raw_replace;

CREATE DATABASE IF NOT EXISTS mem_ctas_raw;
USE mem_ctas_raw;
DROP TEMPORARY TABLE IF EXISTS ctas_raw_to_mem;
CREATE TEMPORARY TABLE ctas_raw_to_mem AS SELECT id, other, comment FROM _dynamodb.ctas_raw_src;
SELECT COUNT(*) = 4 AS assert_count FROM ctas_raw_to_mem;
SELECT other = 4 AS assert_c1 FROM ctas_raw_to_mem WHERE id = 'c1';
DROP TEMPORARY TABLE ctas_raw_to_mem;

DROP TEMPORARY TABLE IF EXISTS ctas_mem_src;
CREATE TEMPORARY TABLE ctas_mem_src (id INT PRIMARY KEY, name VARCHAR(20), score DOUBLE);
INSERT INTO ctas_mem_src (id, name, score) VALUES (1, 'one', 1.5), (2, 'two', 2.25);

DROP TABLE IF EXISTS _dynamodb.ctas_mem_to_raw;
CREATE TABLE _dynamodb.ctas_mem_to_raw (id DOUBLE PRIMARY KEY, name JSON, score JSON)
  AS SELECT id, name, score FROM ctas_mem_src;
SELECT COUNT(*) = 2 AS assert_count FROM _dynamodb.ctas_mem_to_raw;
SELECT name = 'two' AS assert_name2 FROM _dynamodb.ctas_mem_to_raw WHERE id = 2;
SELECT score = 1.5 AS assert_score1 FROM _dynamodb.ctas_mem_to_raw WHERE id = 1;
DROP TABLE _dynamodb.ctas_mem_to_raw;
DROP TEMPORARY TABLE ctas_mem_src;

DROP TABLE _dynamodb.ctas_raw_src;
DROP DATABASE IF EXISTS mem_ctas_raw;
