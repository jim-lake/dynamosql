CREATE DATABASE IF NOT EXISTS mem_update_default_err_db;
USE mem_update_default_err_db;

CREATE TEMPORARY TABLE upd_def_err (
  id INT PRIMARY KEY,
  nn INT NOT NULL
) ENGINE=MEMORY;
INSERT INTO upd_def_err (id, nn) VALUES (1, 5);

UPDATE upd_def_err SET nn = DEFAULT WHERE id = 1;
SELECT id, nn FROM upd_def_err ORDER BY id;

USE _dynamodb;
DROP DATABASE mem_update_default_err_db;
