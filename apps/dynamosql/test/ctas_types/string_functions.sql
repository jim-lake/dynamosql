CREATE DATABASE IF NOT EXISTS ctas_types_str;
USE ctas_types_str;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS src_str;
CREATE TEMPORARY TABLE src_str (i INT NOT NULL, n INT NULL, d DECIMAL(10,2) NOT NULL, s VARCHAR(20) NOT NULL, sn VARCHAR(30) NULL, c CHAR(5) NOT NULL, t TEXT NULL);
INSERT INTO src_str VALUES (3, 4, 1.50, 'hello', 'world', 'abc', 'text');

DROP TEMPORARY TABLE IF EXISTS t_str_num_lit;
CREATE TEMPORARY TABLE t_str_num_lit AS SELECT
  ASCII('abc') AS a_ascii, ORD('abc') AS a_ord,
  CHAR_LENGTH('abc') AS a_cl, CHARACTER_LENGTH('abc') AS a_chl,
  LENGTH('abc') AS a_len, OCTET_LENGTH('abc') AS a_ol,
  INSTR('abcabc', 'b') AS a_instr, LOCATE('b', 'abcabc') AS a_loc, LOCATE('b', 'abcabc', 3) AS a_loc3,
  POSITION('b' IN 'abc') AS a_pos, STRCMP('a', 'b') AS a_strcmp;
SHOW COLUMNS FROM t_str_num_lit;
DROP TEMPORARY TABLE t_str_num_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_num_null;
CREATE TEMPORARY TABLE t_str_num_null AS SELECT
  ASCII(NULL) AS a_ascii, ORD(NULL) AS a_ord, CHAR_LENGTH(NULL) AS a_cl, LENGTH(NULL) AS a_len,
  INSTR(NULL, 'a') AS a_instr, LOCATE('a', NULL) AS a_loc, STRCMP(NULL, 'a') AS a_strcmp;
SHOW COLUMNS FROM t_str_num_null;
DROP TEMPORARY TABLE t_str_num_null;

DROP TEMPORARY TABLE IF EXISTS t_str_num_col;
CREATE TEMPORARY TABLE t_str_num_col AS SELECT
  ASCII(s) AS a_ascii, ASCII(sn) AS a_ascii_n, ORD(s) AS a_ord, ORD(sn) AS a_ord_n,
  CHAR_LENGTH(s) AS a_cl, CHAR_LENGTH(sn) AS a_cl_n, LENGTH(s) AS a_len, LENGTH(sn) AS a_len_n,
  OCTET_LENGTH(t) AS a_ol_t, INSTR(s, sn) AS a_instr, LOCATE(s, sn) AS a_loc, LOCATE(s, sn, i) AS a_loc3,
  STRCMP(s, c) AS a_strcmp, STRCMP(s, sn) AS a_strcmp_n,
  ASCII(i) AS a_ascii_i, CHAR_LENGTH(d) AS a_cl_d, LENGTH(n) AS a_len_n2
FROM src_str;
SHOW COLUMNS FROM t_str_num_col;
DROP TEMPORARY TABLE t_str_num_col;

DROP TEMPORARY TABLE IF EXISTS t_str_case_lit;
CREATE TEMPORARY TABLE t_str_case_lit AS SELECT
  UPPER('abc') AS a_up, LOWER('ABCDEF') AS a_low, UCASE('abc') AS a_uc, LCASE('abc') AS a_lc,
  UPPER('') AS a_up_e, UPPER(NULL) AS a_up_n, LOWER(123) AS a_low_i, UPPER(1.50) AS a_up_d,
  REVERSE('abc') AS a_rev, REVERSE(NULL) AS a_rev_n, REVERSE(12345) AS a_rev_i,
  LTRIM('  abc') AS a_lt, RTRIM('abc  ') AS a_rt, TRIM('  abc  ') AS a_tr, LTRIM(NULL) AS a_lt_n;
SHOW COLUMNS FROM t_str_case_lit;
DROP TEMPORARY TABLE t_str_case_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_case_col;
CREATE TEMPORARY TABLE t_str_case_col AS SELECT
  UPPER(s) AS a_up, UPPER(sn) AS a_up_n, LOWER(c) AS a_low, LCASE(t) AS a_lc_t, UCASE(i) AS a_uc_i, UPPER(d) AS a_up_d, LOWER(n) AS a_low_n,
  REVERSE(s) AS a_rev, REVERSE(sn) AS a_rev_n, REVERSE(i) AS a_rev_i,
  LTRIM(s) AS a_lt, RTRIM(sn) AS a_rt, TRIM(c) AS a_tr, TRIM(t) AS a_tr_t, LTRIM(i) AS a_lt_i, RTRIM(d) AS a_rt_d
