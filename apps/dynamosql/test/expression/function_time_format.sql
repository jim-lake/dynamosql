-- TIME_FORMAT() tests
SELECT TIME_FORMAT('10:11:12', '%H:%i:%s') AS time_format_hms;
SELECT TIME_FORMAT('100:00:00', '%H') AS time_format_over_24;
SELECT TIME_FORMAT('00:05:00', '%h %I %l %p') AS time_format_12h;
SELECT TIME_FORMAT('12:30:00', '%h %l %p') AS time_format_noon;
SELECT TIME_FORMAT('12:00:00.123456', '%f %r %T %%') AS time_format_fraction_r_t;
SELECT TIME_FORMAT('-01:02:03', '%H:%i:%s') AS time_format_negative;
SELECT TIME_FORMAT('-01:02:03', '%k') AS time_format_negative_k;
SELECT TIME_FORMAT('-01:02:03', '%p') AS time_format_negative_p;
SELECT TIME_FORMAT('-01:02:03', '%%%H') AS time_format_negative_literal;
SELECT TIME_FORMAT('-00:00:00.5', '%f') AS time_format_negative_fraction;
SELECT TIME_FORMAT('-838:59:59', '%H') AS time_format_negative_max;
SELECT TIME_FORMAT('10:00:00', '%Y %y %m %c %d %e') AS time_format_date_zero;
SELECT TIME_FORMAT('10:00:00', '%q %1 x%') AS time_format_unknown_literal;
SELECT TIME_FORMAT('10:00:00', '') AS time_format_empty_format;
SELECT TIME_FORMAT('10:00:00.5', '%f') AS time_format_micro_half;
SELECT TIME_FORMAT('10:00:00', '%H%i%s%f') AS time_format_widths;
SELECT TIME_FORMAT('10:00:00', '%W') AS time_format_date_only_w;
SELECT TIME_FORMAT('10:00:00', '%H %a') AS time_format_date_only_a;
SELECT TIME_FORMAT('10:00:00', '%H %j') AS time_format_date_only_j;
SELECT TIME_FORMAT('10:00:00', '%H %x') AS time_format_date_only_x;
SELECT TIME_FORMAT('10:00:00', '%H %w') AS time_format_date_only_w_digit;
SELECT TIME_FORMAT('10:00:00', '%H %M') AS time_format_date_only_capital_m;
SELECT TIME_FORMAT('10:00:00', '%H %D') AS time_format_date_only_d;
SELECT TIME_FORMAT('10:00:00', '%H %U') AS time_format_date_only_u;
SELECT TIME_FORMAT('10:00:00', '%H %V') AS time_format_date_only_v;
SELECT TIME_FORMAT('10:00:00', '%H %X') AS time_format_date_only_capital_x;
SELECT TIME_FORMAT('10:00:00', '%H %u') AS time_format_date_only_u_lower;
SELECT TIME_FORMAT('10:00:00', '%H %b') AS time_format_date_only_b;
SELECT TIME_FORMAT(NULL, '%H') AS time_format_null_time;
SELECT TIME_FORMAT('10:00:00', NULL) AS time_format_null_format;
SELECT TIME_FORMAT('10:00:00', '%H') AS time_format_hour_only;
SELECT IF(1, TIME_FORMAT('10:11:12', '%H:%i'), 'no') AS time_format_if_true;
SELECT IF(0, TIME_FORMAT('10:11:12', '%H:%i'), 'no') AS time_format_if_false;

CREATE DATABASE IF NOT EXISTS time_format_db;
USE time_format_db;
DROP TEMPORARY TABLE IF EXISTS time_format_tmp;
CREATE TEMPORARY TABLE time_format_tmp (
  id INT PRIMARY KEY,
  t TIME(6),
  f VARCHAR(20)
);
INSERT INTO time_format_tmp VALUES
  (1, '10:11:12.5', '%H:%i:%s'),
  (2, '-01:02:03', '%h:%i %p'),
  (3, NULL, '%H'),
  (4, '100:00:00', '%H'),
  (5, '00:00:00', NULL);
SELECT id, TIME_FORMAT(t, '%H:%i:%s') AS time_format_column_static FROM time_format_tmp ORDER BY id;
SELECT id, TIME_FORMAT(t, f) AS time_format_column_format FROM time_format_tmp ORDER BY id;
SELECT id, TIME_FORMAT(t, '%f') AS time_format_column_fraction FROM time_format_tmp ORDER BY id;
SELECT id, TIME_FORMAT(t, '%H %W') AS time_format_column_date_only FROM time_format_tmp ORDER BY id;
SELECT id, IF(id > 2, TIME_FORMAT(t, '%H:%i'), 'early') AS time_format_column_if FROM time_format_tmp ORDER BY id;
SELECT MIN(TIME_FORMAT(t, '%H:%i')) AS time_format_min FROM time_format_tmp;
SELECT MAX(TIME_FORMAT(t, '%H:%i')) AS time_format_max FROM time_format_tmp;
SELECT COUNT(TIME_FORMAT(t, '%H')) AS time_format_count FROM time_format_tmp;
SELECT id, MAX(TIME_FORMAT(t, '%H:%i')) OVER () AS time_format_window FROM time_format_tmp ORDER BY id;
DROP TEMPORARY TABLE time_format_tmp;
DROP DATABASE IF EXISTS time_format_db;
