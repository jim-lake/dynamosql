CREATE DATABASE IF NOT EXISTS sl_sub_err;
CREATE TEMPORARY TABLE sl_sub_err.m1 (id INT PRIMARY KEY, v INT);
CREATE TEMPORARY TABLE sl_sub_err.m2 (id INT PRIMARY KEY, v INT);
INSERT INTO sl_sub_err.m1 (id, v) VALUES (1, 10), (2, 20);
INSERT INTO sl_sub_err.m2 (id, v) VALUES (1, 5), (2, 7);
SELECT id, (SELECT v FROM sl_sub_err.m2) AS e FROM sl_sub_err.m1 ORDER BY id;
