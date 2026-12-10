CREATE DATABASE IF NOT EXISTS mem_update_default_db;
USE mem_update_default_db;

CREATE TEMPORARY TABLE upd_def (
  id INT PRIMARY KEY,
  name VARCHAR(20) DEFAULT 'abc',
  note VARCHAR(20),
  qty INT NOT NULL DEFAULT 5,
  plain INT
) ENGINE=MEMORY;
INSERT INTO upd_def (id, name, note, qty, plain) VALUES (1, 'x', 'y', 1, 10), (2, 'p', 'q', 2, 20), (3, 'm', 'n', 3, 30);

UPDATE upd_def SET name = DEFAULT WHERE id = 1;
SELECT id, name, note, qty, plain FROM upd_def ORDER BY id;

UPDATE upd_def SET note = DEFAULT WHERE id = 1;
SELECT id, name, note, qty, plain FROM upd_def ORDER BY id;

UPDATE upd_def SET qty = DEFAULT, plain = DEFAULT WHERE id = 2;
SELECT id, name, note, qty, plain FROM upd_def ORDER BY id;

UPDATE upd_def SET name = DEFAULT, note = 'set' WHERE id >= 2;
SELECT id, name, note, qty, plain FROM upd_def ORDER BY id;

UPDATE upd_def SET name = DEFAULT WHERE id = 3;
SELECT id, name, note, qty, plain FROM upd_def ORDER BY id;

UPDATE upd_def SET id = 4, name = DEFAULT WHERE id = 1;
SELECT id, name, note, qty, plain FROM upd_def ORDER BY id;

USE _dynamodb;
DROP DATABASE mem_update_default_db;
