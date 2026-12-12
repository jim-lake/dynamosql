CREATE DATABASE IF NOT EXISTS ctas_types_join_null;
USE ctas_types_join_null;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS ta;
DROP TEMPORARY TABLE IF EXISTS tb;
DROP TEMPORARY TABLE IF EXISTS tc;
DROP TEMPORARY TABLE IF EXISTS td;
CREATE TEMPORARY TABLE ta (id INT NOT NULL, x VARCHAR(8) NOT NULL, xn INT NULL);
CREATE TEMPORARY TABLE tb (id INT NOT NULL, y INT NOT NULL, yn INT NULL);
CREATE TEMPORARY TABLE tc (id INT NOT NULL, z INT NOT NULL);
CREATE TEMPORARY TABLE td (id INT NOT NULL, w INT NOT NULL);
INSERT INTO ta VALUES (1, 'a', 10), (2, 'b', NULL), (3, 'c', 30);
INSERT INTO tb VALUES (1, 5, NULL), (2, 6, 7), (4, 8, 9);
INSERT INTO tc VALUES (1, 100), (2, 200), (2, 201);
INSERT INTO td VALUES (2, 50), (5, 60);

DROP TEMPORARY TABLE IF EXISTS t_jn_left;
CREATE TEMPORARY TABLE t_jn_left AS SELECT ta.id AS a_id, ta.x AS a_x, ta.xn AS a_xn, tb.id AS b_id, tb.y AS b_y, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, IFNULL(tb.yn, 0) AS b_yn_ifnull, COALESCE(tb.yn, 0) AS b_yn_coal, tb.yn IS NULL AS b_yn_isnull, CASE WHEN tb.yn IS NULL THEN 1 ELSE 0 END AS b_yn_case, tb.yn = 1 AS b_yn_eq, ABS(tb.yn) AS b_yn_abs FROM ta LEFT JOIN tb ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_left;
DROP TEMPORARY TABLE t_jn_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_right;
CREATE TEMPORARY TABLE t_jn_right AS SELECT ta.id AS a_id, ta.x AS a_x, ta.xn AS a_xn, tb.id AS b_id, tb.y AS b_y, tb.yn AS b_yn, CONCAT(ta.x, 'a') AS a_x_cat, ta.xn + 1 AS a_xn_plus, IFNULL(ta.xn, 0) AS a_xn_ifnull, COALESCE(ta.xn, 0) AS a_xn_coal, ta.xn IS NULL AS a_xn_isnull, CASE WHEN ta.xn IS NULL THEN 1 ELSE 0 END AS a_xn_case, ta.xn = 1 AS a_xn_eq, ABS(ta.xn) AS a_xn_abs FROM ta RIGHT JOIN tb ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_right;
DROP TEMPORARY TABLE t_jn_right;

DROP TEMPORARY TABLE IF EXISTS t_jn_inner;
CREATE TEMPORARY TABLE t_jn_inner AS SELECT ta.id AS a_id, ta.x AS a_x, ta.xn AS a_xn, tb.id AS b_id, tb.y AS b_y, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, IFNULL(tb.yn, 0) AS b_yn_ifnull, COALESCE(tb.yn, 0) AS b_yn_coal, tb.yn IS NULL AS b_yn_isnull, CASE WHEN tb.yn IS NULL THEN 1 ELSE 0 END AS b_yn_case, tb.yn = 1 AS b_yn_eq, ABS(tb.yn) AS b_yn_abs FROM ta INNER JOIN tb ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_inner;
DROP TEMPORARY TABLE t_jn_inner;

