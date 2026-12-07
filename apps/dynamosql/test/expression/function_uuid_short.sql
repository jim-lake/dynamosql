-- UUID_SHORT tests
SELECT UUID_SHORT() > 0 AS uuid_short_positive;
SELECT UUID_SHORT() < UUID_SHORT() AS uuid_short_increases;
SELECT CAST(UUID_SHORT() AS CHAR) REGEXP '^[0-9]+$' AS uuid_short_digits;
SELECT LENGTH(UUID_SHORT()) > 0 AS uuid_short_has_length;
SELECT UUID_SHORT() <> UUID_SHORT() AS uuid_short_unique;
SELECT id, UUID_SHORT() > 0 AS uuid_short_row FROM (SELECT 1 AS id UNION ALL SELECT 2) AS probe ORDER BY id;
