CREATE DATABASE IF NOT EXISTS ctas_types_json;
USE ctas_types_json;
SET @@session.div_precision_increment = 4;

DROP TEMPORARY TABLE IF EXISTS src_j;
CREATE TEMPORARY TABLE src_j (j JSON, jn JSON NOT NULL, s VARCHAR(20), sn VARCHAR(20) NOT NULL, i INT, inn INT NOT NULL);
INSERT INTO src_j VALUES ('{"a": [1, 2, {"b": 3}], "c": "x"}', '{"a": [1, 2]}', 'abc', 'def', 5, 6);

DROP TEMPORARY TABLE IF EXISTS t_jc1;
CREATE TEMPORARY TABLE t_jc1 AS SELECT
  JSON_ARRAY(1, 'a', NULL) AS arr1,
  JSON_ARRAY() AS arr2,
  JSON_OBJECT('k', 1, 'n', NULL) AS obj1,
  JSON_OBJECT() AS obj2,
  JSON_VALID('{}') AS valid1,
  JSON_VALID(NULL) AS valid2,
  JSON_DEPTH(CAST('[1]' AS JSON)) AS depth1,
  JSON_LENGTH(CAST('[1,2]' AS JSON)) AS len1,
  JSON_LENGTH(CAST('{"a":1}' AS JSON), '$.a') AS len2,
  JSON_STORAGE_SIZE(CAST('[1]' AS JSON)) AS ssize1,
  JSON_STORAGE_FREE(CAST('[1]' AS JSON)) AS sfree1;
SHOW COLUMNS FROM t_jc1;
DROP TEMPORARY TABLE t_jc1;

DROP TEMPORARY TABLE IF EXISTS t_jc2;
CREATE TEMPORARY TABLE t_jc2 AS SELECT
  JSON_ARRAY(j, jn, s, sn, i, inn) AS arr1,
  JSON_OBJECT('k', j, 'm', jn, 's', s) AS obj1,
  JSON_VALID(j) AS valid1,
  JSON_VALID(jn) AS valid2,
  JSON_VALID(s) AS valid3,
  JSON_DEPTH(j) AS depth1,
  JSON_DEPTH(jn) AS depth2,
  JSON_LENGTH(j) AS len1,
  JSON_LENGTH(jn) AS len2,
  JSON_LENGTH(jn, '$.a') AS len3,
  JSON_STORAGE_SIZE(j) AS ssize1,
  JSON_STORAGE_SIZE(jn) AS ssize2,
  JSON_STORAGE_FREE(j) AS sfree1,
  JSON_STORAGE_FREE(jn) AS sfree2
FROM src_j;
SHOW COLUMNS FROM t_jc2;
DROP TEMPORARY TABLE t_jc2;

DROP TEMPORARY TABLE IF EXISTS t_jq1;
CREATE TEMPORARY TABLE t_jq1 AS SELECT
  JSON_QUOTE('abc') COLLATE utf8mb4_0900_bin AS quote1,
  JSON_QUOTE(NULL) COLLATE utf8mb4_0900_bin AS quote2,
  JSON_TYPE(CAST('[1]' AS JSON)) COLLATE utf8mb4_0900_bin AS type1,
  JSON_PRETTY(CAST('{"a":1}' AS JSON)) COLLATE utf8mb4_0900_bin AS pretty1,
  JSON_UNQUOTE('"abc"') COLLATE utf8mb4_0900_bin AS unq1;
SHOW COLUMNS FROM t_jq1;
DROP TEMPORARY TABLE t_jq1;

DROP TEMPORARY TABLE IF EXISTS t_jq2;
CREATE TEMPORARY TABLE t_jq2 AS SELECT
  JSON_QUOTE(s) COLLATE utf8mb4_0900_bin AS quote1,
  JSON_QUOTE(sn) COLLATE utf8mb4_0900_bin AS quote2,
  JSON_TYPE(j) COLLATE utf8mb4_0900_bin AS type1,
  JSON_TYPE(jn) COLLATE utf8mb4_0900_bin AS type2,
  JSON_PRETTY(j) COLLATE utf8mb4_0900_bin AS pretty1,
  JSON_PRETTY(jn) COLLATE utf8mb4_0900_bin AS pretty2,
  JSON_UNQUOTE(s) COLLATE utf8mb4_0900_bin AS unq1,
  JSON_UNQUOTE(sn) COLLATE utf8mb4_0900_bin AS unq2,
  JSON_UNQUOTE(j) COLLATE utf8mb4_0900_bin AS unq3,
  JSON_UNQUOTE(JSON_EXTRACT(j, '$.c')) COLLATE utf8mb4_0900_bin AS unq4,
  (j ->> '$.c') COLLATE utf8mb4_0900_bin AS darrow1,
  (jn ->> '$.a') COLLATE utf8mb4_0900_bin AS darrow2