DROP TEMPORARY TABLE IF EXISTS t_jn_nat_left;
CREATE TEMPORARY TABLE t_jn_nat_left AS SELECT ta.id AS a_id, ta.x AS a_x, tb.y AS b_y, tb.yn AS b_yn, tb.y + 1 AS b_y_plus, COALESCE(tb.yn, 0) AS b_yn_coal FROM ta NATURAL LEFT JOIN tb;
SHOW COLUMNS FROM t_jn_nat_left;
DROP TEMPORARY TABLE t_jn_nat_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_nat_right;
CREATE TEMPORARY TABLE t_jn_nat_right AS SELECT ta.id AS a_id, ta.x AS a_x, CONCAT(ta.x, 'a') AS a_x_cat, ta.xn AS a_xn, tb.y AS b_y, tb.yn AS b_yn FROM ta NATURAL RIGHT JOIN tb;
SHOW COLUMNS FROM t_jn_nat_right;
DROP TEMPORARY TABLE t_jn_nat_right;

DROP TEMPORARY TABLE IF EXISTS t_jn_using_left;
CREATE TEMPORARY TABLE t_jn_using_left AS SELECT id AS u_id, ta.x AS a_x, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, IFNULL(tb.y, 0) AS b_y_ifnull FROM ta LEFT JOIN tb USING (id);
SHOW COLUMNS FROM t_jn_using_left;
DROP TEMPORARY TABLE t_jn_using_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_using_right;
CREATE TEMPORARY TABLE t_jn_using_right AS SELECT id AS u_id, CONCAT(ta.x, 'a') AS a_x_cat, ta.xn AS a_xn, ta.xn + 1 AS a_xn_plus, tb.y AS b_y FROM ta RIGHT JOIN tb USING (id);
SHOW COLUMNS FROM t_jn_using_right;
DROP TEMPORARY TABLE t_jn_using_right;

DROP TEMPORARY TABLE IF EXISTS t_jn_chain_lr;
CREATE TEMPORARY TABLE t_jn_chain_lr AS SELECT ta.x AS a_x, ta.xn AS a_xn, tb.y AS b_y, tb.yn AS b_yn, tc.z AS c_z, CONCAT(ta.x, 'a') AS a_x_cat, ta.xn + 1 AS a_xn_plus, tb.yn IS NULL AS b_yn_isnull FROM ta LEFT JOIN tb ON ta.id = tb.id RIGHT JOIN tc ON tc.id = tb.id;
SHOW COLUMNS FROM t_jn_chain_lr;
DROP TEMPORARY TABLE t_jn_chain_lr;

DROP TEMPORARY TABLE IF EXISTS t_jn_chain_rl;
CREATE TEMPORARY TABLE t_jn_chain_rl AS SELECT ta.x AS a_x, ta.xn AS a_xn, tb.y AS b_y, tb.yn AS b_yn, tc.z AS c_z, tc.z + 1 AS c_z_plus, COALESCE(tc.z, 0) AS c_z_coal, CONCAT(ta.x, 'a') AS a_x_cat FROM ta RIGHT JOIN tb ON ta.id = tb.id LEFT JOIN tc ON tc.id = tb.id;
SHOW COLUMNS FROM t_jn_chain_rl;
DROP TEMPORARY TABLE t_jn_chain_rl;

DROP TEMPORARY TABLE IF EXISTS t_jn_cross;
CREATE TEMPORARY TABLE t_jn_cross AS SELECT ta.x AS a_x, ta.xn AS a_xn, tc.z AS c_z, tc.z + 1 AS c_z_plus FROM ta CROSS JOIN tc;
SHOW COLUMNS FROM t_jn_cross;
DROP TEMPORARY TABLE t_jn_cross;

DROP TEMPORARY TABLE IF EXISTS t_jn_comma_left;
CREATE TEMPORARY TABLE t_jn_comma_left AS SELECT ta.x AS a_x, tb.y AS b_y, tc.z AS c_z, tc.z + 1 AS c_z_plus, IFNULL(tc.z, 0) AS c_z_ifnull, tc.z IS NULL AS c_z_isnull FROM ta, tb LEFT JOIN tc ON tb.id = tc.id WHERE ta.id = tb.id;
SHOW COLUMNS FROM t_jn_comma_left;
DROP TEMPORARY TABLE t_jn_comma_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_deriv_nullable;
CREATE TEMPORARY TABLE t_jn_deriv_nullable AS SELECT ta.x AS a_x, d.k AS d_k, d.dy AS d_dy, d.dyn AS d_dyn, d.dy + 1 AS d_dy_plus, COALESCE(d.dyn, 0) AS d_dyn_coal, d.dyn IS NULL AS d_dyn_isnull FROM ta LEFT JOIN (SELECT id AS k, y AS dy, yn AS dyn FROM tb) AS d ON ta.id = d.k;
SHOW COLUMNS FROM t_jn_deriv_nullable;
DROP TEMPORARY TABLE t_jn_deriv_nullable;

