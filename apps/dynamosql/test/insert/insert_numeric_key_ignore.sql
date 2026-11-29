DROP TABLE IF EXISTS _dynamodb.ins_num_key_ign;
CREATE TABLE _dynamodb.ins_num_key_ign (id DOUBLE PRIMARY KEY, v JSON);
INSERT IGNORE INTO _dynamodb.ins_num_key_ign (id, v) SELECT NULL, '1';
INSERT IGNORE INTO _dynamodb.ins_num_key_ign (id, v) SELECT 'abc', '2';
INSERT IGNORE INTO _dynamodb.ins_num_key_ign (id, v) SELECT '12abc', '3';
SELECT id, v FROM _dynamodb.ins_num_key_ign ORDER BY id;
DROP TABLE _dynamodb.ins_num_key_ign;
