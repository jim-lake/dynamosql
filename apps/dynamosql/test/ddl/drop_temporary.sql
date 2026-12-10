CREATE DATABASE IF NOT EXISTS mem_drop_temporary;
USE mem_drop_temporary;
DROP TABLE IF EXISTS perm_shadow;
DROP TEMPORARY TABLE IF EXISTS tmp_only;

-- Temporary table is dropped and the permanent table with the same name is left alone
CREATE TABLE perm_shadow (id INT PRIMARY KEY) ENGINE=MEMORY;
INSERT INTO perm_shadow (id) VALUES (1);
CREATE TEMPORARY TABLE perm_shadow (id INT PRIMARY KEY);
INSERT INTO perm_shadow (id) VALUES (2);
SELECT id FROM perm_shadow ORDER BY id;
DROP TEMPORARY TABLE perm_shadow;
SELECT id FROM perm_shadow ORDER BY id;
DROP TABLE perm_shadow;

-- Temporary table without a permanent table
CREATE TEMPORARY TABLE tmp_only (id INT PRIMARY KEY);
INSERT INTO tmp_only (id) VALUES (3);
DROP TEMPORARY TABLE tmp_only;
CREATE TEMPORARY TABLE tmp_only (id INT PRIMARY KEY);
DROP TEMPORARY TABLE IF EXISTS tmp_only;
DROP TEMPORARY TABLE IF EXISTS tmp_only;

-- Plain DROP TABLE still drops a permanent table
CREATE TABLE perm_plain (id INT PRIMARY KEY) ENGINE=MEMORY;
DROP TABLE perm_plain;
DROP TABLE IF EXISTS perm_plain;
