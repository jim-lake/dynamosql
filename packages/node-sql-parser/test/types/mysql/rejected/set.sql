-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 DAY;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = DATETIME '2023-01-01 12:00:00';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = CAST(str AS VARCHAR(10));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = CAST(str AS VARBINARY(10));
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = CAST(str AS TIMESTAMP);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = col IN @var_list;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = col IN $var_list;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 YEAR;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 QUARTER;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 MONTH;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 WEEK;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 HOUR;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 MINUTE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 SECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 MICROSECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 YEAR_MONTH;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 DAY_HOUR;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 DAY_MINUTE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 DAY_SECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 DAY_MICROSECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 HOUR_MINUTE;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 HOUR_SECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 HOUR_MICROSECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 MINUTE_SECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 MINUTE_MICROSECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = INTERVAL 1 SECOND_MICROSECOND;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6);
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = NOW() ON UPDATE NOW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = current_timestamp() ON UPDATE current_timestamp();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = Current_Timestamp() ON UPDATE Current_Timestamp();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = CuRrEnT_tImEsTaMp() ON UPDATE CuRrEnT_tImEsTaMp();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = now() ON UPDATE now();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = Now() ON UPDATE Now();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error)
SET @var = NoW() ON UPDATE NoW();
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because TO takes only RANDOM in SET PASSWORD, not a literal
SET PASSWORD FOR 'u'@'h' TO 'x';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because SET PASSWORD TO RANDOM takes no PASSWORD keyword
SET PASSWORD FOR 'u'@'h' TO RANDOM PASSWORD;
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because SET PASSWORD requires a value after the user
SET PASSWORD FOR 'u'@'h';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because TO takes only RANDOM in SET PASSWORD, not a literal
SET PASSWORD FOR CURRENT_USER() TO 'x';
-- reason: MySQL 8.4 rejects this statement with error 1064 (syntax error) because = takes a quoted string, not RANDOM PASSWORD
SET PASSWORD FOR 'u'@'h' = RANDOM PASSWORD;
