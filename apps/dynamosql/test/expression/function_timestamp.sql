-- TIMESTAMP() tests
SELECT TIMESTAMP('2003-12-31') AS timestamp_date;
SELECT TIMESTAMP('2003-12-31 12:00:00') AS timestamp_datetime;
SELECT TIMESTAMP(NULL) AS timestamp_null;
SELECT TIMESTAMP(CAST('2003-12-31 12:00:00' AS DATETIME)) AS timestamp_datetime_cast;
SELECT TIMESTAMP('2003-12-31 12:00:00', '12:00:00') AS timestamp_two_args;
SELECT TIMESTAMP('2003-12-31 12:00:00', '-12:00:00') AS timestamp_two_args_negative;
SELECT TIMESTAMP('2003-12-31 12:00:00', NULL) AS timestamp_two_args_null;
SELECT TIMESTAMP(CAST('2003-12-31 12:00:00' AS DATETIME), '00:00:01') AS timestamp_two_args_cast;

-- TIMESTAMPADD() tests
SELECT TIMESTAMPADD(MINUTE, 1, '2003-01-02') AS timestampadd_minute;
SELECT TIMESTAMPADD(SECOND, 90, '2003-01-02 00:00:00') AS timestampadd_second;
SELECT TIMESTAMPADD(HOUR, 25, '2003-01-02 00:00:00') AS timestampadd_hour;
SELECT TIMESTAMPADD(DAY, 1, '2003-01-02 00:00:00') AS timestampadd_day;
SELECT TIMESTAMPADD(WEEK, 1, '2003-01-02 00:00:00') AS timestampadd_week;
SELECT TIMESTAMPADD(MONTH, 1, '2003-01-31') AS timestampadd_month_end;
SELECT TIMESTAMPADD(QUARTER, 1, '2003-01-31') AS timestampadd_quarter;
SELECT TIMESTAMPADD(YEAR, -1, '2003-02-28') AS timestampadd_year_negative;
SELECT TIMESTAMPADD(MICROSECOND, 500, '2003-01-02 00:00:00') AS timestampadd_microsecond;
SELECT TIMESTAMPADD(DAY, 1, CAST('2003-01-02 12:00:00' AS DATETIME)) AS timestampadd_datetime_cast;
SELECT TIMESTAMPADD(MONTH, NULL, '2003-01-02') AS timestampadd_null_amount;
SELECT TIMESTAMPADD(DAY, 1, NULL) AS timestampadd_null_date;
SELECT TIMESTAMP('2003-12-31 12:00:00.5') AS timestamp_fraction_scale;
SELECT TIMESTAMP('2003-12-31 12:00:00.5', '00:00:00.25') AS timestamp_two_args_fraction_scale;
SELECT TIMESTAMP('2003-12-31', '01:00:00.5') AS timestamp_two_args_date_fraction_scale;
