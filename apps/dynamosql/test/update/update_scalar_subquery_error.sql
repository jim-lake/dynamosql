-- Scalar subquery in UPDATE returning more than one row
CREATE DATABASE IF NOT EXISTS upd_sub_err;
CREATE TEMPORARY TABLE upd_sub_err.m1 (id INT PRIMARY KEY, v INT);
CREATE TEMPORARY TABLE upd_sub_err.m2 (id INT PRIMARY KEY, v INT);
INSERT INTO upd_sub_err.m1 (id, v) VALUES (1, 0);
INSERT INTO upd_sub_err.m2 (id, v) VALUES (1, 3), (2, 7);
UPDATE upd_sub_err.m1 SET v = (SELECT v FROM upd_sub_err.m2) WHERE id = 1;
DROP DATABASE upd_sub_err;
