CREATE DATABASE IF NOT EXISTS ctas_types_binary;
USE ctas_types_binary;

DROP TEMPORARY TABLE IF EXISTS src_bin;
CREATE TEMPORARY TABLE src_bin (v5 VARCHAR(5), v100 VARCHAR(100), b5 VARBINARY(5), b100 VARBINARY(100), tx TEXT, bl BLOB, lt LONGTEXT, i INT, tm TIME(2), s VARCHAR(20), b VARBINARY(16));
INSERT INTO src_bin VALUES ('a', 'b', X'01', X'02', 't', X'03', 'l', 1, '01:00:00', 'hello', X'0102');

DROP TEMPORARY TABLE IF EXISTS t_bin_random;
CREATE TEMPORARY TABLE t_bin_random AS SELECT RANDOM_BYTES(4) AS a_rb;
SHOW COLUMNS FROM t_bin_random;
DROP TEMPORARY TABLE t_bin_random;

DROP TEMPORARY TABLE IF EXISTS t_bin_uncompress;
CREATE TEMPORARY TABLE t_bin_uncompress AS SELECT UNCOMPRESS(COMPRESS('abc')) AS a_unc;
SHOW COLUMNS FROM t_bin_uncompress;
DROP TEMPORARY TABLE t_bin_uncompress;

DROP TEMPORARY TABLE IF EXISTS t_bin_aes;
CREATE TEMPORARY TABLE t_bin_aes AS SELECT
  AES_ENCRYPT(v5, 'key') AS a_enc, AES_DECRYPT(b5, 'key') AS a_dec_b5,
  AES_DECRYPT(v5, 'key') AS a_dec_v5, AES_DECRYPT(tx, 'key') AS a_dec_tx,
  AES_DECRYPT(bl, 'key') AS a_dec_bl, AES_DECRYPT(lt, 'key') AS a_dec_lt,
  AES_DECRYPT(NULL, 'key') AS a_dec_null
FROM src_bin;
SHOW COLUMNS FROM t_bin_aes;
DROP TEMPORARY TABLE t_bin_aes;

DROP TEMPORARY TABLE IF EXISTS t_bin_from_b64;
CREATE TEMPORARY TABLE t_bin_from_b64 AS SELECT
  FROM_BASE64('aGVsbG8=') AS a_lit, FROM_BASE64(NULL) AS a_null,
  FROM_BASE64(v5) AS a_v5, FROM_BASE64(v100) AS a_v100,
  FROM_BASE64(b5) AS a_b5, FROM_BASE64(tx) AS a_tx,
  FROM_BASE64(bl) AS a_bl, FROM_BASE64(lt) AS a_lt
FROM src_bin;
SHOW COLUMNS FROM t_bin_from_b64;
DROP TEMPORARY TABLE t_bin_from_b64;

DROP TEMPORARY TABLE IF EXISTS t_bin_coalesce_text;
CREATE TEMPORARY TABLE t_bin_coalesce_text AS SELECT
  COALESCE(tx, 'x') AS a_co, IFNULL(tx, lt) AS a_ifn,
  IF(i = 1, tx, lt) AS a_if, COALESCE(lt, tx) AS a_co_lt
FROM src_bin;
SHOW COLUMNS FROM t_bin_coalesce_text;
DROP TEMPORARY TABLE t_bin_coalesce_text;

DROP TEMPORARY TABLE IF EXISTS t_bin_time_format;
CREATE TEMPORARY TABLE t_bin_time_format AS SELECT
  TIME_FORMAT(tm, '%H') AS a_h, TIME_FORMAT(tm, '%H:%i') AS a_hi,
  TIME_FORMAT(tm, '%r') AS a_r, TIME_FORMAT(tm, '%T.%f') AS a_tf,
  TIME_FORMAT('01:00:00', '%H%k%h%I%l%i%s%S%f%p%r%T%%x') AS a_long,
  TIME_FORMAT(NULL, '%H') AS a_null,
  TIME_FORMAT(tm, s) AS a_fmt20, TIME_FORMAT(tm, v5) AS a_fmt5,
  TIME_FORMAT(tm, v100) AS a_fmt100