FROM src_str;
SHOW COLUMNS FROM t_str_case_col;
DROP TEMPORARY TABLE t_str_case_col;

DROP TEMPORARY TABLE IF EXISTS t_str_trim_from_lit;
CREATE TEMPORARY TABLE t_str_trim_from_lit AS SELECT
  TRIM(LEADING 'x' FROM 'xxabcxx') AS a_tl, TRIM(TRAILING 'x' FROM 'xxabcxx') AS a_tt, TRIM(BOTH 'x' FROM 'xxabcxx') AS a_tb, TRIM('x' FROM 'xxabcxx') AS a_tf;
SHOW COLUMNS FROM t_str_trim_from_lit;
DROP TEMPORARY TABLE t_str_trim_from_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_trim_nofrom_lit;
CREATE TEMPORARY TABLE t_str_trim_nofrom_lit AS SELECT
  TRIM(LEADING FROM '  abc') AS a_tlf, TRIM(TRAILING FROM 'abc  ') AS a_ttf, TRIM(BOTH FROM '  abc  ') AS a_tbf;
SHOW COLUMNS FROM t_str_trim_nofrom_lit;
DROP TEMPORARY TABLE t_str_trim_nofrom_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_trim_null;
CREATE TEMPORARY TABLE t_str_trim_null AS SELECT
  TRIM(BOTH NULL FROM 'abc') AS a_tn, TRIM(BOTH 'x' FROM NULL) AS a_tn2, TRIM(NULL) AS a_tn3;
SHOW COLUMNS FROM t_str_trim_null;
DROP TEMPORARY TABLE t_str_trim_null;

DROP TEMPORARY TABLE IF EXISTS t_str_trim_col;
CREATE TEMPORARY TABLE t_str_trim_col AS SELECT
  TRIM(LEADING c FROM s) AS a_tl, TRIM(TRAILING sn FROM s) AS a_tt, TRIM(BOTH s FROM sn) AS a_tb,
  TRIM(c FROM t) AS a_tf, TRIM(LEADING FROM sn) AS a_tlf, TRIM(BOTH i FROM s) AS a_tbi
FROM src_str;
SHOW COLUMNS FROM t_str_trim_col;
DROP TEMPORARY TABLE t_str_trim_col;

DROP TEMPORARY TABLE IF EXISTS t_str_concat_lit;
CREATE TEMPORARY TABLE t_str_concat_lit AS SELECT
  CONCAT('abc', 'de') AS a_c2, CONCAT('a', 'b', 'c', 'dddd') AS a_c4, CONCAT('abc') AS a_c1,
  CONCAT('abc', NULL) AS a_cn, CONCAT(NULL, NULL) AS a_cnn, CONCAT('abc', 12) AS a_ci,
  CONCAT('a', 1.25) AS a_cd, CONCAT('a', 1e3) AS a_cf, CONCAT(1, 2) AS a_cii, CONCAT(1.5, 2.25) AS a_cdd,
  CONCAT('', '') AS a_ce;
SHOW COLUMNS FROM t_str_concat_lit;
DROP TEMPORARY TABLE t_str_concat_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_concat_col;
CREATE TEMPORARY TABLE t_str_concat_col AS SELECT
  CONCAT(s, c) AS a_c2, CONCAT(s, sn) AS a_c2n, CONCAT(s, 'x', c) AS a_c3, CONCAT(t, s) AS a_ct,
  CONCAT(i, s) AS a_ci, CONCAT(n, s) AS a_cn, CONCAT(d, s) AS a_cd, CONCAT(i, n) AS a_cin, CONCAT(d, d) AS a_cdd
FROM src_str;
SHOW COLUMNS FROM t_str_concat_col;
DROP TEMPORARY TABLE t_str_concat_col;

DROP TEMPORARY TABLE IF EXISTS t_str_concat_ws_lit;
CREATE TEMPORARY TABLE t_str_concat_ws_lit AS SELECT
  CONCAT_WS(',', 'a', 'b') AS a_w2, CONCAT_WS('|-|', 'abc', 'de', 'f') AS a_w3, CONCAT_WS(',', 'a') AS a_w1,
  CONCAT_WS(',', 'a', NULL) AS a_wn, CONCAT_WS(NULL, 'a', 'b') AS a_wsn, CONCAT_WS(',', NULL, NULL) AS a_wnn,
  CONCAT_WS(1, 2, 3) AS a_wi, CONCAT_WS(',', 1.25, 2) AS a_wd, CONCAT_WS(',', 1e3, 'a') AS a_wf;
