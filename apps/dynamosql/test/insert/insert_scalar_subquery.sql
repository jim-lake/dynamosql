-- Independent scalar subqueries in INSERT ... VALUES and SET, on temporary tables
CREATE DATABASE IF NOT EXISTS ins_sub;
CREATE TEMPORARY TABLE ins_sub.src (id INT PRIMARY KEY, v INT, s VARCHAR(20));
CREATE TEMPORARY TABLE ins_sub.src2 (id INT PRIMARY KEY, v INT, s VARCHAR(20));
CREATE TEMPORARY TABLE ins_sub.dst (id INT, v INT, s VARCHAR(20));
CREATE TEMPORARY TABLE ins_sub.dst2 (id INT, v INT, s VARCHAR(20));
CREATE TEMPORARY TABLE ins_sub.dst3 (id INT PRIMARY KEY, v INT);
INSERT INTO ins_sub.src (id, v, s) VALUES (1, 3, 'a'), (2, 7, 'b');
INSERT INTO ins_sub.src2 (id, v, s) VALUES (2, 11, 'c');
INSERT INTO ins_sub.dst (id, v, s) VALUES (1, (SELECT MAX(v) FROM ins_sub.src), NULL);
INSERT INTO ins_sub.dst (id, v, s) VALUES (2, (SELECT v FROM ins_sub.src WHERE id > 99), NULL);
INSERT INTO ins_sub.dst SET id = 3, v = (SELECT MIN(v) FROM ins_sub.src), s = NULL;
INSERT INTO ins_sub.dst2 (id, v, s) VALUES (4, (SELECT v FROM ins_sub.src WHERE id = 1) * 2 + 1, (SELECT s FROM ins_sub.src2 WHERE id = 2));
INSERT INTO ins_sub.dst3 (id, v) VALUES (5, (SELECT COUNT(*) FROM ins_sub.src));
REPLACE INTO ins_sub.dst3 (id, v) VALUES (5, (SELECT SUM(v) FROM ins_sub.src));
SELECT id, v, s FROM ins_sub.dst ORDER BY id;
SELECT id, v, s FROM ins_sub.dst2 ORDER BY id;
SELECT id, v FROM ins_sub.dst3 ORDER BY id;
DROP DATABASE ins_sub;