DROP TEMPORARY TABLE IF EXISTS t_jn_deriv_preserved;
CREATE TEMPORARY TABLE t_jn_deriv_preserved AS SELECT d.dx AS d_x, d.dxn AS d_xn, d.dxn + 1 AS d_xn_plus, CONCAT(d.dx, 'a') AS d_x_cat, tb.y AS b_y, tb.yn AS b_yn FROM (SELECT id AS k, x AS dx, xn AS dxn FROM ta) AS d LEFT JOIN tb ON d.k = tb.id;
SHOW COLUMNS FROM t_jn_deriv_preserved;
DROP TEMPORARY TABLE t_jn_deriv_preserved;

DROP TEMPORARY TABLE IF EXISTS t_jn_deriv_inner_left;
CREATE TEMPORARY TABLE t_jn_deriv_inner_left AS SELECT d.k AS d_k, d.dx AS d_x, d.dyn AS d_dyn, d.dyn + 1 AS d_dyn_plus, tc.z AS c_z, IFNULL(d.dyn, 0) AS d_dyn_ifnull FROM (SELECT ta.id AS k, ta.x AS dx, tb.yn AS dyn FROM ta LEFT JOIN tb ON ta.id = tb.id) AS d RIGHT JOIN tc ON d.k = tc.id;
SHOW COLUMNS FROM t_jn_deriv_inner_left;
DROP TEMPORARY TABLE t_jn_deriv_inner_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_deriv_computed;
CREATE TEMPORARY TABLE t_jn_deriv_computed AS SELECT ta.x AS a_x, d.k AS d_k, d.y1 AS d_y1, d.one AS d_one, d.nn AS d_nn, IFNULL(d.nn, 0) AS d_nn_ifnull, d.y1 + 1 AS d_y1_plus, d.yc AS d_yc FROM ta LEFT JOIN (SELECT id AS k, y + 1 AS y1, 1 AS one, NULL AS nn, COALESCE(y, 0) AS yc FROM tb) AS d ON ta.id = d.k;
SHOW COLUMNS FROM t_jn_deriv_computed;
DROP TEMPORARY TABLE t_jn_deriv_computed;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_left;
CREATE TEMPORARY TABLE t_jn_group_left AS SELECT ta.x AS a_x, tb.y AS b_y, tb.yn AS b_yn, tc.z AS c_z, tc.z + 1 AS c_z_plus, ABS(tc.z) AS c_z_abs, tc.z = 1 AS c_z_eq, tc.z IS NULL AS c_z_isnull FROM ta LEFT JOIN (tb JOIN tc ON tb.id = tc.id) ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_group_left;
DROP TEMPORARY TABLE t_jn_group_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_right;
CREATE TEMPORARY TABLE t_jn_group_right AS SELECT ta.x AS a_x, ta.xn AS a_xn, CONCAT(ta.x, 'a') AS a_x_cat, ta.xn + 1 AS a_xn_plus, tb.y AS b_y, tc.z AS c_z FROM ta RIGHT JOIN (tb JOIN tc ON tb.id = tc.id) ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_group_right;
DROP TEMPORARY TABLE t_jn_group_right;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_nested;
CREATE TEMPORARY TABLE t_jn_group_nested AS SELECT ta.x AS a_x, tb.yn AS b_yn, tc.z AS c_z, td.w AS d_w, td.w + 1 AS d_w_plus, COALESCE(td.w, 0) AS d_w_coal, td.w IS NULL AS d_w_isnull FROM ta LEFT JOIN (tb LEFT JOIN (tc JOIN td ON tc.id = td.id) ON tb.id = tc.id) ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_group_nested;
DROP TEMPORARY TABLE t_jn_group_nested;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_comma;
CREATE TEMPORARY TABLE t_jn_group_comma AS SELECT ta.x AS a_x, tb.y AS b_y, tb.yn AS b_yn, tc.z AS c_z, tc.z + 1 AS c_z_plus, IFNULL(tc.z, 0) AS c_z_ifnull FROM ta LEFT JOIN (tb, tc) ON ta.id = tb.id AND tb.id = tc.id;
SHOW COLUMNS FROM t_jn_group_comma;
DROP TEMPORARY TABLE t_jn_group_comma;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_inner_left;
CREATE TEMPORARY TABLE t_jn_group_inner_left AS SELECT ta.x AS a_x, ta.xn AS a_xn, tb.y AS b_y, tc.z AS c_z, tc.z + 1 AS c_z_plus, CONCAT(ta.x, 'a') AS a_x_cat FROM ta RIGHT JOIN (tb LEFT JOIN tc ON tb.id = tc.id) ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_group_inner_left;
DROP TEMPORARY TABLE t_jn_group_inner_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_then_join;
CREATE TEMPORARY TABLE t_jn_group_then_join AS SELECT ta.x AS a_x, tb.yn AS b_yn, tc.z AS c_z, td.w AS d_w, td.w + 1 AS d_w_plus, COALESCE(tc.z, 0) AS c_z_coal FROM ta LEFT JOIN (tb JOIN tc ON tb.id = tc.id) ON ta.id = tb.id JOIN td ON td.id = tc.id;
SHOW COLUMNS FROM t_jn_group_then_join;
DROP TEMPORARY TABLE t_jn_group_then_join;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_derived;
CREATE TEMPORARY TABLE t_jn_group_derived AS SELECT ta.x AS a_x, d.k AS d_k, d.dy AS d_dy, d.dy + 1 AS d_dy_plus, tc.z AS c_z, tc.z + 1 AS c_z_plus FROM ta LEFT JOIN ((SELECT id AS k, y AS dy FROM tb) AS d JOIN tc ON d.k = tc.id) ON ta.id = d.k;
SHOW COLUMNS FROM t_jn_group_derived;
DROP TEMPORARY TABLE t_jn_group_derived;

