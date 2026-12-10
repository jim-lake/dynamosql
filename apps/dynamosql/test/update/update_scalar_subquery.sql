-- Independent scalar subqueries in UPDATE ... SET, on temporary tables
CREATE DATABASE IF NOT EXISTS upd_sub;
CREATE TEMPORARY TABLE upd_sub.m1 (id INT PRIMARY KEY, v INT, s VARCHAR(20));
CREATE TEMPORARY TABLE upd_sub.m2 (id INT PRIMARY KEY, v INT, s VARCHAR(20));
CREATE TEMPORARY TABLE upd_sub.m3 (id INT PRIMARY KEY, v INT);
INSERT INTO upd_sub.m1 (id, v, s) VALUES (1, 0, 'x'), (2, 0, 'y'), (3, 0, 'z');
INSERT INTO upd_sub.m2 (id, v, s) VALUES (1, 3, 'a'), (2, 7, 'b');
INSERT INTO upd_sub.m3 (id, v) VALUES (1, 10), (2, 20);
UPDATE upd_sub.m1 SET v = (SELECT MAX(v) FROM upd_sub.m2) WHERE id = 1;
SELECT id, v, s FROM upd_sub.m1 ORDER BY id;
UPDATE upd_sub.m1 SET v = (SELECT v FROM upd_sub.m2 WHERE id > 99), s = NULL WHERE id = 2;
SELECT id, v, s FROM upd_sub.m1 ORDER BY id;
UPDATE upd_sub.m1 SET v = (SELECT v FROM upd_sub.m3 WHERE id = 2) * 2 + 1, s = (SELECT s FROM upd_sub.m2 WHERE id = 1) WHERE id = 3;
SELECT id, v, s FROM upd_sub.m1 ORDER BY id;
UPDATE upd_sub.m1 SET v = (SELECT COUNT(*) FROM upd_sub.m2) WHERE id > 0;
SELECT id, v, s FROM upd_sub.m1 ORDER BY id;
UPDATE upd_sub.m1 JOIN upd_sub.m3 ON upd_sub.m1.id = upd_sub.m3.id SET upd_sub.m1.v = (SELECT SUM(v) FROM upd_sub.m2) + upd_sub.m3.v;
SELECT id, v, s FROM upd_sub.m1 ORDER BY id;
DROP DATABASE upd_sub;