SHOW COLUMNS FROM t_str_concat_ws_lit;
DROP TEMPORARY TABLE t_str_concat_ws_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_concat_ws_col;
CREATE TEMPORARY TABLE t_str_concat_ws_col AS SELECT
  CONCAT_WS(',', s, c) AS a_w2, CONCAT_WS(',', s, sn) AS a_w2n, CONCAT_WS(sn, s, c) AS a_wsn, CONCAT_WS(s, s, c) AS a_wsc,
  CONCAT_WS(',', t, s) AS a_wt, CONCAT_WS(',', i, n, d) AS a_wnum, CONCAT_WS(sn, n) AS a_ws1
FROM src_str;
SHOW COLUMNS FROM t_str_concat_ws_col;
DROP TEMPORARY TABLE t_str_concat_ws_col;

DROP TEMPORARY TABLE IF EXISTS t_str_left_lit;
CREATE TEMPORARY TABLE t_str_left_lit AS SELECT
  LEFT('abcdef', 3) AS a_l3, LEFT('abcdef', 10) AS a_l10, LEFT('abcdef', 0) AS a_l0, LEFT('abcdef', -1) AS a_lneg,
  RIGHT('abcdef', 3) AS a_r3, RIGHT('abcdef', 10) AS a_r10, RIGHT('abcdef', 0) AS a_r0,
  LEFT('abcdef', 2.6) AS a_ld, RIGHT('abcdef', 1e1) AS a_rf, LEFT('abcdef', NULL) AS a_ln, LEFT(NULL, 3) AS a_ln2,
  RIGHT(NULL, 3) AS a_rn, LEFT(12345, 2) AS a_li, LEFT(1.50, 2) AS a_ldec;
SHOW COLUMNS FROM t_str_left_lit;
DROP TEMPORARY TABLE t_str_left_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_left_col;
CREATE TEMPORARY TABLE t_str_left_col AS SELECT
  LEFT(s, 3) AS a_l3, LEFT(s, i) AS a_li, LEFT(s, n) AS a_ln, LEFT(sn, 3) AS a_lsn, LEFT(sn, 100) AS a_l100,
  RIGHT(s, 3) AS a_r3, RIGHT(s, i) AS a_ri, RIGHT(sn, n) AS a_rn, RIGHT(t, 2) AS a_rt, LEFT(i, 1) AS a_lint, RIGHT(d, 2) AS a_rd
FROM src_str;
SHOW COLUMNS FROM t_str_left_col;
DROP TEMPORARY TABLE t_str_left_col;

DROP TEMPORARY TABLE IF EXISTS t_str_substr_lit;
CREATE TEMPORARY TABLE t_str_substr_lit AS SELECT
  SUBSTR('abcdef', 2) AS a_s2, SUBSTR('abcdef', 2, 3) AS a_s23, SUBSTR('abcdef', -3) AS a_sneg, SUBSTR('abcdef', -3, 2) AS a_sneg2,
  SUBSTRING('abcdef', 2) AS a_sg2, SUBSTRING('abcdef', 2, 3) AS a_sg23,   MID('abcdef', 2) AS a_m2, MID('abcdef', 2, 3) AS a_m23, MID('abcdef', 2, 100) AS a_m100,
  SUBSTR('abcdef', 0) AS a_s0, SUBSTR('abcdef', 2, 0) AS a_s20, SUBSTR('abcdef', 2, -1) AS a_s2n,
  SUBSTR('abcdef', 1.5) AS a_sd, SUBSTR('abcdef', 2, 2.5) AS a_sd2, SUBSTR(NULL, 1) AS a_sn, SUBSTR('abc', NULL) AS a_sn2, SUBSTR('abc', 1, NULL) AS a_sn3,
  SUBSTR(12345, 2) AS a_si, SUBSTR(12.50, 2, 2) AS a_sdec;