FROM src_j;
SHOW COLUMNS FROM t_jq2;
DROP TEMPORARY TABLE t_jq2;

DROP TEMPORARY TABLE IF EXISTS t_jx1;
CREATE TEMPORARY TABLE t_jx1 AS SELECT
  JSON_EXTRACT(j, '$.a') AS ext1,
  JSON_EXTRACT(jn, '$.a') AS ext2,
  JSON_EXTRACT(jn, '$.a', '$.b') AS ext3,
  JSON_EXTRACT(CAST('{"a":1}' AS JSON), '$.a') AS ext4,
  j -> '$.a' AS arrow1,
  jn -> '$.a' AS arrow2,
  JSON_KEYS(j) AS keys1,
  JSON_KEYS(jn) AS keys2,
  JSON_KEYS(jn, '$') AS keys3,
  JSON_CONTAINS(j, '1', '$.a') AS cont1,
  JSON_CONTAINS(jn, '1') AS cont2,
  JSON_CONTAINS(jn, jn) AS cont3,
  JSON_CONTAINS_PATH(j, 'one', '$.a') AS cpath1,
  JSON_CONTAINS_PATH(jn, 'all', '$.a', '$.b') AS cpath2,
  JSON_OVERLAPS(j, jn) AS ovl1,
  JSON_OVERLAPS(jn, jn) AS ovl2,
  1 MEMBER OF (JSON_EXTRACT(j, '$.a')) AS mem1,
  inn MEMBER OF (jn -> '$.a') AS mem2,
  JSON_SEARCH(j, 'one', 'x') AS srch1,
  JSON_SEARCH(jn, 'all', 'x') AS srch2
FROM src_j;
SHOW COLUMNS FROM t_jx1;
DROP TEMPORARY TABLE t_jx1;

DROP TEMPORARY TABLE IF EXISTS t_jm1;
CREATE TEMPORARY TABLE t_jm1 AS SELECT
  JSON_INSERT(j, '$.d', 1) AS ins1,
  JSON_INSERT(jn, '$.d', s) AS ins2,
  JSON_REPLACE(j, '$.c', 2) AS rep1,
  JSON_REPLACE(jn, '$.a', 'x') AS rep2,
  JSON_SET(j, '$.c', 2) AS set1,
  JSON_SET(jn, '$.c', 2) AS set2,
  JSON_SET(jn, '$.c', NULL) AS set3,
  JSON_REMOVE(j, '$.c') AS rem1,
  JSON_REMOVE(jn, '$.c') AS rem2,
  JSON_ARRAY_APPEND(j, '$.a', 4) AS app1,
  JSON_ARRAY_APPEND(jn, '$.a', 4) AS app2,
  JSON_ARRAY_INSERT(j, '$.a[0]', 4) AS ains1,
  JSON_ARRAY_INSERT(jn, '$.a[0]', 4) AS ains2,
  JSON_MERGE_PATCH(j, jn) AS patch1,
  JSON_MERGE_PATCH(jn, jn) AS patch2,
  JSON_MERGE_PRESERVE(j, jn) AS pres1,
  JSON_MERGE_PRESERVE(jn, jn) AS pres2,
  JSON_MERGE(jn, jn) AS merge1,
  JSON_MERGE(j, jn) AS merge2
FROM src_j;
SHOW COLUMNS FROM t_jm1;
DROP TEMPORARY TABLE t_jm1;

