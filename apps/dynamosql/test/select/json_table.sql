-- JSON_TABLE in FROM: column kinds
SELECT * FROM JSON_TABLE('[{"a":1,"b":"x","c":[1,2]},{"a":2.5,"c":[3]},{"b":"z"}]', '$[*]' COLUMNS (n FOR ORDINALITY, a INT PATH '$.a' DEFAULT '9' ON EMPTY, b VARCHAR(5) PATH '$.b', e INT EXISTS PATH '$.a', NESTED PATH '$.c[*]' COLUMNS (k INT PATH '$'))) AS jt;
SELECT * FROM JSON_TABLE('[1,[2,3]]', '$[*]' COLUMNS (a INT PATH '$', NESTED PATH '$[*]' COLUMNS (b INT PATH '$'), NESTED PATH '$[*]' COLUMNS (c INT PATH '$'))) AS jt;
SELECT * FROM JSON_TABLE('[{"k":[{"v":1},{"v":2}]},{"k":[]}]', '$[*]' COLUMNS (n FOR ORDINALITY, NESTED PATH '$.k[*]' COLUMNS (m FOR ORDINALITY, v INT PATH '$.v'))) AS jt;
SELECT * FROM JSON_TABLE('5', '$' COLUMNS (a INT PATH '$', b INT PATH '$[0]', NESTED PATH '$[*]' COLUMNS (c INT PATH '$'))) AS jt;
SELECT * FROM JSON_TABLE('5', '$' COLUMNS (NESTED PATH '$[0]' COLUMNS (b INT PATH '$'))) AS jt;
SELECT * FROM JSON_TABLE('[{"a":null}]', '$[*]' COLUMNS (u INT EXISTS PATH '$.a', v VARCHAR(3) EXISTS PATH '$.b', j JSON PATH '$.a')) AS jt;

