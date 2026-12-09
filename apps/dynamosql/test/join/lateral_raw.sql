SELECT foo.id AS foo_id, d.bar_id, d.other FROM _dynamodb.foo JOIN LATERAL (SELECT bar.id AS bar_id, bar.other FROM _dynamodb.bar WHERE bar.id = foo.id) d ON TRUE ORDER BY foo_id;
SELECT foo.id AS foo_id, d.bar_id, d.other FROM _dynamodb.foo LEFT JOIN LATERAL (SELECT bar.id AS bar_id, bar.other FROM _dynamodb.bar WHERE bar.id = foo.id) d ON TRUE ORDER BY foo_id;
SELECT foo.id AS foo_id, d.bar_id FROM _dynamodb.foo, LATERAL (SELECT bar.id AS bar_id FROM _dynamodb.bar WHERE bar.id = foo.id) d ORDER BY foo_id;
SELECT foo.id AS foo_id, d.n FROM _dynamodb.foo LEFT JOIN LATERAL (SELECT COUNT(*) AS n FROM _dynamodb.bar WHERE bar.id = foo.id) d ON TRUE ORDER BY foo_id;
SELECT foo.id AS foo_id, d.bar_id FROM _dynamodb.foo LEFT JOIN LATERAL (SELECT bar.id AS bar_id FROM _dynamodb.bar WHERE bar.id >= foo.id ORDER BY bar.id LIMIT 1) d ON TRUE ORDER BY foo_id;
