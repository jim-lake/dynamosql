CREATE DATABASE IF NOT EXISTS ctas_types_ops;
USE ctas_types_ops;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS ops_int;
CREATE TEMPORARY TABLE ops_int AS SELECT 1 + 2 AS a_add, 5 - 7 AS a_sub, 3 * 4 AS a_mul, 7 / 2 AS a_div, 7 % 3 AS a_mod, -5 AS a_neg, +5 AS a_pos, -(3 + 4) AS a_negp, 12345678901 + 1 AS a_big, 2 + 3 * 4 AS a_prec, (2 + 3) * 4 AS a_paren;
SHOW COLUMNS FROM ops_int;
DROP TEMPORARY TABLE ops_int;

DROP TEMPORARY TABLE IF EXISTS ops_dec;
CREATE TEMPORARY TABLE ops_dec AS SELECT 1.5 + 2.25 AS d_add, 1.5 - 2.255 AS d_sub, 1.5 * 2.25 AS d_mul, 1.5 / 2.25 AS d_div, 7.5 % 2 AS d_mod, -1.5 AS d_neg, +1.25 AS d_pos, 1 + 1.5 AS d_ia, 3 * 0.5 AS d_im, 10 / 4.0 AS d_id, -(1.5 + 2) AS d_negp;
SHOW COLUMNS FROM ops_dec;
DROP TEMPORARY TABLE ops_dec;

DROP TEMPORARY TABLE IF EXISTS ops_dbl;
CREATE TEMPORARY TABLE ops_dbl AS SELECT 1e0 + 1 AS f_add, 1.5e0 - 1.5 AS f_sub, 2e0 * 3 AS f_mul, 1e0 / 3 AS f_div, 7e0 % 3 AS f_mod, -1e3 AS f_neg, 1e0 + 1.25 AS f_dec;
SHOW COLUMNS FROM ops_dbl;
DROP TEMPORARY TABLE ops_dbl;

DROP TEMPORARY TABLE IF EXISTS ops_str;
CREATE TEMPORARY TABLE ops_str AS SELECT '1' + 2 AS s_add, '1.5' * 2 AS s_mul, '7' / 2 AS s_div, '7' % 3 AS s_mod, -'5' AS s_neg;
SHOW COLUMNS FROM ops_str;
DROP TEMPORARY TABLE ops_str;

DROP TEMPORARY TABLE IF EXISTS ops_strpos;
CREATE TEMPORARY TABLE ops_strpos AS SELECT +'5' AS sp_lit, +'abcdef' AS sp_lit2;
SHOW COLUMNS FROM ops_strpos;
DROP TEMPORARY TABLE ops_strpos;

DROP TEMPORARY TABLE IF EXISTS ops_null;
CREATE TEMPORARY TABLE ops_null AS SELECT NULL + 1 AS n_add, 1 - NULL AS n_sub, NULL * 1.5 AS n_mul, NULL / 2 AS n_div, 1 % NULL AS n_mod, -NULL AS n_neg, NULL = 1 AS n_eq, NULL <=> NULL AS n_nse, NULL AND 1 AS n_and, NULL OR 1 AS n_or, NOT NULL AS n_not, NULL IS NULL AS n_isn, NULL IN (1, 2) AS n_in, NULL LIKE 'a' AS n_like;
SHOW COLUMNS FROM ops_null;
DROP TEMPORARY TABLE ops_null;

DROP TEMPORARY TABLE IF EXISTS ops_cmp;
CREATE TEMPORARY TABLE ops_cmp AS SELECT 1 > 2 AS c_gt, 1 >= 2 AS c_ge, 1 < 2 AS c_lt, 1 <= 2 AS c_le, 1 <> 2 AS c_ne, 1 != 2 AS c_ne2, 1 <=> 2 AS c_nse, 1 = 2 AS c_eq, 1.5 > 1 AS c_dgt, 'a' < 'b' AS c_slt, 1e0 = 1 AS c_feq, '1' = 1 AS c_mix;
SHOW COLUMNS FROM ops_cmp;
DROP TEMPORARY TABLE ops_cmp;

DROP TEMPORARY TABLE IF EXISTS ops_logic;
CREATE TEMPORARY TABLE ops_logic AS SELECT 1 AND 0 AS l_and, 1 OR 0 AS l_or, 1 XOR 0 AS l_xor, NOT 1 AS l_not, !0 AS l_bang, 1.5 AND '2' AS l_mix, NOT '0' AS l_nots, 0 OR 2.5 AS l_orm;
SHOW COLUMNS FROM ops_logic;
DROP TEMPORARY TABLE ops_logic;

DROP TEMPORARY TABLE IF EXISTS ops_is;
CREATE TEMPORARY TABLE ops_is AS SELECT 1 IS NULL AS i_null, 1 IS NOT NULL AS i_nnull, NULL IS NOT NULL AS i_nnull2, 1 IS TRUE AS i_true, 1 IS NOT TRUE AS i_ntrue, 0 IS FALSE AS i_false, '1' IS NOT FALSE AS i_nfalse;
SHOW COLUMNS FROM ops_is;
DROP TEMPORARY TABLE ops_is;

