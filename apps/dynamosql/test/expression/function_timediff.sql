-- TIMEDIFF() tests
SELECT TIMEDIFF('00:00:01', '00:00:00') AS timediff_time;
SELECT TIMEDIFF('00:00:00', '00:00:01') AS timediff_time_negative;
SELECT TIMEDIFF('838:59:59', '-838:59:59') AS timediff_clamp;
SELECT TIMEDIFF('00:00:01.5', '00:00:00.25') AS timediff_fraction;
SELECT TIMEDIFF('2000-01-02 00:00:00', '2000-01-01 00:00:00') AS timediff_datetime_24h;
SELECT TIMEDIFF('2000-01-01 00:00:00', '2000-01-01 00:00:01') AS timediff_datetime_negative;
SELECT TIMEDIFF('2000-01-01 00:00:01', '2000-01-01 00:00:00') AS timediff_datetime_one_second;
SELECT TIMEDIFF(CAST('2000-01-01 00:00:01' AS DATETIME), '2000-01-01 00:00:00') AS timediff_datetime_cast;
SELECT TIMEDIFF('2000-01-01 00:00:01', '00:00:00') AS timediff_datetime_time_mismatch;
SELECT TIMEDIFF('00:00:01', '2000-01-01 00:00:00') AS timediff_time_datetime_mismatch;
SELECT TIMEDIFF(NULL, '00:00:00') AS timediff_null_first;
SELECT TIMEDIFF('00:00:01', NULL) AS timediff_null_second;
SELECT TIMEDIFF(CAST('00:00:10' AS TIME), '00:00:05') AS timediff_time_cast;
SELECT TIMEDIFF('2000-01-01 00:00:00.5', '2000-01-01 00:00:00') AS timediff_datetime_fraction_scale;
SELECT TIMEDIFF('00:00:01.5', '00:00:00.25') AS timediff_time_fraction_scale;
