-- Grouped aggregates: stats, bitwise, JSON, GROUP_CONCAT
CREATE DATABASE IF NOT EXISTS fn_agg_extra;
CREATE TEMPORARY TABLE fn_agg_extra.t (id INT PRIMARY KEY, grp INT, n INT, d DECIMAL(10,2), f DOUBLE, s VARCHAR(20), dt DATE);
INSERT INTO fn_agg_extra.t (id, grp, n, d, f, s, dt) VALUES (1, 1, 2, 1.50, 2.5, 'a', '2024-01-01'), (2, 1, 4, 2.25, 3.5, 'b', '2024-02-01'), (3, 2, 4, 4.00, 4.5, 'a', '2024-03-01'), (4, 2, NULL, NULL, NULL, NULL, NULL);

-- Stats on INT, DECIMAL, DOUBLE with NULL rows skipped
SELECT STD(n) AS std_n, STDDEV(n) AS stddev_n, STDDEV_POP(n) AS stddev_pop_n, STDDEV_SAMP(n) AS stddev_samp_n FROM fn_agg_extra.t;
SELECT VARIANCE(n) AS variance_n, VAR_POP(n) AS var_pop_n, VAR_SAMP(n) AS var_samp_n FROM fn_agg_extra.t;
SELECT VAR_SAMP(d) AS var_samp_d, STDDEV_POP(f) AS stddev_pop_f FROM fn_agg_extra.t;
SELECT grp, VAR_POP(n) AS var_pop_n, VAR_SAMP(n) AS var_samp_n FROM fn_agg_extra.t GROUP BY grp ORDER BY grp;
SELECT STDDEV_SAMP(n) AS one_row FROM fn_agg_extra.t WHERE id = 1;
SELECT STDDEV_POP(n) AS one_row_pop FROM fn_agg_extra.t WHERE id = 1;
SELECT STD(n) AS empty_std FROM fn_agg_extra.t WHERE id = 99;
SELECT VAR_SAMP(SLEEP(0) + n) AS async_var FROM fn_agg_extra.t;

-- Bitwise aggregates on INT, DECIMAL, DOUBLE, and string input
SELECT BIT_AND(n) AS bit_and_n, BIT_OR(n) AS bit_or_n, BIT_XOR(n) AS bit_xor_n FROM fn_agg_extra.t;
SELECT BIT_OR(d) AS bit_or_d, BIT_AND(f) AS bit_and_f, BIT_XOR(s) AS bit_xor_s FROM fn_agg_extra.t;
SELECT grp, BIT_OR(n) AS bit_or_n FROM fn_agg_extra.t GROUP BY grp ORDER BY grp;
SELECT BIT_AND(n) AS bit_and_empty FROM fn_agg_extra.t WHERE id = 99;
SELECT BIT_OR(n) AS bit_or_empty FROM fn_agg_extra.t WHERE id = 99;
SELECT BIT_XOR(n) AS bit_xor_empty FROM fn_agg_extra.t WHERE id = 99;
SELECT BIT_AND(-1) AS bit_and_neg, BIT_OR(-2) AS bit_or_neg FROM fn_agg_extra.t WHERE id = 1;

-- JSON aggregates
SELECT JSON_ARRAYAGG(s) AS ja_s FROM fn_agg_extra.t;
SELECT grp, JSON_ARRAYAGG(n) AS ja_n FROM fn_agg_extra.t GROUP BY grp ORDER BY grp;
SELECT JSON_ARRAYAGG(n) AS ja_empty FROM fn_agg_extra.t WHERE id = 99;
SELECT JSON_OBJECTAGG(s, n) AS jo_s FROM fn_agg_extra.t WHERE id < 3;
SELECT grp, JSON_OBJECTAGG(s, d) AS jo_grp FROM fn_agg_extra.t WHERE s IS NOT NULL GROUP BY grp ORDER BY grp;
SELECT JSON_OBJECTAGG(s, n) AS jo_empty FROM fn_agg_extra.t WHERE id = 99;

-- GROUP_CONCAT with separators, DISTINCT, and ORDER BY
SELECT GROUP_CONCAT(s ORDER BY id SEPARATOR '-') AS g_sep FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(s) AS g_default FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(DISTINCT s ORDER BY s DESC) AS g_distinct FROM fn_agg_extra.t;
SELECT grp, GROUP_CONCAT(n ORDER BY n DESC) AS g_grp FROM fn_agg_extra.t GROUP BY grp ORDER BY grp;
SELECT GROUP_CONCAT(dt ORDER BY dt) AS g_dates FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(d ORDER BY id SEPARATOR ' | ') AS g_dec FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(f ORDER BY id) AS g_dbl FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(s ORDER BY id) AS g_null_skip FROM fn_agg_extra.t WHERE id = 4;
SELECT GROUP_CONCAT(s) AS g_empty FROM fn_agg_extra.t WHERE id = 99;
SELECT GROUP_CONCAT(IF(id > 2, s, NULL) ORDER BY id) AS g_if FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(SLEEP(0) + n ORDER BY id) AS g_async FROM fn_agg_extra.t WHERE id < 3;

-- GROUP_CONCAT truncation at group_concat_max_len
SET SESSION group_concat_max_len = 10;
SELECT GROUP_CONCAT(s ORDER BY id SEPARATOR ',') AS g_trunc FROM fn_agg_extra.t;
SET SESSION group_concat_max_len = 1024;
SELECT GROUP_CONCAT(s ORDER BY id SEPARATOR ',') AS g_restored FROM fn_agg_extra.t;
SELECT SUM(f) AS sum_f, AVG(f) AS avg_f, SUM(s) AS sum_s, AVG(s) AS avg_s FROM fn_agg_extra.t;
SELECT GROUP_CONCAT(s) AS gc_s, GROUP_CONCAT(n) AS gc_n, GROUP_CONCAT(DISTINCT s) AS gc_distinct, GROUP_CONCAT(s ORDER BY n, id SEPARATOR '') AS gc_ordered FROM fn_agg_extra.t;
