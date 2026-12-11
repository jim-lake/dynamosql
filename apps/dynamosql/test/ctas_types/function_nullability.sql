CREATE DATABASE IF NOT EXISTS ctas_types_fnull;
USE ctas_types_fnull;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS src;
CREATE TEMPORARY TABLE src (s VARCHAR(20) NOT NULL, n INT NOT NULL, d DATE NOT NULL, sn VARCHAR(20) NULL, nn INT NULL);
INSERT INTO src VALUES ('abc', 3, '2020-01-02', NULL, NULL);

DROP TEMPORARY TABLE IF EXISTS t_fn_concat;
CREATE TEMPORARY TABLE t_fn_concat AS SELECT
  CONCAT(s, 'a') AS c_s, CONCAT(sn, 'a') AS c_sn, CONCAT(s, nn) AS c_nn, CONCAT(s, sn) AS c_s_sn,
  CONCAT_WS(',', s, 'a') AS w_s, CONCAT_WS(',', sn, 'a') AS w_sn, CONCAT_WS(',', s, sn) AS w_s_sn,
  CONCAT_WS(sn, s, 'a') AS w_sep_n, CONCAT_WS(',', nn, s) AS w_nn, CONCAT_WS(',', s, s) AS w_s_s,
  QUOTE(s) AS q_s, QUOTE(sn) AS q_sn, QUOTE(d) AS q_d,
  UPPER(s) AS up_s, UPPER(sn) AS up_sn, UCASE(s) AS uc_s, UPPER(nn) AS up_nn,
  LOWER(s) AS lo_s, LCASE(sn) AS lc_sn, LOWER(d) AS lo_d
FROM src;
SHOW COLUMNS FROM t_fn_concat;
DROP TEMPORARY TABLE t_fn_concat;

DROP TEMPORARY TABLE IF EXISTS t_fn_substr;
CREATE TEMPORARY TABLE t_fn_substr AS SELECT
  SUBSTRING(s, 1, 1) AS ss_s, SUBSTRING(sn, 1, 1) AS ss_sn, SUBSTRING(s, nn, 1) AS ss_nn,
  SUBSTRING(s, 0, 1) AS ss_zero, SUBSTRING(s, 10, 1) AS ss_out, SUBSTR(s, 2) AS sub_s,
  MID(s, 1, 1) AS mid_s, MID(sn, 1, 1) AS mid_sn, SUBSTRING(s FROM 1 FOR 1) AS ss_from,
  SUBSTRING(s FROM sn FOR 1) AS ss_from_sn, SUBSTRING_INDEX(s, 'b', 1) AS si_s,
  LEFT(s, 2) AS l_s, LEFT(s, nn) AS l_nn, LEFT(s, -1) AS l_neg, LEFT(sn, 1) AS l_sn,
  RIGHT(s, -1) AS r_neg, RIGHT(sn, 1) AS r_sn
FROM src;
SHOW COLUMNS FROM t_fn_substr;
DROP TEMPORARY TABLE t_fn_substr;

DROP TEMPORARY TABLE IF EXISTS t_fn_trim;
CREATE TEMPORARY TABLE t_fn_trim AS SELECT
  TRIM(s) AS tr_s, TRIM(sn) AS tr_sn, TRIM(BOTH 'x' FROM s) AS tr_lit, TRIM(BOTH sn FROM s) AS tr_sn_from,
  LTRIM(s) AS lt_s, RTRIM(s) AS rt_s, RTRIM(sn) AS rt_sn,
  REVERSE(s) AS rev_s, REVERSE(sn) AS rev_sn,
  REPLACE(s, 'a', 'b') AS rp_s, REPLACE(s, sn, 'x') AS rp_sn_from, REPLACE(s, 'a', sn) AS rp_sn_to,
  REPEAT(s, 2) AS rep_lit, REPEAT(s, 0) AS rep_zero, REPEAT(s, -1) AS rep_neg, REPEAT(s, n) AS rep_col,
  LPAD(s, 5, 'x') AS lp_lit, LPAD(s, -1, 'x') AS lp_neg, LPAD(s, 2, '') AS lp_empty, LPAD(s, n, 'x') AS lp_col,
  LPAD(s, 5, sn) AS lp_pad_sn, RPAD(s, 5, 'x') AS rp_lit, RPAD(s, n - 5, 'x') AS rp_expr,
  INSERT(s, 1, 1, 'x') AS ins_lit, INSERT(s, 10, 1, 'x') AS ins_out, INSERT(s, 1, nn, 'x') AS ins_nn,
  SPACE(2) AS sp_lit, SPACE(-1) AS sp_neg, SPACE(n) AS sp_col, SPACE(n - 5) AS sp_expr
FROM src;
SHOW COLUMNS FROM t_fn_trim;
DROP TEMPORARY TABLE t_fn_trim;

DROP TEMPORARY TABLE IF EXISTS t_fn_encode;
CREATE TEMPORARY TABLE t_fn_encode AS SELECT
  HEX(s) AS hx_s, HEX(n) AS hx_n, HEX(sn) AS hx_sn, HEX(d) AS hx_d,
  TO_BASE64(s) AS b64_s, TO_BASE64(sn) AS b64_sn, MD5(s) AS md5_s, MD5(sn) AS md5_sn,
  SHA1(s) AS sha1_s, SHA2(s, 256) AS sha2_s, SOUNDEX(s) AS sx_s, SOUNDEX(sn) AS sx_sn,
  FORMAT(n, 2) AS fm_n, FORMAT(nn, 2) AS fm_nn, FORMAT(n, -1) AS fm_neg,
  BIN(n) AS bin_n, OCT(n) AS oct_n, CONV(n, 10, 2) AS conv_n,
  UNHEX(s) AS unhex_s, FROM_BASE64(s) AS fb64_s, FROM_BASE64(sn) AS fb64_sn
FROM src;
SHOW COLUMNS FROM t_fn_encode;
DROP TEMPORARY TABLE t_fn_encode;

DROP TEMPORARY TABLE IF EXISTS t_fn_search;
CREATE TEMPORARY TABLE t_fn_search AS SELECT
  ELT(n, 'a', 'b', 'c') AS elt_n, ELT(9, 'a') AS elt_out, ELT(1, s, sn) AS elt_sn, ELT(1, s, 'x') AS elt_s,
  FIELD(s, 'a', 'abc') AS fld_s, FIELD(sn, 'a', 'b') AS fld_sn,
  FIND_IN_SET(s, 'a,abc') AS fis_s, FIND_IN_SET(sn, 'a,b') AS fis_sn,
  STRCMP(s, sn) AS sc_sn, STRCMP(s, 'x') AS sc_lit,
  CHAR_LENGTH(s) AS cl_s, CHAR_LENGTH(sn) AS cl_sn, LENGTH(sn) AS len_sn, BIT_LENGTH(s) AS bl_s,
  INSTR(s, 'a') AS in_s, INSTR(sn, 'a') AS in_sn, LOCATE('a', s) AS loc_s, LOCATE(s, 'a') AS loc_lit_s,
  POSITION(sn IN s) AS pos_sn, CRC32(s) AS crc_s, CRC32(sn) AS crc_sn,
  ABS(n) AS abs_n, ABS(nn) AS abs_nn
FROM src;
SHOW COLUMNS FROM t_fn_search;
DROP TEMPORARY TABLE t_fn_search;

DROP TEMPORARY TABLE src;

DROP DATABASE ctas_types_fnull;
