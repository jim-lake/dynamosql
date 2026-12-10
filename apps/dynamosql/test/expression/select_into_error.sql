-- SELECT ... INTO @var errors
CREATE DATABASE IF NOT EXISTS select_into_err_db;
CREATE TEMPORARY TABLE select_into_err_db.t (id INT PRIMARY KEY, a INT, b VARCHAR(10));
INSERT INTO select_into_err_db.t VALUES (1, 10, 'x'), (2, 20, 'y');
SELECT a INTO @err_rows FROM select_into_err_db.t;
SELECT a, b INTO @err_cols FROM select_into_err_db.t WHERE id = 1;
