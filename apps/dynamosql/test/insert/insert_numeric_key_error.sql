DROP TABLE IF EXISTS _dynamodb.ins_num_key_err;
CREATE TABLE _dynamodb.ins_num_key_err (id DOUBLE PRIMARY KEY, v JSON);
INSERT INTO _dynamodb.ins_num_key_err (id, v) SELECT 'abc', '1';
INSERT INTO _dynamodb.ins_num_key_err (id, v) SELECT '12abc', '1';
INSERT INTO _dynamodb.ins_num_key_err (id, v) SELECT NULL, '1';
DROP TABLE _dynamodb.ins_num_key_err;
