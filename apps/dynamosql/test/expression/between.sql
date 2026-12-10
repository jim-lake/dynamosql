-- BETWEEN and NOT BETWEEN with static operands
SELECT 2 BETWEEN 1 AND 3 AS between_static_in;
SELECT 5 BETWEEN 1 AND 3 AS between_static_out;
SELECT 1 BETWEEN 1 AND 1 AS between_static_equal_bounds;
SELECT 2 NOT BETWEEN 1 AND 3 AS not_between_static_in;
SELECT 5 NOT BETWEEN 1 AND 3 AS not_between_static_out;
SELECT 1.5 BETWEEN 1 AND 2 AS between_decimal_literal;

-- NULL in each operand position
SELECT NULL BETWEEN 1 AND 2 AS between_null_value;
SELECT 5 BETWEEN NULL AND 3 AS between_null_min_definite_false;
SELECT 1 BETWEEN NULL AND 3 AS between_null_min_unknown;
SELECT 2 BETWEEN 1 AND NULL AS between_null_max_unknown;
SELECT 0 BETWEEN 1 AND NULL AS between_null_max_definite_false;
SELECT NULL BETWEEN NULL AND NULL AS between_all_null;
SELECT NULL NOT BETWEEN 1 AND 2 AS not_between_null_value;
SELECT 5 NOT BETWEEN NULL AND 3 AS not_between_null_min_definite_true;
SELECT 1 NOT BETWEEN NULL AND 0 AS not_between_null_min_definite_true_2;
SELECT 1 NOT BETWEEN NULL AND 3 AS not_between_null_min_unknown;
SELECT 2 NOT BETWEEN 1 AND NULL AS not_between_null_max_unknown;

-- Mixed string and number operands
SELECT '10' BETWEEN '9' AND 11 AS between_string_value_numeric_max;
SELECT '10' BETWEEN 9 AND '11' AS between_numeric_bounds_string_value;
SELECT 5 BETWEEN '10' AND 20 AS between_numeric_value_string_min;
SELECT '5' BETWEEN 1 AND 10 AS between_string_value_numeric_bounds;
SELECT 'b' BETWEEN 1 AND 'c' AS between_string_value_mixed_bounds;

-- Case-insensitive collations
SELECT 'ABC' BETWEEN 'abc' AND 'abd' AS between_ci_default;
SELECT 'b' BETWEEN 'A' AND 'C' AS between_ci_letters;
SELECT 'ABC' NOT BETWEEN 'abc' AND 'ABD' AS not_between_ci_default;

-- Dates and temporal operands
SELECT DATE '2024-01-15' BETWEEN DATE '2024-01-01' AND DATE '2024-01-31' AS between_date_static;
SELECT '2024-01-15' BETWEEN DATE '2024-01-01' AND DATE '2024-01-31' AS between_date_string_value;
SELECT DATE '2024-02-15' NOT BETWEEN '2024-01-01' AND '2024-01-31' AS not_between_date_string_bounds;

CREATE TEMPORARY TABLE _dynamodb.between_col (
  id INT PRIMARY KEY,
  i INT,
  d DECIMAL(10, 2),
  s VARCHAR(10),
  ci VARCHAR(10) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci,
  dt DATE,
  dtm DATETIME,
  tm TIME
) ENGINE=MEMORY;
INSERT INTO _dynamodb.between_col (id, i, d, s, ci, dt, dtm, tm) VALUES
  (1, 5, 2.50, '5', 'Hello', '2024-01-15', '2024-01-15 10:00:00', '10:00:00'),
  (2, 1, 1.00, '10', 'abc', '2024-02-01', '2024-01-01 00:00:00', '02:00:00'),
  (3, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

-- Column as the value, with static bounds
SELECT id, i BETWEEN 1 AND 5 AS m, i NOT BETWEEN 1 AND 5 AS nm FROM _dynamodb.between_col ORDER BY id;
SELECT id, d BETWEEN 1 AND 2 AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, s BETWEEN '1' AND '6' AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, ci BETWEEN 'HELLO' AND 'hello' AS m FROM _dynamodb.between_col ORDER BY id;

-- Column as the lower bound and the upper bound
SELECT id, 3 BETWEEN i AND 10 AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, 3 BETWEEN 1 AND i AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, 3 NOT BETWEEN i AND 10 AS nm FROM _dynamodb.between_col ORDER BY id;
SELECT id, '5' BETWEEN s AND '20' AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, 'hello' BETWEEN ci AND 'world' AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, DATE '2024-01-20' BETWEEN dt AND '2024-12-31' AS m FROM _dynamodb.between_col ORDER BY id;

-- Column operands in all three positions
SELECT id, i BETWEEN d AND 10 AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, i BETWEEN NULL AND i AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, s BETWEEN ci AND 'z' AS m FROM _dynamodb.between_col ORDER BY id;

-- Temporal columns
SELECT id, dt BETWEEN '2024-01-01' AND '2024-01-31' AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, dtm BETWEEN dt AND '2024-01-15 12:00:00' AS m FROM _dynamodb.between_col ORDER BY id;
SELECT id, tm BETWEEN '01:00:00' AND '05:00:00' AS m FROM _dynamodb.between_col ORDER BY id;

-- WHERE clause
SELECT id FROM _dynamodb.between_col WHERE i BETWEEN 1 AND 5 ORDER BY id;
SELECT id FROM _dynamodb.between_col WHERE i NOT BETWEEN 1 AND 5 ORDER BY id;
SELECT id FROM _dynamodb.between_col WHERE ci BETWEEN 'HELLO' AND 'ZEBRA' ORDER BY id;
SELECT id FROM _dynamodb.between_col WHERE dt BETWEEN '2024-01-01' AND '2024-01-31' ORDER BY id;

-- BETWEEN inside SUM, as an aggregate and as a window
SELECT SUM(i BETWEEN 1 AND 5) AS sum_between FROM _dynamodb.between_col;
SELECT SUM(i NOT BETWEEN 1 AND 5) AS sum_not_between FROM _dynamodb.between_col;
SELECT id, SUM(i BETWEEN 1 AND 5) OVER () AS w_sum_between FROM _dynamodb.between_col ORDER BY id;
SELECT id, SUM(i BETWEEN 1 AND 5) OVER (ORDER BY id) AS w_running_between FROM _dynamodb.between_col ORDER BY id;

DROP TEMPORARY TABLE _dynamodb.between_col;
