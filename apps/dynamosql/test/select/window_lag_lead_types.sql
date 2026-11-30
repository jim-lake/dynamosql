-- Setup test data
DELETE FROM _dynamodb.foo WHERE id LIKE "wt%";
INSERT INTO _dynamodb.foo SET id = "wt1", other = '100', comment = '"x"';
INSERT INTO _dynamodb.foo SET id = "wt2", other = '200', comment = '"x"';
INSERT INTO _dynamodb.foo SET id = "wt3", other = '300', comment = '"y"';

-- Test LAG() and LEAD() result types with a value argument only
SELECT id, LAG(other) OVER (ORDER BY other) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;
SELECT id, LEAD(other) OVER (ORDER BY other) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;
SELECT id, LAG(id) OVER (ORDER BY id) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;
SELECT id, LEAD(id) OVER (ORDER BY id) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;

-- Test LAG() and LEAD() result types with a string default
SELECT id, LAG(other, 1, 'x') OVER (ORDER BY other) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;
SELECT id, LEAD(other, 1, 'x') OVER (ORDER BY other) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;

-- Test LAG() and LEAD() result types with a decimal default
SELECT id, LAG(other, 1, 1.5) OVER (ORDER BY other) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;
SELECT id, LEAD(other, 1, 1.5) OVER (ORDER BY other) AS l FROM _dynamodb.foo WHERE id LIKE "wt%" ORDER BY id;

-- Cleanup
DELETE FROM _dynamodb.foo WHERE id = "wt1";
DELETE FROM _dynamodb.foo WHERE id = "wt2";
DELETE FROM _dynamodb.foo WHERE id = "wt3";