-- Row paths
SELECT * FROM JSON_TABLE('[[1,2],[3]]', '$[*][*]' COLUMNS (a INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE('{"x":[1,2,3]}', '$.x[1 to 2]' COLUMNS (a INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE('{"a":5}', '$.a[0]' COLUMNS (b INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE('5', '$[*]' COLUMNS (a INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE('5', '$[0 to 3]' COLUMNS (a INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE('{"a":[1,2]}', '$.a' COLUMNS (a JSON PATH '$', b INT PATH '$[1]')) AS jt;
SELECT * FROM JSON_TABLE('[]', '$[*]' COLUMNS (a INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE(NULL, '$[*]' COLUMNS (a INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE('{"a":1}', '$.zz' COLUMNS (a INT PATH '$')) AS jt;

-- Column types
SELECT * FROM JSON_TABLE('[{"a":2.5,"b":"2.555","c":true,"d":"2024-01-02","e":"2024-01-02 03:04:05","g":"hi","h":1.5,"i":"12:00:01","f":{"x":1}}]', '$[*]' COLUMNS (a INT PATH '$.a', b DECIMAL(5,2) PATH '$.b', c INT PATH '$.c', d DATE PATH '$.d', e DATETIME PATH '$.e', g TEXT PATH '$.g', h DOUBLE PATH '$.h', i TIME PATH '$.i', j CHAR(3) PATH '$.g', k BIGINT PATH '$.a', l FLOAT PATH '$.h', m TINYINT PATH '$.a', n BOOL PATH '$.c', o VARCHAR(10) PATH '$.f', p INT UNSIGNED PATH '$.a', s SMALLINT PATH '$.a')) AS jt;
SELECT * FROM JSON_TABLE('[{"a":null},{"a":"2.5"},{"a":"12"},{"a":true},{"a":1.25},{"a":-3},{"a":300},{"a":99999999999}]', '$[*]' COLUMNS (i INT PATH '$.a', v VARCHAR(10) PATH '$.a', d DECIMAL(4,1) PATH '$.a', u INT UNSIGNED PATH '$.a', t TINYINT PATH '$.a', b DOUBLE PATH '$.a')) AS jt;
SELECT * FROM JSON_TABLE('[{"a":"abcdef"},{"a":"2024-13-45"},{"a":"x"},{"a":{"x":1}},{"a":[1]}]', '$[*]' COLUMNS (v VARCHAR(2) PATH '$.a', d DATE PATH '$.a', f DOUBLE PATH '$.a', i INT PATH '$.a')) AS jt;
SELECT * FROM JSON_TABLE('[[5,6]]', '$[*]' COLUMNS (a INT PATH '$[*]', b INT EXISTS PATH '$[*]')) AS jt;
SELECT a, JSON_EXTRACT(f, '$.x[0]') AS x, JSON_TYPE(f) AS t FROM JSON_TABLE('[{"f":{"x":[1]},"a":1},{"f":[2],"a":2},{"a":3}]', '$[*]' COLUMNS (a INT PATH '$.a', f JSON PATH '$.f')) AS jt;

-- ON EMPTY and ON ERROR
SELECT * FROM JSON_TABLE('[1, "x", [1]]', '$[*]' COLUMNS (a INT PATH '$' DEFAULT '7' ON ERROR, n FOR ORDINALITY, s VARCHAR(3) PATH '$' DEFAULT '"d"' ON EMPTY)) AS jt;
SELECT * FROM JSON_TABLE('[{"b":1},{"a":"x"}]', '$[*]' COLUMNS (a INT PATH '$.a' NULL ON EMPTY NULL ON ERROR, s VARCHAR(3) PATH '$.a' DEFAULT '"ab"' ON EMPTY, t INT PATH '$.a' DEFAULT '"5"' ON EMPTY DEFAULT '6' ON ERROR, j JSON PATH '$.q' DEFAULT '{"a":1}' ON EMPTY)) AS jt;
SELECT * FROM JSON_TABLE('[{"a":null}]', '$[*]' COLUMNS (u INT PATH '$.a' ERROR ON EMPTY)) AS jt;

-- Query clauses over JSON_TABLE
SELECT jt.a, COUNT(*) AS c, SUM(b) AS s FROM JSON_TABLE('[{"a":1,"b":2},{"a":1,"b":3},{"a":2,"b":4}]', '$[*]' COLUMNS (a INT PATH '$.a', b INT PATH '$.b')) AS jt WHERE b > 2 OR a = 1 GROUP BY jt.a ORDER BY jt.a DESC;
SELECT jt.* FROM JSON_TABLE('[3,1,2]', '$[*]' COLUMNS (v INT PATH '$')) AS jt ORDER BY v LIMIT 2;
SELECT v, ROW_NUMBER() OVER (ORDER BY v DESC) AS rn FROM JSON_TABLE('[3,1,2]', '$[*]' COLUMNS (v INT PATH '$')) jt ORDER BY rn;
SELECT DISTINCT v FROM JSON_TABLE('[1,1,2]', '$[*]' COLUMNS (v INT PATH '$')) jt ORDER BY v;
SELECT x.v FROM (SELECT v FROM JSON_TABLE('[3,1,2]', '$[*]' COLUMNS (v INT PATH '$')) t ORDER BY v) x;
SELECT 1 AS a FROM (SELECT 1) x WHERE 3 = (SELECT MAX(v) FROM JSON_TABLE('[3,1,2]', '$[*]' COLUMNS (v INT PATH '$')) t);

-- Document expressions
SELECT * FROM JSON_TABLE(JSON_ARRAY(1,2), '$[*]' COLUMNS (u INT PATH '$')) AS jt;
SELECT * FROM JSON_TABLE(CAST('[{"a":"q"}]' AS JSON), '$[*]' COLUMNS (a VARCHAR(4) PATH '$.a')) AS jt;
SET @jt_doc = '[{"a":10},{"a":20}]';
SELECT * FROM JSON_TABLE(@jt_doc, '$[*]' COLUMNS (a INT PATH '$.a')) AS jt;

-- Joins
SELECT a.v, b.w FROM JSON_TABLE('[1,2]', '$[*]' COLUMNS (v INT PATH '$')) a JOIN JSON_TABLE('[2,3]', '$[*]' COLUMNS (w INT PATH '$')) b ON a.v = b.w;
SELECT a.v, b.w FROM JSON_TABLE('[1,2]', '$[*]' COLUMNS (v INT PATH '$')) a LEFT JOIN JSON_TABLE('[2,3]', '$[*]' COLUMNS (w INT PATH '$')) b ON a.v = b.w ORDER BY a.v;
SELECT a.v, b.w FROM JSON_TABLE('[1,2]', '$[*]' COLUMNS (v INT PATH '$')) a, JSON_TABLE('[2,3]', '$[*]' COLUMNS (w INT PATH '$')) b ORDER BY a.v, b.w;
CREATE DATABASE IF NOT EXISTS jt_mem;
CREATE TEMPORARY TABLE jt_mem.t (id INT PRIMARY KEY, name VARCHAR(20));
INSERT INTO jt_mem.t (id, name) VALUES (1, 'one'), (2, 'two'), (3, 'three');
SELECT t.name, jt.qty FROM jt_mem.t t JOIN JSON_TABLE('[{"id":1,"qty":5},{"id":3,"qty":7}]', '$[*]' COLUMNS (id INT PATH '$.id', qty INT PATH '$.qty')) jt ON jt.id = t.id ORDER BY t.id;
SELECT t.name, jt.qty FROM jt_mem.t t LEFT JOIN JSON_TABLE('[{"id":1,"qty":5}]', '$[*]' COLUMNS (id INT PATH '$.id', qty INT PATH '$.qty')) jt ON jt.id = t.id ORDER BY t.id;
SELECT * FROM JSON_TABLE('[{"id":2}]', '$[*]' COLUMNS (id INT PATH '$.id')) jt JOIN jt_mem.t USING (id);
INSERT INTO jt_mem.t (id, name) SELECT id, name FROM JSON_TABLE('[{"id":4,"name":"four"}]', '$[*]' COLUMNS (id INT PATH '$.id', name VARCHAR(20) PATH '$.name')) jt;
SELECT * FROM jt_mem.t ORDER BY id;
