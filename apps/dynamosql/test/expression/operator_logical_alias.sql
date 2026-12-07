-- Logical AND and OR operators: && ||
SELECT 1 && 1 AS static_and_true;
SELECT 1 && 0 AS static_and_false;
SELECT 0 && 1 AS static_and_false_left;
SELECT 1 && NULL AS static_and_null;
SELECT 0 && NULL AS static_and_false_null;
SELECT NULL && 0 AS static_null_and_false;
SELECT 2.5 && 0.0 AS static_and_decimal;
SELECT 'abc' && 1 AS static_and_string;
SELECT 1 || 0 AS static_or_true;
SELECT 0 || 0 AS static_or_false;
SELECT 1 || NULL AS static_or_true_null;
SELECT 0 || NULL AS static_or_null;
SELECT NULL || 1 AS static_null_or_true;
SELECT NULL || 0 AS static_null_or_false;
SELECT 1 && 0 || 1 AS static_precedence;

CREATE DATABASE IF NOT EXISTS op_logical_cols;
CREATE TEMPORARY TABLE op_logical_cols.probe (id INT PRIMARY KEY, a INT, b INT, d DECIMAL(10,2), s VARCHAR(20));
INSERT INTO op_logical_cols.probe VALUES (1, 1, 0, 0.00, 'x'), (2, 0, NULL, 2.50, ''), (3, NULL, 5, NULL, '0');
SELECT id, a && b AS col_and FROM op_logical_cols.probe ORDER BY id;
SELECT id, a || b AS col_or FROM op_logical_cols.probe ORDER BY id;
SELECT id, a && 1 AS col_and_static, 0 || a AS static_or_col FROM op_logical_cols.probe ORDER BY id;
SELECT id, d && s AS dec_and_str, d || s AS dec_or_str FROM op_logical_cols.probe ORDER BY id;
SELECT id, SUM(a || b) OVER () AS sum_window FROM op_logical_cols.probe ORDER BY id;
DROP TEMPORARY TABLE op_logical_cols.probe;
