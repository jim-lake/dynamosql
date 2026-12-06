CREATE DATABASE IF NOT EXISTS coll_general_ci;
CREATE TEMPORARY TABLE coll_general_ci.ci_strings (
  id INT PRIMARY KEY,
  s VARCHAR(20) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci
);
INSERT INTO coll_general_ci.ci_strings VALUES
  (1, 'a'),
  (2, 'A'),
  (3, 'b'),
  (4, 'ß'),
  (5, 's'),
  (6, 'ss'),
  (7, 'ı'),
  (8, 'i'),
  (9, 'I'),
  (10, 'İ'),
  (11, 'é'),
  (12, 'e'),
  (13, 'É'),
  (14, 'a_b'),
  (15, 'a-b'),
  (16, 'a.b'),
  (17, 'a,b'),
  (18, 'a@b'),
  (19, 'a[b'),
  (20, 'a~b'),
  (21, 'ab '),
  (22, 'ab'),
  (23, 'ab  '),
  (24, 'Ａ'),
  (25, 'A'),
  (26, 'é'),
  (27, 'é'),
  (28, '中'),
  (29, 'α'),
  (30, 'Α'),
  (31, 'я'),
  (32, 'Я'),
  (33, '1'),
  (34, '_');

SELECT id, s FROM coll_general_ci.ci_strings ORDER BY s, HEX(s), id;
SELECT id, s FROM coll_general_ci.ci_strings WHERE s = 'a' ORDER BY id;
SELECT id, s FROM coll_general_ci.ci_strings WHERE s = 'ab' ORDER BY id;
SELECT id, s FROM coll_general_ci.ci_strings WHERE s = 'ss' ORDER BY id;
SELECT id, s FROM coll_general_ci.ci_strings WHERE s = 'i' ORDER BY id;
SELECT id, s FROM coll_general_ci.ci_strings WHERE s = 'e' ORDER BY id;
SELECT COUNT(*) AS group_count FROM (SELECT s FROM coll_general_ci.ci_strings GROUP BY s) AS g;
SELECT COUNT(*) AS distinct_count FROM (SELECT DISTINCT s FROM coll_general_ci.ci_strings) AS d;

SELECT 'ß' COLLATE utf8mb4_general_ci = 's' COLLATE utf8mb4_general_ci AS eq_sharp_s;
SELECT 'ı' COLLATE utf8mb4_general_ci = 'i' COLLATE utf8mb4_general_ci AS eq_dotless_i;
SELECT 'İ' COLLATE utf8mb4_general_ci = 'i' COLLATE utf8mb4_general_ci AS eq_dotted_i;
SELECT 'Ａ' COLLATE utf8mb4_general_ci = 'A' COLLATE utf8mb4_general_ci AS eq_fullwidth_a;
SELECT 'é' COLLATE utf8mb4_general_ci = 'e' COLLATE utf8mb4_general_ci AS eq_accent;
SELECT 'e' COLLATE utf8mb4_general_ci = 'é' COLLATE utf8mb4_general_ci AS eq_combining;
SELECT 'ab' COLLATE utf8mb4_general_ci = 'ab   ' COLLATE utf8mb4_general_ci AS eq_trailing_spaces;
SELECT 'a' COLLATE utf8mb4_general_ci < 'a\t' COLLATE utf8mb4_general_ci AS lt_tab;
SELECT 'a_b' COLLATE utf8mb4_general_ci < 'a-b' COLLATE utf8mb4_general_ci AS lt_underscore_dash;
SELECT 'a.b' COLLATE utf8mb4_general_ci < 'a,b' COLLATE utf8mb4_general_ci AS lt_dot_comma;
SELECT 'Á' COLLATE utf8mb4_general_ci = 'a' COLLATE utf8mb4_general_ci AS eq_accent_a;
SELECT 'ß' COLLATE utf8mb4_general_ci > 'r' COLLATE utf8mb4_general_ci AS gt_sharp_s_r;
SELECT 'ß' COLLATE utf8mb4_general_ci < 't' COLLATE utf8mb4_general_ci AS lt_sharp_s_t;
