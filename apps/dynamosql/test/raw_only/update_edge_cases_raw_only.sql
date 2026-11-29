DROP TABLE IF EXISTS _dynamodb.raw_upd_edge;
CREATE TABLE _dynamodb.raw_upd_edge (id VARCHAR(768) PRIMARY KEY, other JSON, comment JSON);
INSERT INTO _dynamodb.raw_upd_edge (id, other, comment) VALUES
  ("upd_edge1", '150', '"edge test 1"'),
  ("upd_edge2", '200', '"restored"'),
  ("upd_edge3", '350', '"restored 3"');

UPDATE _dynamodb.raw_upd_edge SET other = other + 10 WHERE id = "upd_edge1";
UPDATE _dynamodb.raw_upd_edge SET other = other * 2 WHERE id = "upd_edge2";
UPDATE _dynamodb.raw_upd_edge SET other = other - 50 WHERE id = "upd_edge3";
SELECT other = 160 AS assert_other, comment = 'edge test 1' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge1";
SELECT other = 400 AS assert_other, comment = 'restored' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge2";
SELECT other = 300 AS assert_other, comment = 'restored 3' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge3";

UPDATE _dynamodb.raw_upd_edge SET comment = CONCAT(comment, " updated") WHERE id = "upd_edge1";
UPDATE _dynamodb.raw_upd_edge SET comment = LOWER(comment) WHERE id = "upd_edge2";
UPDATE _dynamodb.raw_upd_edge SET comment = LEFT(comment, 10) WHERE id = "upd_edge3";
SELECT other = 160 AS assert_other, comment = '"edge test 1" updated' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge1";
SELECT other = 400 AS assert_other, comment = 'restored' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge2";
SELECT other = 300 AS assert_other, comment = '"restored ' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge3";

UPDATE _dynamodb.raw_upd_edge SET other = COALESCE(other, 999) WHERE id = "upd_edge1";
UPDATE _dynamodb.raw_upd_edge SET comment = COALESCE(comment, "default") WHERE id = "upd_edge2";
SELECT other = 160 AS assert_other, comment = '"edge test 1" updated' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge1";
SELECT other = 400 AS assert_other, comment = 'restored' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge2";

UPDATE _dynamodb.raw_upd_edge SET comment = CAST(other AS CHAR) WHERE id = "upd_edge1";
SELECT other = 160 AS assert_other, comment = 160 AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge1";

UPDATE _dynamodb.raw_upd_edge SET other = other + 100, comment = CONCAT("multi: ", comment) WHERE id = "upd_edge2";
SELECT other = 500 AS assert_other, comment = 'multi: "restored"' AS assert_comment FROM _dynamodb.raw_upd_edge WHERE id = "upd_edge2";

DROP TABLE _dynamodb.raw_upd_edge;

DROP TABLE IF EXISTS _dynamodb.raw_upd_concat;
CREATE TABLE _dynamodb.raw_upd_concat (id VARCHAR(768) PRIMARY KEY, other JSON, comment JSON);
INSERT INTO _dynamodb.raw_upd_concat (id, other, comment) VALUES ("111", '111', '"111 comment2"'), ("123123", '999', '"111 comment3"'), ("99", '99', '"99 comment with null"');
UPDATE _dynamodb.raw_upd_concat SET comment = CONCAT(JSON_UNQUOTE(comment), " concat") WHERE id = "111";
SELECT id, comment = '111 comment2 concat' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "111";
UPDATE _dynamodb.raw_upd_concat SET comment = CONCAT(JSON_UNQUOTE(comment), " concat") WHERE id = "123123";
SELECT id, comment = '111 comment3 concat' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "123123";
UPDATE _dynamodb.raw_upd_concat SET comment = LEFT(JSON_UNQUOTE(comment), LENGTH(JSON_UNQUOTE(comment)) - 7) WHERE id = "111";
SELECT id, comment = '111 comment2' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "111";
UPDATE _dynamodb.raw_upd_concat SET comment = LEFT(JSON_UNQUOTE(comment), LENGTH(JSON_UNQUOTE(comment)) - 7) WHERE id = "99";
SELECT id, comment = '99 comment wi' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "99";
UPDATE _dynamodb.raw_upd_concat SET comment = LEFT(JSON_UNQUOTE(comment), LENGTH(JSON_UNQUOTE(comment)) - 7) WHERE id = "123123";
SELECT id, comment = '111 comment3' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "123123";
UPDATE _dynamodb.raw_upd_concat SET comment = CONCAT(JSON_UNQUOTE(comment), " concat") WHERE other = 111;
SELECT id, comment = '111 comment2 concat' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "111";
UPDATE _dynamodb.raw_upd_concat SET comment = LEFT(JSON_UNQUOTE(comment), LENGTH(JSON_UNQUOTE(comment)) - 7) WHERE other = 111;
SELECT id, comment = '111 comment2' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "111";
UPDATE _dynamodb.raw_upd_concat SET comment = CONCAT(JSON_UNQUOTE(comment), " concat") WHERE other = 999;
SELECT id, comment = '111 comment3 concat' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "123123";
UPDATE _dynamodb.raw_upd_concat SET comment = LEFT(JSON_UNQUOTE(comment), LENGTH(JSON_UNQUOTE(comment)) - 7) WHERE other = 999;
SELECT id, comment = '111 comment3' AS assert_comment FROM _dynamodb.raw_upd_concat WHERE id = "123123";

DROP TABLE _dynamodb.raw_upd_concat;
