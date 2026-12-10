DELETE FROM _dynamodb.foo WHERE id LIKE "dflt_raw_%";
INSERT INTO _dynamodb.foo (id, other, comment) VALUES ("dflt_raw_a", DEFAULT, '"x"');
INSERT INTO _dynamodb.foo (id, other, comment) VALUES ("dflt_raw_b", '5', DEFAULT);
SELECT id, other, comment FROM _dynamodb.foo WHERE id LIKE "dflt_raw_%" ORDER BY id;
DELETE FROM _dynamodb.foo WHERE id LIKE "dflt_raw_%";
