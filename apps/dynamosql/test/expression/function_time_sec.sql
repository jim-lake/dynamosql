-- SEC_TO_TIME tests
SELECT SEC_TO_TIME(3661) AS sec_to_time_1;
SELECT SEC_TO_TIME(0) AS sec_to_time_zero;
SELECT SEC_TO_TIME(86400) AS sec_to_time_day;
SELECT SEC_TO_TIME(-3661) AS sec_to_time_neg;
SELECT SEC_TO_TIME(NULL) AS sec_to_time_null;
SELECT SEC_TO_TIME('100') AS sec_to_time_string;
SELECT SEC_TO_TIME(100.5) AS sec_to_time_fraction;
SELECT SEC_TO_TIME(3000.25) AS sec_to_time_fraction_2;
SELECT SEC_TO_TIME(-3000000) AS sec_to_time_clamp;

-- TIME_TO_SEC tests
SELECT TIME_TO_SEC('01:01:01') AS time_to_sec_1;
SELECT TIME_TO_SEC('00:00:00') AS time_to_sec_zero;
SELECT TIME_TO_SEC('24:00:00') AS time_to_sec_day;
SELECT TIME_TO_SEC('-01:01:01') AS time_to_sec_neg;
SELECT TIME_TO_SEC(NULL) AS time_to_sec_null;

-- Round trip tests
SELECT TIME_TO_SEC(SEC_TO_TIME(3661)) AS round_trip_1;
SELECT SEC_TO_TIME(TIME_TO_SEC('12:30:45')) AS round_trip_2;

-- Negative zero TIME values keep their sign when printed
SELECT CAST('-00:00:00' AS TIME) AS neg_zero_time, TIME_FORMAT('-00:00:00', '%H') AS neg_zero_format, CAST('-00:00:00.5' AS TIME(1)) AS neg_zero_fraction, CAST('-0:0:0' AS TIME) AS neg_zero_short;
SELECT CAST('-00:00:00' AS TIME) + 0 AS neg_zero_numeric, TIME_TO_SEC('-00:00:00') AS neg_zero_sec, HOUR('-00:00:00') AS neg_zero_hour, TIMEDIFF('00:00:00', '00:00:00') AS zero_timediff;
SELECT CAST('-00:00:00' AS TIME) = '00:00:00' AS neg_zero_eq_unsigned, CAST('-00:00:00' AS TIME) = '-00:00:00' AS neg_zero_eq_signed, CAST('00:00:00' AS TIME) = '-00:00:00' AS zero_eq_neg_zero, CAST('-00:00:00' AS TIME) = CAST('00:00:00' AS TIME) AS neg_zero_eq_zero_time, CAST('-00:00:00' AS TIME) < CAST('00:00:00' AS TIME) AS neg_zero_lt_zero_time;
SELECT CAST(CAST('-00:00:00' AS TIME) AS CHAR) AS neg_zero_cast_char, CONCAT(CAST('-00:00:00' AS TIME)) AS neg_zero_concat;
SELECT SEC_TO_TIME(-0.0) AS sec_to_time_neg_zero, MAKETIME(-0, 0, 0) AS make_time_neg_zero;
SELECT SEC_TO_TIME(-3661) AS sec_to_time_negative, SEC_TO_TIME(-1.5) AS sec_to_time_negative_fraction, MAKETIME(-1, 2, 3) AS make_time_negative;
SELECT SEC_TO_TIME(1.25) AS sec_to_time_scale_2, SEC_TO_TIME(1.5e0) AS sec_to_time_scale_double, SEC_TO_TIME('3.5') AS sec_to_time_scale_string;
