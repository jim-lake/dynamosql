-- CONVERT_TZ() tests
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+08:00') AS convert_tz_basic;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+00:00') AS convert_tz_same_zone;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+08:00', '+00:00') AS convert_tz_to_utc;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+08:00', '-05:30') AS convert_tz_negative_offset;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+8:00', '+8:30') AS convert_tz_short_offset;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+14:00') AS convert_tz_max_offset;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '-13:59', '+00:00') AS convert_tz_min_offset;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+14:01') AS convert_tz_over_max_null;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '-14:00', '+00:00') AS convert_tz_under_min_null;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+01:60') AS convert_tz_minutes_null;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+01:00:00') AS convert_tz_seconds_null;
SELECT CONVERT_TZ('2020-01-01 10:00:00', 'UTC', '+01:00') AS convert_tz_named_null;
SELECT CONVERT_TZ(NULL, '+00:00', '+08:00') AS convert_tz_null_date;
SELECT CONVERT_TZ('2020-01-01 10:00:00', NULL, '+08:00') AS convert_tz_null_from;
SELECT CONVERT_TZ('2020-01-01 10:00:00', '+00:00', NULL) AS convert_tz_null_to;
SELECT CONVERT_TZ('2020-02-30 10:00:00', '+00:00', '+08:00') AS convert_tz_invalid_date_null;
SELECT CONVERT_TZ('2020-01-01 10:00:00.25', '+00:00', '+01:00') AS convert_tz_fraction_one;
SELECT CONVERT_TZ('2020-01-01 10:00:00.123456', '+00:00', '+01:00') AS convert_tz_fraction_six;
SELECT CONVERT_TZ('2020-01-01 10:00:00.5', '+00:00', '+01:00') AS convert_tz_fraction_half;
SELECT CONVERT_TZ('2020-01-01', '+00:00', '+01:00') AS convert_tz_date_input;
SELECT CONVERT_TZ('2038-01-19 03:14:07', '+00:00', '+01:00') AS convert_tz_range_max;
SELECT CONVERT_TZ('2038-01-19 03:14:08', '+00:00', '+01:00') AS convert_tz_after_range_converts;
SELECT IF(1, CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+08:00'), 'no') AS convert_tz_if_true;
SELECT IF(0, CONVERT_TZ('2020-01-01 10:00:00', '+00:00', '+08:00'), 'no') AS convert_tz_if_false;

CREATE DATABASE IF NOT EXISTS convert_tz_db;
USE convert_tz_db;
DROP TEMPORARY TABLE IF EXISTS convert_tz_tmp;
CREATE TEMPORARY TABLE convert_tz_tmp (
  id INT PRIMARY KEY,
  d DATETIME(3),
  from_tz VARCHAR(10),
  to_tz VARCHAR(10)
);
INSERT INTO convert_tz_tmp VALUES
  (1, '2020-01-01 10:00:00.123', '+00:00', '+08:00'),
  (2, '2020-06-15 12:30:00', '+08:00', '-05:00'),
  (3, NULL, '+00:00', '+01:00'),
  (4, '2020-01-01 10:00:00', NULL, '+01:00'),
  (5, '2020-01-01 10:00:00', '+00:00', 'UTC');
SELECT id, CONVERT_TZ(d, from_tz, to_tz) AS convert_tz_column FROM convert_tz_tmp ORDER BY id;
SELECT id, CONVERT_TZ(d, '+00:00', to_tz) AS convert_tz_column_to FROM convert_tz_tmp ORDER BY id;
SELECT id, IF(id > 2, CONVERT_TZ(d, from_tz, to_tz), 'early') AS convert_tz_column_if FROM convert_tz_tmp ORDER BY id;
SELECT MIN(CONVERT_TZ(d, from_tz, to_tz)) AS convert_tz_min FROM convert_tz_tmp;
SELECT MAX(CONVERT_TZ(d, from_tz, to_tz)) AS convert_tz_max FROM convert_tz_tmp;
SELECT COUNT(CONVERT_TZ(d, from_tz, to_tz)) AS convert_tz_count FROM convert_tz_tmp;
SELECT id, MAX(CONVERT_TZ(d, from_tz, to_tz)) OVER () AS convert_tz_window FROM convert_tz_tmp ORDER BY id;
DROP TEMPORARY TABLE convert_tz_tmp;
DROP DATABASE IF EXISTS convert_tz_db;
SELECT CONVERT_TZ('1969-12-31 23:59:59', '+00:00', '+01:00') AS a, CONVERT_TZ('1970-01-01 00:00:01', '+00:00', '+01:00') AS b, CONVERT_TZ('1970-01-01 01:00:00', '+01:00', '+00:00') AS c, CONVERT_TZ('1970-01-01 00:00:00.5', '+00:00', '+01:00') AS d;
SELECT CONVERT_TZ('3001-01-18 23:59:59', '+00:00', '+05:00') AS a, CONVERT_TZ('3001-01-19 03:14:07', '+00:00', '+01:00') AS b;
