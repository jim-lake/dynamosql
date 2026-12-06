CREATE DATABASE IF NOT EXISTS agg_basic;
USE agg_basic;
DROP TEMPORARY TABLE IF EXISTS agg_t;
CREATE TEMPORARY TABLE agg_t (
  id INT PRIMARY KEY,
  g INT,
  i INT,
  b BIGINT,
  d DECIMAL(10,2),
  f DOUBLE,
  s VARCHAR(20),
  dt DATE,
  dtm DATETIME
);
INSERT INTO agg_t VALUES
  (1, 1, 10, 9000000000, 1.50, 2.5, 'bb', '2024-01-05', '2024-01-05 10:00:00'),
  (2, 1, 20, 9000000001, 2.50, 3.5, 'aa', '2024-03-10', '2024-03-10 11:30:00'),
  (3, 2, 10, NULL, NULL, NULL, NULL, NULL, NULL),
  (4, 2, 30, 9000000000, 4.00, 1.5, 'cc', '2023-12-31', '2023-12-31 23:59:59'),
  (5, 2, NULL, 9000000002, 4.00, 1.5, 'cc', '2024-02-29', '2024-02-29 00:00:00');
DROP TEMPORARY TABLE IF EXISTS agg_empty;
CREATE TEMPORARY TABLE agg_empty (x INT, s VARCHAR(10), d DECIMAL(5,2));

SELECT COUNT(*) AS result FROM agg_t;
SELECT COUNT(i) AS result FROM agg_t;
SELECT COUNT(b) AS result FROM agg_t;
SELECT COUNT(d) AS result FROM agg_t;
SELECT COUNT(f) AS result FROM agg_t;
SELECT COUNT(s) AS result FROM agg_t;
SELECT COUNT(dt) AS result FROM agg_t;
SELECT COUNT(dtm) AS result FROM agg_t;
SELECT COUNT(DISTINCT i) AS result FROM agg_t;
SELECT COUNT(DISTINCT d) AS result FROM agg_t;
SELECT COUNT(DISTINCT s) AS result FROM agg_t;
SELECT COUNT(DISTINCT g, i) AS result FROM agg_t;
SELECT COUNT(*) AS result FROM agg_empty;
SELECT COUNT(x) AS result FROM agg_empty;
SELECT COUNT(DISTINCT x) AS result FROM agg_empty;
SELECT COUNT(i + 1) AS result FROM agg_t;
SELECT g, COUNT(*) AS cnt FROM agg_t GROUP BY g ORDER BY g;
SELECT g, COUNT(i) AS cnt FROM agg_t GROUP BY g ORDER BY g;
SELECT g, COUNT(DISTINCT s) AS cnt FROM agg_t GROUP BY g ORDER BY g;
SELECT COUNT(SLEEP(0)) AS result FROM agg_t;

SELECT AVG(i) AS result FROM agg_t;
SELECT AVG(b) AS result FROM agg_t;
SELECT AVG(d) AS result FROM agg_t;
SELECT AVG(f) AS result FROM agg_t;
SELECT AVG(s) AS result FROM agg_t;
SELECT AVG(DISTINCT i) AS result FROM agg_t;
SELECT AVG(DISTINCT b) AS result FROM agg_t;
SELECT AVG(x) AS result FROM agg_empty;
SELECT AVG(d) AS result FROM agg_empty;
SELECT g, AVG(i) AS avg_i FROM agg_t GROUP BY g ORDER BY g;
SELECT AVG(i * 2) AS result FROM agg_t;
SELECT AVG(SLEEP(0) + i) AS result FROM agg_t;

SELECT MIN(i) AS result FROM agg_t;
SELECT MAX(i) AS result FROM agg_t;
SELECT MIN(b) AS result FROM agg_t;
SELECT MAX(b) AS result FROM agg_t;
SELECT MIN(d) AS result FROM agg_t;
SELECT MAX(d) AS result FROM agg_t;
SELECT MIN(f) AS result FROM agg_t;
SELECT MAX(f) AS result FROM agg_t;
SELECT MIN(s) AS result FROM agg_t;
SELECT MAX(s) AS result FROM agg_t;
SELECT MIN(dt) AS result FROM agg_t;
SELECT MAX(dt) AS result FROM agg_t;
SELECT MIN(dtm) AS result FROM agg_t;
SELECT MAX(dtm) AS result FROM agg_t;
SELECT MIN(DISTINCT i) AS result FROM agg_t;
SELECT MAX(DISTINCT s) AS result FROM agg_t;
SELECT MIN(x) AS result FROM agg_empty;
SELECT MAX(s) AS result FROM agg_empty;
SELECT MAX(i + 1) AS result FROM agg_t;
SELECT MIN(i) + MAX(i) AS result FROM agg_t;
SELECT g, MIN(s) AS lo, MAX(s) AS hi FROM agg_t GROUP BY g ORDER BY g;
SELECT MAX(SLEEP(0) + i) AS result FROM agg_t;
SELECT COALESCE(MAX(x), 0) AS result FROM agg_empty;
SELECT CONCAT(MAX(s), 'x') AS result FROM agg_t;

SELECT SUM(DISTINCT i) AS result FROM agg_t;
SELECT SUM(DISTINCT d) AS result FROM agg_t;
SELECT SUM(DISTINCT b) AS result FROM agg_t;
SELECT SUM(DISTINCT x) AS result FROM agg_empty;
SELECT g, SUM(DISTINCT i) AS total FROM agg_t GROUP BY g ORDER BY g;
SELECT SUM(SLEEP(0) + i) AS result FROM agg_t;

DROP TEMPORARY TABLE IF EXISTS agg_t;
DROP TEMPORARY TABLE IF EXISTS agg_empty;
DROP DATABASE IF EXISTS agg_basic;
