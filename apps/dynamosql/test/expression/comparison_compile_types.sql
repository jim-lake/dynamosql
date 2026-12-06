CREATE DATABASE IF NOT EXISTS cmp_types;

CREATE TEMPORARY TABLE cmp_types.t (
  id INT PRIMARY KEY,
  i INT,
  s VARCHAR(10),
  d DECIMAL(10, 2),
  db DOUBLE,
  dt DATE,
  dtm DATETIME,
  tm TIME,
  j JSON,
  c VARCHAR(10) COLLATE utf8mb4_0900_bin
);
INSERT INTO cmp_types.t (id, i, s, d, db, dt, dtm, tm, j, c) VALUES
  (1, 10, '10', 1.50, 1.5, '2024-01-15', '2024-01-15 10:00:00', '10:00:00', '10', 'abc'),
  (2, 2, '9', 2.00, 2.0, '2024-01-15', '2024-01-15 00:00:00', '02:00:00', '2', 'ABC'),
  (3, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

-- INT column vs VARCHAR column compares as numbers
SELECT id, i = s AS eq, i < s AS lt, i <=> s AS nse FROM cmp_types.t ORDER BY id;

-- DECIMAL vs DOUBLE compares as numbers
SELECT id, d = db AS eq, d < db AS lt, d >= db AS ge FROM cmp_types.t ORDER BY id;

-- DATE vs string compares as dates
SELECT id, dt = '2024-01-15' AS eq, dt < '2024-01-16' AS lt, dt BETWEEN '2024-01-01' AND '2024-01-31' AS btw FROM cmp_types.t ORDER BY id;

-- DATETIME vs DATE compares as datetimes
SELECT id, dtm = dt AS eq, dtm > dt AS gt FROM cmp_types.t ORDER BY id;

-- TIME vs string compares as times
SELECT id, tm = '10:00:00' AS eq, tm > '02:00:00' AS gt FROM cmp_types.t ORDER BY id;

-- JSON vs number and string
SELECT id, j = 10 AS eq_num, j > 5 AS gt_num FROM cmp_types.t ORDER BY id;
SELECT id, j = '10' AS eq_str FROM cmp_types.t ORDER BY id;

-- NULL operands
SELECT NULL = 1 AS a, NULL <=> NULL AS b, 1 <=> NULL AS c, NULL XOR 1 AS d, NULL BETWEEN 1 AND 2 AS e;

-- Collation-sensitive strings
SELECT id, c = 'ABC' AS eq_bin, c < 'abd' AS lt_bin FROM cmp_types.t ORDER BY id;

-- Async operand
SELECT SLEEP(0) = 0 AS a, 1 < SLEEP(0) + 2 AS b;