DROP TEMPORARY TABLE IF EXISTS ops_unknown;
CREATE TEMPORARY TABLE ops_unknown AS SELECT NULL IS UNKNOWN AS u_null, NULL IS NOT UNKNOWN AS u_nnull, 1 IS UNKNOWN AS u_int, 0 IS NOT UNKNOWN AS u_nint, (1 = NULL) IS UNKNOWN AS u_cmp, (1 = 1) IS NOT UNKNOWN AS u_ncmp, (1 > 2) IS UNKNOWN AS u_cmp2, (NULL AND 1) IS UNKNOWN AS u_and, (NULL OR 0) IS NOT UNKNOWN AS u_or, (NOT NULL) IS UNKNOWN AS u_not, 'a' IS UNKNOWN AS u_str, 1.5 IS NOT UNKNOWN AS u_dec;
SHOW COLUMNS FROM ops_unknown;
DROP TEMPORARY TABLE ops_unknown;

DROP TEMPORARY TABLE IF EXISTS ops_in;
CREATE TEMPORARY TABLE ops_in AS SELECT 1 IN (1, 2) AS in_i, 1 NOT IN (1, 2) AS nin_i, 'a' IN ('a', 'b') AS in_s, 'a' NOT IN ('a', 'b') AS nin_s, 1.5 IN (1.5, 2) AS in_d, 1 IN (1, NULL) AS in_n, 'abc' LIKE 'a%' AS lk, 'abc' NOT LIKE 'a%' AS nlk, 1 LIKE 1 AS lk_i;
SHOW COLUMNS FROM ops_in;
DROP TEMPORARY TABLE ops_in;

DROP TEMPORARY TABLE IF EXISTS ops_mod;
CREATE TEMPORARY TABLE ops_mod AS SELECT 7 MOD 3 AS m_int, 7.50 MOD 2.5 AS m_dec, 7e0 MOD 2 AS m_dbl, NULL MOD 2 AS m_null;
SHOW COLUMNS FROM ops_mod;
DROP TEMPORARY TABLE ops_mod;

DROP TEMPORARY TABLE IF EXISTS ops_src;
CREATE TEMPORARY TABLE ops_src (i INT NOT NULL, n INT NULL, bi BIGINT NOT NULL, si SMALLINT NULL, ti TINYINT UNSIGNED NOT NULL, d DECIMAL(10,2) NOT NULL, dn DECIMAL(8,3) NULL, f DOUBLE NOT NULL, fn FLOAT NULL, s VARCHAR(20) NOT NULL, sn VARCHAR(5) NULL, dt DATETIME(3) NOT NULL, j JSON NULL);
INSERT INTO ops_src VALUES (1, 2, 3, 4, 5, 6.25, 7.125, 8.5, 9.5, '12', 'xy', '2024-01-02 03:04:05.678', '{"a": 1, "b": "str", "c": [1, 2]}');

DROP TEMPORARY TABLE IF EXISTS ops_col_int;
CREATE TEMPORARY TABLE ops_col_int AS SELECT i + i AS ci_add, i + n AS ci_addn, i - bi AS ci_sub, i * bi AS ci_mul, i / bi AS ci_div, n / i AS ci_divn, i % n AS ci_mod, -i AS ci_neg, -n AS ci_negn, +n AS ci_posn, -ti AS ci_negu, ti + ti AS ci_addu, ti * si AS ci_mulu, si + si AS ci_adds, -si AS ci_negs, (i + n) * bi AS ci_par FROM ops_src;
SHOW COLUMNS FROM ops_col_int;
DROP TEMPORARY TABLE ops_col_int;

DROP TEMPORARY TABLE IF EXISTS ops_col_mod;
CREATE TEMPORARY TABLE ops_col_mod AS SELECT bi MOD ti AS cm_int, d MOD dn AS cm_dec, i MOD n AS cm_null FROM ops_src;
SHOW COLUMNS FROM ops_col_mod;
DROP TEMPORARY TABLE ops_col_mod;

DROP TEMPORARY TABLE IF EXISTS ops_col_dec;
CREATE TEMPORARY TABLE ops_col_dec AS SELECT d + d AS cd_add, d + dn AS cd_addn, d - dn AS cd_sub, d * d AS cd_mul, d * dn AS cd_muln, d / dn AS cd_div, d / i AS cd_divi, i / d AS cd_idiv, d % dn AS cd_mod, -d AS cd_neg, -dn AS cd_negn, d + i AS cd_addi, d * n AS cd_muli, d + 1 AS cd_add1, d * 1.5 AS cd_mul1 FROM ops_src;
SHOW COLUMNS FROM ops_col_dec;
DROP TEMPORARY TABLE ops_col_dec;

