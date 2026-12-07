-- IS_UUID tests
SELECT IS_UUID('6ccd780c-baba-1026-9564-5b8c656024db') AS is_uuid_lower;
SELECT IS_UUID('6CCD780C-BABA-1026-9564-5B8C656024DB') AS is_uuid_upper;
SELECT IS_UUID('{6ccd780c-baba-1026-9564-5b8c656024db}') AS is_uuid_braces;
SELECT IS_UUID('6ccd780cbaba102695645b8c656024db') AS is_uuid_no_dashes;
SELECT IS_UUID('6ccd780c-baba-1026-9564-5b8c656024dz') AS is_uuid_bad_char;
SELECT IS_UUID('6ccd780c-baba-1026-9564-5b8c656024db ') AS is_uuid_trailing;
SELECT IS_UUID('') AS is_uuid_empty;
SELECT IS_UUID(1) AS is_uuid_int;
SELECT IS_UUID(NULL) AS is_uuid_null;
SELECT IS_UUID(UUID()) AS is_uuid_generated;

CREATE DATABASE IF NOT EXISTS fn_is_uuid;
CREATE TEMPORARY TABLE fn_is_uuid.probe (id INT PRIMARY KEY, u VARCHAR(64));
INSERT INTO fn_is_uuid.probe VALUES (1, '6ccd780c-baba-1026-9564-5b8c656024db'), (2, 'not-a-uuid'), (3, NULL);
SELECT id, IS_UUID(u) AS valid FROM fn_is_uuid.probe ORDER BY id;
DROP TEMPORARY TABLE fn_is_uuid.probe;
