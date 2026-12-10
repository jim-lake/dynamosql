CREATE DATABASE IF NOT EXISTS mem_insert_default_err_db;
USE mem_insert_default_err_db;
CREATE TEMPORARY TABLE ins_def_err (
  id INT PRIMARY KEY,
  nn INT NOT NULL
) ENGINE=MEMORY;
INSERT INTO ins_def_err (id, nn) VALUES (1, DEFAULT);
INSERT INTO ins_def_err VALUES (DEFAULT, 2);
SELECT id, nn FROM ins_def_err ORDER BY id;
USE _dynamodb;
DROP DATABASE mem_insert_default_err_db;