SHOW COLUMNS FROM t_str_substr_lit;
DROP TEMPORARY TABLE t_str_substr_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_substr_from;
CREATE TEMPORARY TABLE t_str_substr_from AS SELECT
  SUBSTRING('abcdef' FROM 2) AS a_f2, SUBSTRING('abcdef' FROM 2 FOR 3) AS a_f23, SUBSTRING('abcdef' FROM -3) AS a_fneg, SUBSTRING('abcdef' FROM -3 FOR 2) AS a_fneg2,
  SUBSTRING('abcdef' FROM 0) AS a_f0, SUBSTRING('abcdef' FROM 2 FOR 0) AS a_f20, SUBSTRING('abcdef' FROM 2 FOR -1) AS a_f2n, SUBSTRING('abcdef' FROM 2 FOR 100) AS a_f2100,
  SUBSTRING('abcdef' FROM 1.5) AS a_fd, SUBSTRING('abcdef' FROM 2 FOR 2.5) AS a_fd2, SUBSTRING(NULL FROM 1) AS a_fn, SUBSTRING('abc' FROM NULL) AS a_fn2, SUBSTRING('abc' FROM 1 FOR NULL) AS a_fn3,
  SUBSTRING(12345 FROM 2) AS a_fi, SUBSTRING(12.50 FROM 2 FOR 2) AS a_fdec;
SHOW COLUMNS FROM t_str_substr_from;
DROP TEMPORARY TABLE t_str_substr_from;

DROP TEMPORARY TABLE IF EXISTS t_str_substr_from_col;
CREATE TEMPORARY TABLE t_str_substr_from_col AS SELECT
  SUBSTRING(s FROM 2) AS a_f2, SUBSTRING(s FROM i) AS a_fi, SUBSTRING(s FROM 2 FOR i) AS a_f2i, SUBSTRING(s FROM 2 FOR 3) AS a_f23, SUBSTRING(s FROM n FOR n) AS a_fnn,
  SUBSTRING(sn FROM 2) AS a_fg, SUBSTRING(c FROM 2 FOR 2) AS a_fc, SUBSTRING(t FROM 2) AS a_ft, SUBSTRING(i FROM 1) AS a_fint, SUBSTRING(d FROM 2) AS a_fd
FROM src_str;
SHOW COLUMNS FROM t_str_substr_from_col;
DROP TEMPORARY TABLE t_str_substr_from_col;

DROP TEMPORARY TABLE IF EXISTS t_str_substr_col;
CREATE TEMPORARY TABLE t_str_substr_col AS SELECT
  SUBSTR(s, 2) AS a_s2, SUBSTR(s, i) AS a_si, SUBSTR(s, 2, i) AS a_s2i, SUBSTR(s, 2, 3) AS a_s23, SUBSTR(s, n, n) AS a_snn,
  SUBSTRING(sn, 2) AS a_sg, MID(c, 2, 2) AS a_m, MID(t, 2) AS a_mt, SUBSTR(i, 1) AS a_sint, SUBSTR(d, 2) AS a_sd
FROM src_str;
SHOW COLUMNS FROM t_str_substr_col;
DROP TEMPORARY TABLE t_str_substr_col;

DROP TEMPORARY TABLE IF EXISTS t_str_substr_index;
CREATE TEMPORARY TABLE t_str_substr_index AS SELECT
  SUBSTRING_INDEX('a.b.c', '.', 2) AS a_si, SUBSTRING_INDEX('a.b.c', '.', -1) AS a_sineg, SUBSTRING_INDEX('abcdef', 'x', 1) AS a_six,
  SUBSTRING_INDEX(NULL, '.', 1) AS a_sin, SUBSTRING_INDEX('a.b', NULL, 1) AS a_sin2, SUBSTRING_INDEX('a.b', '.', NULL) AS a_sin3,
  SUBSTRING_INDEX(12.5, '.', 1) AS a_sidec, SUBSTRING_INDEX(1234, 3, 1) AS a_siint;
SHOW COLUMNS FROM t_str_substr_index;
DROP TEMPORARY TABLE t_str_substr_index;

DROP TEMPORARY TABLE IF EXISTS t_str_substr_index_col;
CREATE TEMPORARY TABLE t_str_substr_index_col AS SELECT
  SUBSTRING_INDEX(s, '.', 2) AS a_si, SUBSTRING_INDEX(s, c, i) AS a_sic, SUBSTRING_INDEX(sn, c, n) AS a_sn,
  SUBSTRING_INDEX(t, '.', 1) AS a_st, SUBSTRING_INDEX(i, '.', 1) AS a_sii, SUBSTRING_INDEX(d, '.', 1) AS a_sid
FROM src_str;
SHOW COLUMNS FROM t_str_substr_index_col;
DROP TEMPORARY TABLE t_str_substr_index_col;

