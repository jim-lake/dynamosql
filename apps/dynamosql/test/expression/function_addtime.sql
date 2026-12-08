-- ADDTIME() tests
SELECT ADDTIME('00:00:01', '00:00:02') AS addtime_time_string;
SELECT ADDTIME('10:20:30', '-01:00:00') AS addtime_negative;
SELECT ADDTIME('838:00:00', '01:00:00') AS addtime_clamp_high;
SELECT ADDTIME('-838:00:00', '-01:00:00') AS addtime_clamp_low;
SELECT ADDTIME('00:00:00.999999', '00:00:00.000002') AS addtime_fraction_carry;
SELECT ADDTIME('2000-01-01 00:00:00', '01:30:00') AS addtime_datetime;
SELECT ADDTIME('2000-01-01 23:59:59', '00:00:01') AS addtime_datetime_rollover;
SELECT ADDTIME('2000-01-01 00:00:00.999999', '00:00:00.000002') AS addtime_datetime_fraction;
SELECT ADDTIME('2000-01-01 00:00:00', '-00:00:01') AS addtime_datetime_negative;
SELECT ADDTIME(NULL, '01:00:00') AS addtime_null_base;
SELECT ADDTIME('00:00:01', NULL) AS addtime_null_amount;
SELECT ADDTIME(CAST('2000-01-01 00:00:00' AS DATETIME), '00:00:01') AS addtime_datetime_cast;
SELECT ADDTIME(CAST('00:00:10' AS TIME), '00:00:05') AS addtime_time_cast;

-- SUBTIME() tests
SELECT SUBTIME('00:00:01', '00:00:02') AS subtime_time_string;
SELECT SUBTIME('10:20:30', '-01:00:00') AS subtime_negative;
SELECT SUBTIME('-838:00:00', '01:00:00') AS subtime_clamp_low;
SELECT SUBTIME('2000-01-01 00:00:00', '00:00:01') AS subtime_datetime;
SELECT SUBTIME('2000-01-01 00:00:00.5', '00:00:01') AS subtime_datetime_fraction;
SELECT SUBTIME(NULL, '01:00:00') AS subtime_null_base;
SELECT SUBTIME('00:00:01', NULL) AS subtime_null_amount;
SELECT SUBTIME(CAST('2000-01-01 00:00:00' AS DATETIME), '00:00:01') AS subtime_datetime_cast;
SELECT SUBTIME(CAST('00:00:10' AS TIME), '00:00:05') AS subtime_time_cast;
SELECT ADDTIME('00:00:01.5', '00:00:00.25') AS addtime_string_fraction;
SELECT ADDTIME('00:00:01', '00:00:02') AS addtime_string_whole;
SELECT ADDTIME('00:00:01.5', '00:00:01') AS addtime_string_fraction_whole;
SELECT ADDTIME('00:00:01.5', '00:00:00.000') AS addtime_string_zero_fraction;
SELECT ADDTIME('00:00:01', '00:00:00.5') AS addtime_string_amount_fraction;
SELECT ADDTIME('00:00:01.000', '00:00:01') AS addtime_string_zero_base_fraction;
SELECT ADDTIME('2000-01-01 00:00:01', '00:00:01') AS addtime_string_datetime_whole;
SELECT ADDTIME('2000-01-01 00:00:00.5', '00:00:01') AS addtime_string_datetime_fraction;
SELECT ADDTIME(CAST('00:00:01.5' AS TIME(1)), '00:00:00.25') AS addtime_time_typed_fraction;
SELECT SUBTIME('00:00:01.5', '00:00:00.25') AS subtime_string_fraction;
SELECT SUBTIME('00:00:01.5', '00:00:00.5') AS subtime_string_whole;
SELECT SUBTIME('2000-01-01 00:00:01.5', '00:00:00.25') AS subtime_string_datetime_fraction;