FROM src_bin;
SHOW COLUMNS FROM t_bin_time_format;
DROP TEMPORARY TABLE t_bin_time_format;

DROP TEMPORARY TABLE IF EXISTS s4;
CREATE TEMPORARY TABLE s4 (bl BLOB, mb MEDIUMBLOB, vb VARBINARY(4), vb9 VARBINARY(9), v5 VARCHAR(5), c3 CHAR(3), i INT, bc BINARY(3), tx TEXT);
INSERT INTO s4 VALUES (X'01', X'02', X'03', X'04', 'a', 'b', 1, X'05', 't');

DROP TEMPORARY TABLE IF EXISTS t_bin_merge_varbinary;
CREATE TEMPORARY TABLE t_bin_merge_varbinary AS SELECT
  COALESCE(vb, vb9) AS a_vb_vb9, COALESCE(vb, v5) AS a_vb_v5,
  COALESCE(v5, vb) AS a_v5_vb, COALESCE(vb, c3) AS a_vb_c3,
  COALESCE(bc, c3) AS a_bc_c3, COALESCE(bc, vb) AS a_bc_vb,
  COALESCE(bc, bc) AS a_bc_bc, COALESCE(vb, i) AS a_vb_i,
  IF(1, vb, v5) AS a_if, CASE WHEN 1 THEN vb ELSE v5 END AS a_case
FROM s4;
SHOW COLUMNS FROM t_bin_merge_varbinary;
DROP TEMPORARY TABLE t_bin_merge_varbinary;

DROP TEMPORARY TABLE IF EXISTS t_bin_merge_literal;
CREATE TEMPORARY TABLE t_bin_merge_literal AS SELECT
  COALESCE(vb, X'00') AS a_vb_lit, COALESCE(bl, X'00') AS a_bl_lit
FROM s4;
SHOW COLUMNS FROM t_bin_merge_literal;
DROP TEMPORARY TABLE t_bin_merge_literal;

DROP TEMPORARY TABLE IF EXISTS t_bin_merge_blob;
CREATE TEMPORARY TABLE t_bin_merge_blob AS SELECT
  COALESCE(bl, vb) AS a_bl_vb, COALESCE(bl, mb) AS a_bl_mb,
  COALESCE(bl, v5) AS a_bl_v5, COALESCE(bl, tx) AS a_bl_tx
FROM s4;
SHOW COLUMNS FROM t_bin_merge_blob;
DROP TEMPORARY TABLE t_bin_merge_blob;

SELECT COALESCE(bl, X'00') AS e, COALESCE(vb, X'00') AS g, IFNULL(vb, X'0000') AS h FROM s4;

DROP TEMPORARY TABLE IF EXISTS t_bin_aes_int;
CREATE TEMPORARY TABLE t_bin_aes_int AS SELECT
  AES_DECRYPT(i, 'k') AS a_dec_i, AES_DECRYPT(1.5, 'k') AS a_dec_dec,
  AES_DECRYPT(NOW(), 'k') AS a_dec_now, AES_DECRYPT(c3, 'k') AS a_dec_c3,
  AES_DECRYPT(bc, 'k') AS a_dec_bc,
  AES_ENCRYPT(i, 'k') AS a_enc_i, AES_ENCRYPT(1.5, 'k') AS a_enc_dec,
  AES_ENCRYPT(NOW(), 'k') AS a_enc_now
FROM s4;
SHOW COLUMNS FROM t_bin_aes_int;
DROP TEMPORARY TABLE t_bin_aes_int;

DROP TEMPORARY TABLE s4;

DROP TEMPORARY TABLE src_bin;