DROP TEMPORARY TABLE IF EXISTS ops_col_dbl;
CREATE TEMPORARY TABLE ops_col_dbl AS SELECT f + f AS cf_add, f + i AS cf_addi, f * d AS cf_mul, f / i AS cf_div, f % i AS cf_mod, -f AS cf_neg, fn + 1 AS cf_fn, fn * fn AS cf_fnfn, -fn AS cf_negfn, fn + d AS cf_fnd FROM ops_src;
SHOW COLUMNS FROM ops_col_dbl;
DROP TEMPORARY TABLE ops_col_dbl;

DROP TEMPORARY TABLE IF EXISTS ops_col_str;
CREATE TEMPORARY TABLE ops_col_str AS SELECT s + 1 AS cs_add, sn + 1 AS cs_addn, s * s AS cs_mul, s / 2 AS cs_div, s % 2 AS cs_mod, -s AS cs_neg, dt + 1 AS cs_dt, -dt AS cs_negdt FROM ops_src;
SHOW COLUMNS FROM ops_col_str;
DROP TEMPORARY TABLE ops_col_str;

DROP TEMPORARY TABLE IF EXISTS ops_col_strpos;
CREATE TEMPORARY TABLE ops_col_strpos AS SELECT +s AS csp_s, +sn AS csp_sn FROM ops_src;
SHOW COLUMNS FROM ops_col_strpos;
DROP TEMPORARY TABLE ops_col_strpos;

DROP TEMPORARY TABLE IF EXISTS ops_col_cmp;
CREATE TEMPORARY TABLE ops_col_cmp AS SELECT i > n AS cc_gt, i = n AS cc_eq, n <=> i AS cc_nse, n <=> n AS cc_nse2, s < sn AS cc_slt, dt >= '2024-01-01' AS cc_dt, d <> dn AS cc_ne, f <= fn AS cc_fle, n != 1 AS cc_ne2, i = i AS cc_eqi FROM ops_src;
SHOW COLUMNS FROM ops_col_cmp;
DROP TEMPORARY TABLE ops_col_cmp;

DROP TEMPORARY TABLE IF EXISTS ops_col_logic;
CREATE TEMPORARY TABLE ops_col_logic AS SELECT i AND i AS cl_and, i AND n AS cl_andn, i OR n AS cl_or, n OR n AS cl_orn, i XOR n AS cl_xor, i XOR i AS cl_xori, NOT i AS cl_not, NOT n AS cl_notn, !sn AS cl_bang, s AND d AS cl_mix FROM ops_src;
SHOW COLUMNS FROM ops_col_logic;
DROP TEMPORARY TABLE ops_col_logic;

DROP TEMPORARY TABLE IF EXISTS ops_col_is;
CREATE TEMPORARY TABLE ops_col_is AS SELECT n IS NULL AS ci_null, n IS NOT NULL AS ci_nnull, i IS NULL AS ci_inull, n IS TRUE AS ci_true, n IS NOT FALSE AS ci_nfalse, n IN (1, 2) AS ci_in, i IN (1, 2) AS ci_in2, i IN (1, n) AS ci_in3, n NOT IN (1, 2) AS ci_nin, s IN ('abc', sn) AS ci_in4, s LIKE 'a%' AS ci_like, sn LIKE 'a%' AS ci_likenn, s NOT LIKE sn AS ci_nlike, i LIKE '1' AS ci_likei FROM ops_src;
SHOW COLUMNS FROM ops_col_is;
DROP TEMPORARY TABLE ops_col_is;

DROP TEMPORARY TABLE IF EXISTS ops_col_unknown;
CREATE TEMPORARY TABLE ops_col_unknown AS SELECT n IS UNKNOWN AS cu_n, n IS NOT UNKNOWN AS cu_nn, i IS UNKNOWN AS cu_i, i IS NOT UNKNOWN AS cu_ni, (i > n) IS UNKNOWN AS cu_cmp, (n = n) IS NOT UNKNOWN AS cu_ncmp, (n AND i) IS UNKNOWN AS cu_and, (i OR n) IS NOT UNKNOWN AS cu_or, (NOT n) IS UNKNOWN AS cu_not FROM ops_src;
SHOW COLUMNS FROM ops_col_unknown;
DROP TEMPORARY TABLE ops_col_unknown;

DROP TEMPORARY TABLE IF EXISTS ops_json;
CREATE TEMPORARY TABLE ops_json AS SELECT j -> '$.a' AS j_arrow, (j ->> '$.b') COLLATE utf8mb4_0900_bin AS j_arrow2, (j ->> '$.a') COLLATE utf8mb4_0900_bin AS j_arrow2n, j -> '$.c[0]' AS j_arrow3, 1 MEMBER OF (j -> '$.c') AS j_mem, 'x' MEMBER OF ('["x", "y"]') AS j_mem2, i MEMBER OF (j -> '$.c') AS j_mem3, n MEMBER OF ('[1, 2]') AS j_mem4 FROM ops_src;
SHOW COLUMNS FROM ops_json;
DROP TEMPORARY TABLE ops_json;

DROP TEMPORARY TABLE ops_src;
DROP DATABASE ctas_types_ops;