DROP TEMPORARY TABLE IF EXISTS t_jm2;
CREATE TEMPORARY TABLE t_jm2 AS SELECT
  JSON_INSERT(CAST('{"a":1}' AS JSON), '$.b', 2) AS ins1,
  JSON_REPLACE(CAST('{"a":1}' AS JSON), '$.a', 2) AS rep1,
  JSON_SET(CAST('{"a":1}' AS JSON), '$.a', 2) AS set1,
  JSON_REMOVE(CAST('{"a":1}' AS JSON), '$.a') AS rem1,
  JSON_ARRAY_APPEND(CAST('[1]' AS JSON), '$', 2) AS app1,
  JSON_ARRAY_INSERT(CAST('[1]' AS JSON), '$[0]', 2) AS ains1,
  JSON_MERGE_PATCH(CAST('{"a":1}' AS JSON), CAST('{"b":2}' AS JSON)) AS patch1,
  JSON_MERGE_PRESERVE(CAST('{"a":1}' AS JSON), CAST('{"b":2}' AS JSON)) AS pres1,
  JSON_MERGE(CAST('[1]' AS JSON), CAST('[2]' AS JSON)) AS merge1,
  JSON_SET(NULL, '$.a', 1) AS set2,
  JSON_SEARCH(CAST('["x"]' AS JSON), 'one', 'x') AS srch1,
  JSON_KEYS(CAST('{"a":1}' AS JSON)) AS keys1,
  JSON_EXTRACT(NULL, '$.a') AS ext1,
  JSON_OVERLAPS(CAST('[1]' AS JSON), CAST('[1]' AS JSON)) AS ovl1,
  JSON_CONTAINS(CAST('[1]' AS JSON), '1') AS cont1,
  JSON_CONTAINS_PATH(CAST('[1]' AS JSON), 'one', '$[0]') AS cpath1;
SHOW COLUMNS FROM t_jm2;
DROP TEMPORARY TABLE t_jm2;

DROP TEMPORARY TABLE IF EXISTS t_js1;
CREATE TEMPORARY TABLE t_js1 AS SELECT
  JSON_SCHEMA_VALID('{"type":"object"}', CAST('{}' AS JSON)) AS sv1,
  JSON_SCHEMA_VALID('{"type":"object"}', jn) AS sv2,
  JSON_SCHEMA_VALID('{"type":"object"}', j) AS sv3,
  JSON_SCHEMA_VALIDATION_REPORT('{"type":"object"}', CAST('{}' AS JSON)) AS svr1,
  JSON_SCHEMA_VALIDATION_REPORT('{"type":"object"}', jn) AS svr2,
  JSON_SCHEMA_VALIDATION_REPORT('{"type":"object"}', j) AS svr3
FROM src_j;
SHOW COLUMNS FROM t_js1;
DROP TEMPORARY TABLE t_js1;

DROP TEMPORARY TABLE IF EXISTS t_jv1;
CREATE TEMPORARY TABLE t_jv1 AS SELECT
  JSON_VALUE(j, '$.c') AS v1,
  JSON_VALUE(jn, '$.a[0]') AS v2,
  JSON_VALUE(j, '$.a[0]' RETURNING SIGNED) AS v3,
  JSON_VALUE(jn, '$.a[0]' RETURNING UNSIGNED) AS v4,
  JSON_VALUE(j, '$.a[0]' RETURNING DECIMAL(10,2)) AS v5,
  JSON_VALUE(j, '$.a[0]' RETURNING DOUBLE) AS v6,
  JSON_VALUE(j, '$.c' RETURNING CHAR(10)) AS v7,
  JSON_VALUE(j, '$.c' RETURNING JSON) AS v8,
  JSON_VALUE(j, '$.c' RETURNING DATE) AS v9,
  JSON_VALUE(j, '$.c' RETURNING DATETIME(3)) AS v10,
  JSON_VALUE(j, '$.c' RETURNING TIME) AS v11
FROM src_j;
SHOW COLUMNS FROM t_jv1;
DROP TEMPORARY TABLE t_jv1;

DROP TEMPORARY TABLE IF EXISTS t_ja1;
CREATE TEMPORARY TABLE t_ja1 AS SELECT
  JSON_ARRAYAGG(i) AS aa1,
  JSON_ARRAYAGG(inn) AS aa2,
  JSON_ARRAYAGG(s) AS aa3,
  JSON_ARRAYAGG(j) AS aa4,
  JSON_ARRAYAGG(jn) AS aa5,
  JSON_OBJECTAGG(sn, i) AS oa1,
  JSON_OBJECTAGG(sn, jn) AS oa2,
  JSON_OBJECTAGG(sn, s) AS oa3
FROM src_j;
SHOW COLUMNS FROM t_ja1;
DROP TEMPORARY TABLE t_ja1;

DROP TEMPORARY TABLE src_j;
DROP DATABASE ctas_types_json;
