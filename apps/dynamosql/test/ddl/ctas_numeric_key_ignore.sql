DROP TABLE IF EXISTS _dynamodb.ctas_num_key_ign_null;
CREATE TABLE _dynamodb.ctas_num_key_ign_null (id DOUBLE PRIMARY KEY, v JSON) IGNORE AS SELECT NULL AS id, '1' AS v;
SELECT id, v FROM _dynamodb.ctas_num_key_ign_null ORDER BY id;
DROP TABLE _dynamodb.ctas_num_key_ign_null;

DROP TABLE IF EXISTS _dynamodb.ctas_num_key_ign_abc;
CREATE TABLE _dynamodb.ctas_num_key_ign_abc (id DOUBLE PRIMARY KEY, v JSON) IGNORE AS SELECT 'abc' AS id, '2' AS v;
SELECT id, v FROM _dynamodb.ctas_num_key_ign_abc ORDER BY id;
DROP TABLE _dynamodb.ctas_num_key_ign_abc;

DROP TABLE IF EXISTS _dynamodb.ctas_num_key_ign_12abc;
CREATE TABLE _dynamodb.ctas_num_key_ign_12abc (id DOUBLE PRIMARY KEY, v JSON) IGNORE AS SELECT '12abc' AS id, '3' AS v;
SELECT id, v FROM _dynamodb.ctas_num_key_ign_12abc ORDER BY id;
DROP TABLE _dynamodb.ctas_num_key_ign_12abc;