DROP TEMPORARY TABLE IF EXISTS t_str_repeat_lit;
CREATE TEMPORARY TABLE t_str_repeat_lit AS SELECT
  REPEAT('ab', 3) AS a_r3, REPEAT('ab', 0) AS a_r0, REPEAT('ab', -1) AS a_rneg, REPEAT('ab', 1000) AS a_r1000,
  REPEAT('abc', 100000) AS a_rbig, REPEAT('ab', 2.5) AS a_rd, REPEAT('ab', 3e0) AS a_rf, REPEAT('ab', NULL) AS a_rn, REPEAT(NULL, 3) AS a_rn2,
  REPEAT(12, 3) AS a_ri, REPEAT(1.5, 2) AS a_rdec, REPEAT('', 5) AS a_re;
SHOW COLUMNS FROM t_str_repeat_lit;
DROP TEMPORARY TABLE t_str_repeat_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_repeat_col;
CREATE TEMPORARY TABLE t_str_repeat_col AS SELECT
  REPEAT(s, 3) AS a_r3, REPEAT(s, i) AS a_ri, REPEAT(s, n) AS a_rn, REPEAT(sn, 2) AS a_rsn, REPEAT(c, 10000) AS a_rbig,
  REPEAT('ab', i) AS a_rlit_i, REPEAT('ab', n) AS a_rlit_n, REPEAT(t, 2) AS a_rt, REPEAT(i, 2) AS a_rint, REPEAT(d, 2) AS a_rd
FROM src_str;
SHOW COLUMNS FROM t_str_repeat_col;
DROP TEMPORARY TABLE t_str_repeat_col;

DROP TEMPORARY TABLE IF EXISTS t_str_space;
CREATE TEMPORARY TABLE t_str_space AS SELECT
  SPACE(5) AS a_s5, SPACE(0) AS a_s0, SPACE(-1) AS a_sneg, SPACE(1000) AS a_s1000, SPACE(2.5) AS a_sd, SPACE(NULL) AS a_sn;
SHOW COLUMNS FROM t_str_space;
DROP TEMPORARY TABLE t_str_space;

DROP TEMPORARY TABLE IF EXISTS t_str_space_col;
CREATE TEMPORARY TABLE t_str_space_col AS SELECT
  SPACE(i) AS a_si, SPACE(n) AS a_sn, SPACE(d) AS a_sd
FROM src_str;
SHOW COLUMNS FROM t_str_space_col;
DROP TEMPORARY TABLE t_str_space_col;

DROP TEMPORARY TABLE IF EXISTS t_str_pad_lit;
CREATE TEMPORARY TABLE t_str_pad_lit AS SELECT
  LPAD('abc', 10, '*') AS a_l10, LPAD('abc', 2, '*') AS a_l2, LPAD('abc', 0, '*') AS a_l0, LPAD('abc', -1, '*') AS a_lneg,
  LPAD('abc', 5, 'xy') AS a_lxy, LPAD('abc', 5, '') AS a_le, LPAD('abc', 2.5, '*') AS a_ld, LPAD('abc', 100000, '*') AS a_lbig,
  RPAD('abc', 10, '*') AS a_r10, RPAD('abc', 2, '*') AS a_r2, RPAD('abc', 5, 'xy') AS a_rxy, RPAD('abc', 1e1, '*') AS a_rf,
  LPAD('abc', NULL, '*') AS a_ln, LPAD(NULL, 5, '*') AS a_ln2, LPAD('abc', 5, NULL) AS a_ln3, RPAD(NULL, 5, '*') AS a_rn,
  LPAD(12, 5, 0) AS a_li, RPAD(1.5, 6, 0) AS a_rdec;
SHOW COLUMNS FROM t_str_pad_lit;
DROP TEMPORARY TABLE t_str_pad_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_pad_col;
CREATE TEMPORARY TABLE t_str_pad_col AS SELECT
  LPAD(s, 10, '*') AS a_l10, LPAD(s, i, '*') AS a_li, LPAD(s, n, '*') AS a_ln, LPAD('abc', i, '*') AS a_llit_i, LPAD('abc', n, '*') AS a_llit_n,
  LPAD(s, 10, c) AS a_lc, LPAD(sn, 10, '*') AS a_lsn, LPAD(t, 10, '*') AS a_lt, LPAD(s, 10, sn) AS a_lpn,
  RPAD(s, 10, '*') AS a_r10, RPAD(s, i, '*') AS a_ri, RPAD(sn, n, c) AS a_rn, RPAD(t, 4, '*') AS a_rt, RPAD(i, 6, '0') AS a_rint, LPAD(d, 8, '0') AS a_ld
