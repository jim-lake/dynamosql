-- Setup test data
DELETE FROM _dynamodb.foo WHERE id LIKE "wr%";
INSERT INTO _dynamodb.foo SET id = "wr1", other = '10', comment = '"x"';
INSERT INTO _dynamodb.foo SET id = "wr2", other = '10', comment = '"x"';
INSERT INTO _dynamodb.foo SET id = "wr3", other = '20', comment = '"x"';
INSERT INTO _dynamodb.foo SET id = "wr4", other = '5', comment = '"y"';
INSERT INTO _dynamodb.foo SET id = "wr5", other = '5', comment = '"y"';
INSERT INTO _dynamodb.foo SET id = "wr6", other = '5', comment = '"y"';

-- Test ROW_NUMBER() with a unique ORDER BY (ties are not defined)
SELECT id, ROW_NUMBER() OVER (ORDER BY other, id) AS rn FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, ROW_NUMBER() OVER (ORDER BY other DESC, id) AS rn FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test RANK() and DENSE_RANK() with ORDER BY ties
SELECT id, RANK() OVER (ORDER BY other) AS r, DENSE_RANK() OVER (ORDER BY other) AS d FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, RANK() OVER (ORDER BY other DESC) AS r, DENSE_RANK() OVER (ORDER BY other DESC) AS d FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test PERCENT_RANK() and CUME_DIST() with ORDER BY ties
SELECT id, PERCENT_RANK() OVER (ORDER BY other) AS p, CUME_DIST() OVER (ORDER BY other) AS c FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, PERCENT_RANK() OVER (ORDER BY other DESC) AS p, CUME_DIST() OVER (ORDER BY other DESC) AS c FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test NTILE() where the bucket count divides and does not divide the rows
SELECT id, NTILE(2) OVER (ORDER BY other) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, NTILE(4) OVER (ORDER BY other, id) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, NTILE(10) OVER (ORDER BY other, id) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, NTILE(1) OVER (ORDER BY other) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test the ranking functions with PARTITION BY
SELECT id, comment, ROW_NUMBER() OVER (PARTITION BY comment ORDER BY other, id) AS rn, RANK() OVER (PARTITION BY comment ORDER BY other) AS r, DENSE_RANK() OVER (PARTITION BY comment ORDER BY other) AS d FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, comment, PERCENT_RANK() OVER (PARTITION BY comment ORDER BY other) AS p, CUME_DIST() OVER (PARTITION BY comment ORDER BY other) AS c, NTILE(2) OVER (PARTITION BY comment ORDER BY other, id) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test ranking functions with no ORDER BY (every row is one peer group)
SELECT id, RANK() OVER () AS r, DENSE_RANK() OVER () AS d, PERCENT_RANK() OVER () AS p, CUME_DIST() OVER () AS c FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, ROW_NUMBER() OVER () AS rn FROM _dynamodb.foo WHERE id = "wr1";

-- Test ranking functions over a single row and over no rows
SELECT id, RANK() OVER (ORDER BY other) AS r, PERCENT_RANK() OVER (ORDER BY other) AS p, CUME_DIST() OVER (ORDER BY other) AS c, NTILE(2) OVER (ORDER BY other) AS n FROM _dynamodb.foo WHERE id = "wr3";
SELECT id, RANK() OVER (ORDER BY other) AS r, NTILE(2) OVER (ORDER BY other) AS n FROM _dynamodb.foo WHERE id = "nope";

-- Test several ranking windows with different ordering in one query
SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS rn, RANK() OVER (ORDER BY other) AS r, NTILE(3) OVER (PARTITION BY comment ORDER BY id) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test the frame in the OVER clause is ignored by ranking functions
SELECT id, ROW_NUMBER() OVER (ORDER BY id ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING) AS rn, RANK() OVER (ORDER BY other ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING) AS r FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, DENSE_RANK() OVER (ORDER BY other ROWS UNBOUNDED PRECEDING) AS d, CUME_DIST() OVER (ORDER BY other ROWS UNBOUNDED PRECEDING) AS c FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test ranking results used in expressions and ordering
SELECT id, ROW_NUMBER() OVER (ORDER BY other, id) + 1 AS x, PERCENT_RANK() OVER (ORDER BY other) * 2 AS y FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, RANK() OVER (ORDER BY other) AS r FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

-- Test ranking functions over NULL values
INSERT INTO _dynamodb.foo SET id = "wr7", other = null, comment = '"x"';
SELECT id, RANK() OVER (ORDER BY other) AS r, DENSE_RANK() OVER (ORDER BY other) AS d, CUME_DIST() OVER (ORDER BY other) AS c FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
SELECT id, RANK() OVER (ORDER BY other DESC) AS r, NTILE(2) OVER (ORDER BY other DESC, id) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;
DELETE FROM _dynamodb.foo WHERE id = "wr7";

-- Test NTILE() with a large bucket count
SELECT id, NTILE(9223372036854775807) OVER (ORDER BY other, id) AS n FROM _dynamodb.foo WHERE id LIKE "wr%" ORDER BY id;

DELETE FROM _dynamodb.foo WHERE id LIKE "wr%";
