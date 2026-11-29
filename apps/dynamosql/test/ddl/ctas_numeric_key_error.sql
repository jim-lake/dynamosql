CREATE TABLE _dynamodb.ctas_num_key_err (id DOUBLE PRIMARY KEY, v JSON) AS SELECT 'abc' AS id, '1' AS v;
CREATE TABLE _dynamodb.ctas_num_key_err (id DOUBLE PRIMARY KEY, v JSON) AS SELECT '12abc' AS id, '1' AS v;
