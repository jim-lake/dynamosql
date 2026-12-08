CREATE DATABASE IF NOT EXISTS ctas_types_nullability;
USE ctas_types_nullability;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS src;
CREATE TEMPORARY TABLE src (i INT NOT NULL, n INT NULL, u INT UNSIGNED NOT NULL, bg BIGINT NOT NULL, d DECIMAL(10,3) NOT NULL, dn DECIMAL(10,3) NULL, f DOUBLE NOT NULL, s VARCHAR(20) NOT NULL, sn VARCHAR(30) NULL, t TEXT NULL, lt LONGTEXT NULL, dt DATETIME(3) NOT NULL, dd DATE NOT NULL, tm TIME(2) NOT NULL, b VARBINARY(16) NULL);
INSERT INTO src VALUES (3, 4, 5, 6, 12.345, 1.5, 2.5, 'hello', 'world', 'text', 'long', '2020-01-02 03:04:05.678', '2020-01-02', '01:02:03.45', X'0102');

DROP TEMPORARY TABLE IF EXISTS t_nl_truncate;
CREATE TEMPORARY TABLE t_nl_truncate AS SELECT
  TRUNCATE(12.345, 1) AS a_lit, TRUNCATE(d, 0) AS a_d0, TRUNCATE(d, 1) AS a_d1, TRUNCATE(d, -1) AS a_dm1,
  TRUNCATE(d, 7) AS a_d7, TRUNCATE(i, 1) AS a_i, TRUNCATE(f, 1) AS a_f, TRUNCATE(dn, 2) AS a_dn, TRUNCATE(n, 0) AS a_n
FROM src;
SHOW COLUMNS FROM t_nl_truncate;
DROP TEMPORARY TABLE t_nl_truncate;

DROP TEMPORARY TABLE IF EXISTS t_nl_period;
CREATE TEMPORARY TABLE t_nl_period AS SELECT
  PERIOD_ADD(202001, 1) AS a_add_lit, PERIOD_ADD(i, i) AS a_add_col, PERIOD_DIFF(202002, 202001) AS a_diff_lit,
  PERIOD_DIFF(n, i) AS a_diff_n
FROM src;
SHOW COLUMNS FROM t_nl_period;
DROP TEMPORARY TABLE t_nl_period;

DROP TEMPORARY TABLE IF EXISTS t_nl_bits;
CREATE TEMPORARY TABLE t_nl_bits AS SELECT
  FIELD(s, 'a', 'hello') AS a_field, INTERVAL(i, 1, 2) AS a_interval, INTERVAL(n, 1, 2) AS a_interval_n,
  BIT_COUNT(i) AS a_bc, BIT_COUNT(n) AS a_bc_n, BIT_LENGTH(s) AS a_bl, CRC32(s) AS a_crc, CRC32(sn) AS a_crc_n,
  FIND_IN_SET('a', s) AS a_fis, FIND_IN_SET(sn, 'a') AS a_fis_n
FROM src;
SHOW COLUMNS FROM t_nl_bits;
DROP TEMPORARY TABLE t_nl_bits;

DROP TEMPORARY TABLE IF EXISTS t_nl_from_days;
CREATE TEMPORARY TABLE t_nl_from_days AS SELECT
  FROM_DAYS(730000) AS a_lit, FROM_DAYS(i + 730000) AS a_col
FROM src;
SHOW COLUMNS FROM t_nl_from_days;
DROP TEMPORARY TABLE t_nl_from_days;

DROP TEMPORARY TABLE IF EXISTS t_nl_operators;
CREATE TEMPORARY TABLE t_nl_operators AS SELECT
  i & 3 AS a_band, i | 3 AS a_bor, i ^ 3 AS a_bxor, i << 2 AS a_shl, i >> 1 AS a_shr, bg & 1 AS a_band_bg,
  ~i AS a_bnot, i && 1 AS a_and, i || 0 AS a_or, n & 3 AS a_band_n, i DIV 2 AS a_div, n DIV 2 AS a_div_n
FROM src;
SHOW COLUMNS FROM t_nl_operators;
DROP TEMPORARY TABLE t_nl_operators;

DROP TEMPORARY TABLE IF EXISTS t_nl_int_literals;
CREATE TEMPORARY TABLE t_nl_int_literals AS SELECT
  18446744073709551615 AS a_max_u64, 9223372036854775808 AS a_over_i64, 9223372036854775807 AS a_max_i64,
  18446744073709551615 DIV 1 AS a_div, 18446744073709551615 + 0 AS a_plus, 9223372036854775808 * 1 AS a_mul
FROM src;
SHOW COLUMNS FROM t_nl_int_literals;
DROP TEMPORARY TABLE t_nl_int_literals;

DROP TEMPORARY TABLE IF EXISTS t_nl_always;
CREATE TEMPORARY TABLE t_nl_always AS SELECT
  UUID_SHORT() AS a_uuid_short, LAST_INSERT_ID() AS a_last_insert_id, ROW_COUNT() AS a_row_count,
  CONNECTION_ID() AS a_connection_id, CURRENT_ROLE() AS a_current_role, BENCHMARK(1, 1) AS a_benchmark,
  UUID() AS a_uuid
FROM src;
SHOW COLUMNS FROM t_nl_always;
DROP TEMPORARY TABLE t_nl_always;

DROP TEMPORARY TABLE IF EXISTS t_nl_last_insert;
CREATE TEMPORARY TABLE t_nl_last_insert AS SELECT
  LAST_INSERT_ID(n) AS a_arg_n, LAST_INSERT_ID(i) AS a_arg_i
FROM src;
SHOW COLUMNS FROM t_nl_last_insert;
DROP TEMPORARY TABLE t_nl_last_insert;

DROP TEMPORARY TABLE IF EXISTS t_nl_collate;
CREATE TEMPORARY TABLE t_nl_collate AS SELECT
  s COLLATE utf8mb4_0900_bin AS a_str, i COLLATE utf8mb4_0900_bin AS a_int, 1 COLLATE utf8mb4_0900_bin AS a_lit,
  dt COLLATE utf8mb4_0900_bin AS a_dt, CONCAT(s) COLLATE utf8mb4_0900_bin AS a_concat
FROM src;
SHOW COLUMNS FROM t_nl_collate;
DROP TEMPORARY TABLE t_nl_collate;

DROP TEMPORARY TABLE IF EXISTS t_rand;
CREATE TEMPORARY TABLE t_rand AS SELECT RAND() AS a, RAND(1) AS b FROM src;
SHOW COLUMNS FROM t_rand;
DROP TEMPORARY TABLE t_rand;

DROP TEMPORARY TABLE src;
DROP DATABASE ctas_types_nullability;