DROP TEMPORARY TABLE IF EXISTS t_jn_odbc_left;
CREATE TEMPORARY TABLE t_jn_odbc_left AS SELECT ta.x AS a_x, ta.xn AS a_xn, tb.y AS b_y, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, IFNULL(tb.yn, 0) AS b_yn_ifnull FROM { OJ ta LEFT JOIN tb ON ta.id = tb.id };
SHOW COLUMNS FROM t_jn_odbc_left;
DROP TEMPORARY TABLE t_jn_odbc_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_odbc_right;
CREATE TEMPORARY TABLE t_jn_odbc_right AS SELECT ta.x AS a_x, ta.xn AS a_xn, CONCAT(ta.x, 'a') AS a_x_cat, ta.xn + 1 AS a_xn_plus, tb.y AS b_y FROM { OJ ta RIGHT JOIN tb ON ta.id = tb.id };
SHOW COLUMNS FROM t_jn_odbc_right;
DROP TEMPORARY TABLE t_jn_odbc_right;

DROP TABLE IF EXISTS jn_mem;
CREATE TABLE jn_mem (id INT NOT NULL, x VARCHAR(8) NOT NULL, xn INT NULL) ENGINE=MEMORY;
INSERT INTO jn_mem VALUES (1, 'a', 10), (2, 'b', NULL);
DROP TEMPORARY TABLE IF EXISTS t_jn_self_mem;
CREATE TEMPORARY TABLE t_jn_self_mem AS SELECT a1.id AS a1_id, a1.x AS a1_x, a2.xn AS a2_xn, a2.xn + 1 AS a2_xn_plus, IFNULL(a2.xn, 0) AS a2_xn_ifnull, a2.xn IS NULL AS a2_xn_isnull FROM jn_mem AS a1 LEFT JOIN jn_mem AS a2 ON a1.id = a2.id;
SHOW COLUMNS FROM t_jn_self_mem;
DROP TEMPORARY TABLE t_jn_self_mem;
DROP TABLE jn_mem;

