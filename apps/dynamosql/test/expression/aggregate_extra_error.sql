-- Grouped aggregate error cases
CREATE DATABASE IF NOT EXISTS fn_agg_extra_err;
CREATE TEMPORARY TABLE fn_agg_extra_err.t (id INT PRIMARY KEY, k VARCHAR(10), v INT);
INSERT INTO fn_agg_extra_err.t (id, k, v) VALUES (1, 'a', 1), (2, NULL, 2);

-- NULL key in JSON_OBJECTAGG
SELECT JSON_OBJECTAGG(k, v) AS jo_null_key FROM fn_agg_extra_err.t;
