-- GROUP BY with an unknown alias fails on both engines with the same error
CREATE DATABASE IF NOT EXISTS group_alias_err_db;
CREATE TEMPORARY TABLE group_alias_err_db.grp (id INT PRIMARY KEY, a INT);
INSERT INTO group_alias_err_db.grp (id, a) VALUES (1, 1), (2, 2);

-- Name is neither a base column nor a select-list alias
SELECT a % 2 AS parity, COUNT(*) AS c FROM group_alias_err_db.grp GROUP BY nosuch;
