-- Setup test data
CREATE DATABASE IF NOT EXISTS win_named;
CREATE TEMPORARY TABLE win_named.wn_t (id INT PRIMARY KEY, grp CHAR(1), v INT);
INSERT INTO win_named.wn_t VALUES (1, 'a', 10), (2, 'a', 20), (3, 'a', NULL), (4, 'a', 40), (5, 'b', 5), (6, 'b', 7);

-- Test a named window with ORDER BY and with PARTITION BY
SELECT id, SUM(v) OVER w AS s FROM win_named.wn_t WINDOW w AS (ORDER BY id) ORDER BY id;
SELECT id, SUM(v) OVER w AS s FROM win_named.wn_t WINDOW w AS (PARTITION BY grp ORDER BY id) ORDER BY id;
SELECT id, ROW_NUMBER() OVER w AS r FROM win_named.wn_t WINDOW w AS (PARTITION BY grp ORDER BY v) ORDER BY id;
SELECT id, RANK() OVER w AS r FROM win_named.wn_t WINDOW w AS (ORDER BY grp) ORDER BY id;

-- Test a named window with an explicit frame
SELECT id, SUM(v) OVER w AS s FROM win_named.wn_t WINDOW w AS (PARTITION BY grp ORDER BY id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) ORDER BY id;
SELECT id, FIRST_VALUE(v) OVER w AS f FROM win_named.wn_t WINDOW w AS (PARTITION BY grp ORDER BY id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) ORDER BY id;

-- Test a window name in any letter case
SELECT id, SUM(v) OVER W AS s FROM win_named.wn_t WINDOW w AS (ORDER BY id) ORDER BY id;
SELECT id, SUM(v) OVER w AS s FROM win_named.wn_t WINDOW W AS (ORDER BY id) ORDER BY id;

-- Test several named windows in one query block
SELECT id, SUM(v) OVER w1 AS s1, ROW_NUMBER() OVER w2 AS r2 FROM win_named.wn_t WINDOW w1 AS (ORDER BY id), w2 AS (PARTITION BY grp ORDER BY id) ORDER BY id;

-- Test a named window with an unused entry and an empty spec
SELECT id, COUNT(*) OVER w AS c FROM win_named.wn_t WINDOW w AS (), unused AS (ORDER BY id) ORDER BY id;

-- Test a named window with GROUP BY
SELECT grp, SUM(SUM(v)) OVER w AS t FROM win_named.wn_t GROUP BY grp WINDOW w AS (ORDER BY grp) ORDER BY grp;

-- Test a named window inside a derived table and a scalar subquery
SELECT d.id, d.s FROM (SELECT id, SUM(v) OVER w AS s FROM win_named.wn_t WINDOW w AS (ORDER BY id)) AS d ORDER BY d.id;
SELECT id, (SELECT MAX(x.s) FROM (SELECT SUM(v) OVER w AS s FROM (SELECT 1 AS id, 10 AS v UNION ALL SELECT 2, 20) AS a WINDOW w AS (ORDER BY id)) AS x) AS m FROM win_named.wn_t ORDER BY id;

-- Cleanup
DROP TEMPORARY TABLE win_named.wn_t;