FROM src_str;
SHOW COLUMNS FROM t_str_pad_col;
DROP TEMPORARY TABLE t_str_pad_col;

DROP TEMPORARY TABLE IF EXISTS t_str_replace_lit;
CREATE TEMPORARY TABLE t_str_replace_lit AS SELECT
  REPLACE('abcabc', 'b', 'xyz') AS a_r1, REPLACE('abcabc', 'b', '') AS a_r2, REPLACE('abc', '', 'x') AS a_r3,
  REPLACE('abc', 'abc', 'x') AS a_r4, REPLACE(NULL, 'a', 'b') AS a_rn1, REPLACE('abc', NULL, 'b') AS a_rn2, REPLACE('abc', 'a', NULL) AS a_rn3,
  REPLACE(12345, 3, 'xx') AS a_ri, REPLACE(1.50, '.', ',') AS a_rd;
SHOW COLUMNS FROM t_str_replace_lit;
DROP TEMPORARY TABLE t_str_replace_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_replace_col;
CREATE TEMPORARY TABLE t_str_replace_col AS SELECT
  REPLACE(s, 'l', 'LL') AS a_r1, REPLACE(s, c, sn) AS a_r2, REPLACE(sn, 'o', 'x') AS a_r3, REPLACE(t, 't', 'T') AS a_rt,
  REPLACE(i, 3, 'xx') AS a_ri, REPLACE(d, '.', ',') AS a_rd, REPLACE('abc', s, c) AS a_rlit, REPLACE(s, 'l', n) AS a_rn
FROM src_str;
SHOW COLUMNS FROM t_str_replace_col;
DROP TEMPORARY TABLE t_str_replace_col;

DROP TEMPORARY TABLE IF EXISTS t_str_hex_lit;
CREATE TEMPORARY TABLE t_str_hex_lit AS SELECT
  HEX('abc') AS a_hs, HEX(255) AS a_hi, HEX(-1) AS a_hneg, HEX(1.5) AS a_hd, HEX(1e3) AS a_hf, HEX(NULL) AS a_hn, HEX('') AS a_he,
  UNHEX('616263') AS a_us, UNHEX(NULL) AS a_un, UNHEX(616263) AS a_ui,
  BIN(10) AS a_b, BIN(-1) AS a_bneg, BIN(NULL) AS a_bn, BIN('10') AS a_bs, BIN(2.5) AS a_bd,
  OCT(10) AS a_o, OCT(-1) AS a_oneg, OCT(NULL) AS a_on, OCT('10') AS a_os;
SHOW COLUMNS FROM t_str_hex_lit;
DROP TEMPORARY TABLE t_str_hex_lit;

DROP TEMPORARY TABLE IF EXISTS t_str_hex_col;
CREATE TEMPORARY TABLE t_str_hex_col AS SELECT
  HEX(s) AS a_hs, HEX(sn) AS a_hsn, HEX(c) AS a_hc, HEX(t) AS a_ht, HEX(i) AS a_hi, HEX(n) AS a_hn, HEX(d) AS a_hd,
  UNHEX(c) AS a_uc, UNHEX(i) AS a_ui,
  BIN(i) AS a_bi, BIN(n) AS a_bn, BIN(d) AS a_bd,
  OCT(i) AS a_oi, OCT(n) AS a_on, OCT(d) AS a_od
FROM src_str;
SHOW COLUMNS FROM t_str_hex_col;
DROP TEMPORARY TABLE t_str_hex_col;

DROP TEMPORARY TABLE IF EXISTS t_str_nested;
CREATE TEMPORARY TABLE t_str_nested AS SELECT
  UPPER(CONCAT(s, c)) AS a_uc, LEFT(CONCAT(s, sn), 4) AS a_lc, LPAD(UPPER(s), 12, c) AS a_lu, LTRIM(CONCAT(' ', s)) AS a_tc,
  SUBSTR(REPEAT(s, 3), 2) AS a_sr, LENGTH(CONCAT(s, sn)) AS a_lenc, CONCAT(HEX(s), BIN(i)) AS a_chb, REVERSE(REPLACE(s, 'l', 'LLL')) AS a_rr
FROM src_str;
SHOW COLUMNS FROM t_str_nested;
DROP TEMPORARY TABLE t_str_nested;

DROP TEMPORARY TABLE src_str;
DROP DATABASE ctas_types_str;
