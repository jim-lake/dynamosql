CREATE DATABASE IF NOT EXISTS mem_drop_temporary_error;
USE mem_drop_temporary_error;
DROP TABLE IF EXISTS perm_only;
CREATE TABLE perm_only (id INT PRIMARY KEY) ENGINE=MEMORY;
INSERT INTO perm_only (id) VALUES (1);

-- No temporary table exists, so the permanent table must not be dropped
DROP TEMPORARY TABLE perm_only;
DROP TEMPORARY TABLE IF EXISTS perm_only;
SELECT id FROM perm_only ORDER BY id;
DROP TABLE perm_only;
