-- Unaliased NULL literals are named NULL, whatever the case of the source text
CREATE DATABASE IF NOT EXISTS literal_column_names;
SELECT NULL;
SELECT null;
SELECT Null;
SELECT NULL UNION SELECT NULL;
SELECT NULL UNION SELECT 1;
SELECT NULL AS n, null;
SELECT 1 + 1;
SELECT 1 UNION SELECT 1 + 1;
SELECT 1 + 1 FROM (SELECT 1 a UNION ALL SELECT 2) t;
SELECT t.a, a + 1 FROM (SELECT 1 a) t;
CREATE TEMPORARY TABLE literal_column_names.probe_expr AS SELECT 1 + 1;
SELECT * FROM literal_column_names.probe_expr;
SELECT TRUE, FALSE;
SELECT * FROM (SELECT TRUE, FALSE) x;