DROP TEMPORARY TABLE IF EXISTS t_jn_on_subquery;
CREATE TEMPORARY TABLE t_jn_on_subquery AS SELECT ta.x AS a_x, tb.y AS b_y, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, COALESCE(tb.yn, 0) AS b_yn_coal, tb.yn IS NULL AS b_yn_isnull FROM ta LEFT JOIN tb ON ta.id = tb.id AND tb.y IN (SELECT w FROM td);
SHOW COLUMNS FROM t_jn_on_subquery;
DROP TEMPORARY TABLE t_jn_on_subquery;

DROP TEMPORARY TABLE IF EXISTS t_jn_agg_left;
CREATE TEMPORARY TABLE t_jn_agg_left AS SELECT ta.id AS a_id, COUNT(tb.yn) AS cnt_yn, MAX(tb.yn) AS max_yn, SUM(tb.y) AS sum_y, SUM(tb.yn) AS sum_yn FROM ta LEFT JOIN tb ON ta.id = tb.id GROUP BY ta.id;
SHOW COLUMNS FROM t_jn_agg_left;
DROP TEMPORARY TABLE t_jn_agg_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_agg_right;
CREATE TEMPORARY TABLE t_jn_agg_right AS SELECT tb.id AS b_id, COUNT(ta.xn) AS cnt_xn, MAX(ta.xn) AS max_xn, MAX(CONCAT(ta.x, 'a')) AS max_x_cat, SUM(ta.xn) AS sum_xn FROM ta RIGHT JOIN tb ON ta.id = tb.id GROUP BY tb.id;
SHOW COLUMNS FROM t_jn_agg_right;
DROP TEMPORARY TABLE t_jn_agg_right;

DROP TEMPORARY TABLE IF EXISTS t_jn_agg_group;
CREATE TEMPORARY TABLE t_jn_agg_group AS SELECT ta.id AS a_id, MAX(tc.z) AS max_z, SUM(tc.z) AS sum_z, COUNT(tc.z) AS cnt_z FROM ta LEFT JOIN (tb JOIN tc ON tb.id = tc.id) ON ta.id = tb.id GROUP BY ta.id;
SHOW COLUMNS FROM t_jn_agg_group;
DROP TEMPORARY TABLE t_jn_agg_group;

DROP TEMPORARY TABLE IF EXISTS t_jn_cross_group;
CREATE TEMPORARY TABLE t_jn_cross_group AS SELECT ta.x AS a_x, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, tc.z AS c_z, COALESCE(tb.yn, 0) AS b_yn_coal FROM ta CROSS JOIN (tb JOIN tc USING (id));
SHOW COLUMNS FROM t_jn_cross_group;
DROP TEMPORARY TABLE t_jn_cross_group;

