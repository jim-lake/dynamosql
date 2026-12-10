CREATE DATABASE IF NOT EXISTS temporal_round;
USE temporal_round;

-- CAST AS DATETIME rounds fractional seconds half up to the target precision
SELECT CAST('2020-01-01 10:00:00.1234565' AS DATETIME(6)) AS result;
SELECT CAST('2020-01-01 10:00:00.1234565' AS DATETIME(3)) AS result;
SELECT CAST('2020-01-01 10:00:00.1234565' AS DATETIME(0)) AS result;
SELECT CAST('2020-01-01 10:00:00.1234564' AS DATETIME(6)) AS result;
SELECT CAST('2020-01-01 10:00:00.9995' AS DATETIME(3)) AS result;
SELECT CAST('2020-01-01 10:00:00.4995' AS DATETIME(0)) AS result;

-- CAST AS DATETIME carries rounding into seconds, minutes, days and years
SELECT CAST('2020-12-31 23:59:59.9999995' AS DATETIME(6)) AS result;
SELECT CAST('2020-12-31 23:59:59.9995' AS DATETIME(3)) AS result;
SELECT CAST('2020-12-31 23:59:59.4995' AS DATETIME(0)) AS result;
SELECT CAST('2020-01-01 10:59:59.9999995' AS DATETIME(6)) AS result;
SELECT CAST('2020-01-01 10:59:59.9999995' AS DATETIME(0)) AS result;

-- TIMESTAMP literals round fractional seconds like CAST
SELECT TIMESTAMP '2020-01-01 10:00:00.1234565' AS result;
SELECT TIMESTAMP '2020-01-01 10:00:00.9999995' AS result;

-- CAST AS TIME rounds fractional seconds half up and carries into the next second
SELECT CAST('10:00:00.1234565' AS TIME(6)) AS result;
SELECT CAST('10:00:00.9995' AS TIME(3)) AS result;
SELECT CAST('10:00:59.9995' AS TIME(2)) AS result;
SELECT CAST('10:00:00.4995' AS TIME(0)) AS result;
SELECT CAST('-10:00:00.1234565' AS TIME(6)) AS result;
SELECT CAST('-10:00:00.9995' AS TIME(3)) AS result;

-- TIME literals round fractional seconds like CAST
SELECT TIME '10:00:00.1234565' AS result;
SELECT TIME '10:00:00.9995' AS result;

-- Inserts into DATETIME and TIME columns round fractional seconds
DROP TEMPORARY TABLE IF EXISTS temporal_round_t;
CREATE TEMPORARY TABLE temporal_round_t (id INT PRIMARY KEY, dt DATETIME(3), t TIME(2)) ENGINE=MEMORY;
INSERT INTO temporal_round_t VALUES (1, '2020-01-01 10:00:00.1234565', '10:00:00.1234565'), (2, '2020-12-31 23:59:59.9995', '10:00:59.9995'), (3, '2020-01-01 10:00:00.9995', '-10:00:00.9995');
SELECT id, dt, t FROM temporal_round_t ORDER BY id;
DROP TEMPORARY TABLE temporal_round_t;

-- A fraction that rounds to the same value compares equal to the rounded literal
SELECT CAST('2020-01-01 10:00:00.1234565' AS DATETIME(6)) = '2020-01-01 10:00:00.123457' AS eq;
SELECT CAST('2020-01-01 10:00:00.1234565' AS DATETIME(6)) = '2020-01-01 10:00:00.1234565' AS eq;

-- CAST and TIME clamp to the maximum TIME value after rounding, with the fraction set to zero
SELECT CAST('838:59:59.9999995' AS TIME(6)) AS result;
SELECT CAST('-838:59:59.9999995' AS TIME(6)) AS result;
SELECT CAST('838:59:59.5' AS TIME) AS result;
SELECT CAST('-838:59:59.5' AS TIME(0)) AS result;
SELECT CAST('839:00:00' AS TIME) AS result;
SELECT CAST('838:59:59.9999' AS TIME(3)) AS result;
