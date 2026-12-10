-- GROUP BY may reference a select-list alias
CREATE DATABASE IF NOT EXISTS group_alias_db;
CREATE TEMPORARY TABLE group_alias_db.grp (id INT PRIMARY KEY, a INT, parity INT, b INT);
INSERT INTO group_alias_db.grp (id, a, parity, b) VALUES (1, 1, 100, 10), (2, 2, 200, 20), (3, 3, 100, 30), (4, 4, 300, 40), (5, 5, 100, 50);

-- Alias used alone
SELECT a % 2 AS parity, COUNT(*) AS c FROM group_alias_db.grp GROUP BY parity ORDER BY parity;

-- Alias used inside an expression
SELECT a % 2 AS parity, COUNT(*) AS c FROM group_alias_db.grp GROUP BY parity + 1 ORDER BY parity;

-- Alias used with ORDER BY referencing the same alias
SELECT a % 2 AS parity, SUM(b) AS total FROM group_alias_db.grp GROUP BY parity ORDER BY parity DESC;

-- Alias that is also a base column groups by the base column
SELECT b % 2 AS parity, COUNT(*) AS c FROM group_alias_db.grp GROUP BY parity ORDER BY parity;
SELECT parity, COUNT(*) AS c FROM group_alias_db.grp GROUP BY parity ORDER BY parity;