DROP TEMPORARY TABLE IF EXISTS t_jn_inner_on_group;
CREATE TEMPORARY TABLE t_jn_inner_on_group AS SELECT ta.x AS a_x, tb.yn AS b_yn, tc.z AS c_z, tb.yn IS NULL AS b_yn_isnull FROM ta JOIN (tb NATURAL JOIN tc) ON ta.id = tb.id;
SHOW COLUMNS FROM t_jn_inner_on_group;
DROP TEMPORARY TABLE t_jn_inner_on_group;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_left_using;
CREATE TEMPORARY TABLE t_jn_group_left_using AS SELECT ta.x AS a_x, tb.y AS b_y, tb.yn AS b_yn, tc.z AS c_z, tc.z + 1 AS c_z_plus, COALESCE(tb.yn, 0) AS b_yn_coal FROM ta LEFT JOIN (tb JOIN tc USING (id)) USING (id);
SHOW COLUMNS FROM t_jn_group_left_using;
DROP TEMPORARY TABLE t_jn_group_left_using;
DROP TEMPORARY TABLE IF EXISTS t_jn_group_right_using;
CREATE TEMPORARY TABLE t_jn_group_right_using AS SELECT id AS u_id, ta.x AS a_x, ta.xn AS a_xn, tb.y AS b_y, tc.z AS c_z, CONCAT(ta.x, 'a') AS a_x_cat FROM ta RIGHT JOIN (tb JOIN tc USING (id)) USING (id);
SHOW COLUMNS FROM t_jn_group_right_using;
DROP TEMPORARY TABLE t_jn_group_right_using;
DROP TEMPORARY TABLE IF EXISTS t_jn_group_nat_left;
CREATE TEMPORARY TABLE t_jn_group_nat_left AS SELECT ta.x AS a_x, tb.yn AS b_yn, tc.z AS c_z, tc.z + 1 AS c_z_plus FROM ta NATURAL LEFT JOIN (tb NATURAL JOIN tc);
SHOW COLUMNS FROM t_jn_group_nat_left;
DROP TEMPORARY TABLE t_jn_group_nat_left;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_cross_then_join;
CREATE TEMPORARY TABLE t_jn_group_cross_then_join AS SELECT ta.x AS a_x, tb.yn AS b_yn, tc.z AS c_z, td.w AS d_w, td.w + 1 AS d_w_plus, COALESCE(tb.yn, 0) AS b_yn_coal FROM ta CROSS JOIN (tb JOIN tc USING (id)) JOIN td ON td.id = ta.id;
SHOW COLUMNS FROM t_jn_group_cross_then_join;
DROP TEMPORARY TABLE t_jn_group_cross_then_join;

DROP TEMPORARY TABLE IF EXISTS t_jn_group_left_then_join;
CREATE TEMPORARY TABLE t_jn_group_left_then_join AS SELECT ta.x AS a_x, tb.y AS b_y, tb.yn AS b_yn, tc.z AS c_z, td.w AS d_w, td.w + 1 AS d_w_plus FROM ta LEFT JOIN (tb JOIN tc USING (id)) USING (id) JOIN td ON td.id = ta.id;
SHOW COLUMNS FROM t_jn_group_left_then_join;
DROP TEMPORARY TABLE t_jn_group_left_then_join;

DROP TEMPORARY TABLE IF EXISTS t_jn_oj_cross_group;
CREATE TEMPORARY TABLE t_jn_oj_cross_group AS SELECT ta.x AS a_x, tb.yn AS b_yn, tc.z AS c_z, tc.z + 1 AS c_z_plus, COALESCE(tb.yn, 0) AS b_yn_coal FROM ta CROSS JOIN { OJ tb LEFT OUTER JOIN tc ON tb.id = tc.id } JOIN td ON td.id = ta.id;
SHOW COLUMNS FROM t_jn_oj_cross_group;
DROP TEMPORARY TABLE t_jn_oj_cross_group;

DROP TEMPORARY TABLE IF EXISTS t_jn_paren_cross_group;
CREATE TEMPORARY TABLE t_jn_paren_cross_group AS SELECT ta.x AS a_x, tb.yn AS b_yn, tb.yn + 1 AS b_yn_plus, tc.z AS c_z, ABS(tc.z) AS c_z_abs FROM ta CROSS JOIN (tb LEFT JOIN tc ON tb.id = tc.id);
SHOW COLUMNS FROM t_jn_paren_cross_group;
DROP TEMPORARY TABLE t_jn_paren_cross_group;

DROP TEMPORARY TABLE ta;
DROP TEMPORARY TABLE tb;
DROP TEMPORARY TABLE tc;
DROP TEMPORARY TABLE td;

DROP DATABASE ctas_types_join_null;
