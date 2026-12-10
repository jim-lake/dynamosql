CREATE DATABASE IF NOT EXISTS mem_insert_default_db;
USE mem_insert_default_db;
CREATE TEMPORARY TABLE ins_def (
  id INT PRIMARY KEY,
  name VARCHAR(20) DEFAULT 'anon',
  n INT DEFAULT 7,
  nn INT NOT NULL DEFAULT 9,
  plain INT
) ENGINE=MEMORY;
INSERT INTO ins_def (id, name, n, nn, plain) VALUES (1, DEFAULT, 2, 3, 4);
INSERT INTO ins_def (id, name, n, nn, plain) VALUES (2, 'x', DEFAULT, DEFAULT, DEFAULT);
INSERT INTO ins_def (id, name) VALUES (3, DEFAULT), (4, 'four');
INSERT INTO ins_def VALUES (5, DEFAULT, DEFAULT, DEFAULT, DEFAULT);
INSERT INTO ins_def SET id = 6, name = DEFAULT, plain = 6;
INSERT INTO ins_def SET id = 7, n = DEFAULT;
SELECT id, name, n, nn, plain FROM ins_def ORDER BY id;
USE _dynamodb;
DROP DATABASE mem_insert_default_db;
