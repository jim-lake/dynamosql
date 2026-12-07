SET @@session.div_precision_increment = 4;

-- Hex and bit literals in numeric context
SELECT 0xFF = 255 AS result;
SELECT 0x41 > 64 AS result;
SELECT 0x41 = 'A' AS result;
SELECT 0xFF + 0 AS result;
SELECT 0x0141 + 0 AS result;
SELECT b'1010' + 0 AS result;
SELECT 0x41 - 1 AS result;
SELECT 0x41 * 2 AS result;
SELECT 0x41 / 2 AS result;
SELECT 0x41 DIV 2 AS result;
SELECT 0x41 % 10 AS result;
SELECT ABS(0xFF) AS result;
SELECT -0x41 AS result;
SELECT -b'1010' AS result;
SELECT CAST(0x41 AS SIGNED) AS result;
SELECT SUM(0x41) AS result;

-- Binary strings in numeric context are parsed as text
SELECT CAST('12' AS BINARY) + 0 AS result;
SELECT UNHEX('3132') + 0 AS result;
SELECT CAST(CAST('12' AS BINARY) AS SIGNED) AS result;

-- Hex literal with a column
SELECT i + 0x41 AS result FROM (SELECT 1 AS i) t;
