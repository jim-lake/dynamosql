DROP TABLE IF EXISTS _dynamodb.raw_jj_oo;
CREATE TABLE _dynamodb.raw_jj_oo (otherother VARCHAR(768) PRIMARY KEY, comment JSON);
INSERT INTO _dynamodb.raw_jj_oo (otherother, comment) VALUES ('foobar', '"comment foobar"'), ('777', '"comment 777"');

SELECT COUNT(*) = 2 AS assert_true FROM _dynamodb.bar JOIN _dynamodb.raw_jj_oo ON JSON_UNQUOTE(bar.otherother) = raw_jj_oo.otherother;
SELECT COUNT(*) = 2 AS assert_true FROM _dynamodb.foo JOIN _dynamodb.bar USING (id) JOIN _dynamodb.raw_jj_oo ON JSON_UNQUOTE(bar.otherother) = raw_jj_oo.otherother;
SELECT COUNT(*) = 7 AS assert_true FROM _dynamodb.foo LEFT JOIN _dynamodb.bar USING (id) LEFT JOIN _dynamodb.raw_jj_oo ON JSON_UNQUOTE(bar.otherother) = raw_jj_oo.otherother;
SELECT COUNT(raw_jj_oo.comment) = 2 AS assert_true FROM _dynamodb.foo LEFT JOIN _dynamodb.bar USING (id) LEFT JOIN _dynamodb.raw_jj_oo ON JSON_UNQUOTE(bar.otherother) = raw_jj_oo.otherother;

DROP TABLE _dynamodb.raw_jj_oo;
SELECT COUNT(*) = 2 AS assert_true FROM _dynamodb.foo f JOIN (SELECT id, 5 AS k FROM _dynamodb.foo) s ON s.id = f.id WHERE k = 5 AND f.id IN ('111', '112');
SELECT MIN(k) = 5 AND MIN(other) IS NOT NULL AS assert_true FROM (SELECT id, 5 AS k FROM _dynamodb.foo) s JOIN _dynamodb.foo f ON s.id = f.id WHERE f.id = '111';
