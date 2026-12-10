CREATE DATABASE IF NOT EXISTS delete_alias_db;
USE delete_alias_db;
DROP TABLE IF EXISTS jobs;
CREATE TABLE jobs (id INT PRIMARY KEY, expired INT) ENGINE=MEMORY;
INSERT INTO jobs (id, expired) VALUES (1, 1), (2, 0), (3, 1), (4, 0);

DELETE FROM jobs AS j WHERE j.expired = 1;
SELECT id, expired FROM jobs ORDER BY id;

DELETE FROM jobs j WHERE j.expired = 0 AND j.id > 2;
SELECT id, expired FROM jobs ORDER BY id;

DELETE FROM jobs AS j WHERE j.id = 99;
SELECT id, expired FROM jobs ORDER BY id;

DROP TABLE jobs;
