-- Scalar subquery in INSERT returning more than one row
CREATE DATABASE IF NOT EXISTS ins_sub_err;
CREATE TEMPORARY TABLE ins_sub_err.src (id INT PRIMARY KEY, v INT);
CREATE TEMPORARY TABLE ins_sub_err.dst (id INT, v INT);
INSERT INTO ins_sub_err.src (id, v) VALUES (1, 3), (2, 7);
INSERT INTO ins_sub_err.dst (id, v) VALUES (1, (SELECT v FROM ins_sub_err.src));
DROP DATABASE ins_sub_err;
