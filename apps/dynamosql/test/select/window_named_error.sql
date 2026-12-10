-- Setup test data
CREATE DATABASE IF NOT EXISTS win_named_err;
CREATE TEMPORARY TABLE win_named_err.wne_t (id INT PRIMARY KEY, v INT);
INSERT INTO win_named_err.wne_t VALUES (1, 10), (2, 20);

-- Test a window name that is not defined in the query block
SELECT id, SUM(v) OVER missing AS s FROM win_named_err.wne_t ORDER BY id;

-- Cleanup
DROP TEMPORARY TABLE win_named_err.wne_t;
