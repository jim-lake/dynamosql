# MySQL gaps

Scenarios where DynamoSQL does not match MySQL 8.4. Each entry gives the query, the MySQL result, and the DynamoSQL result.

Matching MySQL is not a goal for illegal statements. Parse errors (`ER_PARSE_ERROR`) and other errors for invalid statements, such as `ER_CANT_REOPEN_TABLE`, are not hard requirements. Entries about those errors are kept only as reference and are not targets to fix. Valid MySQL syntax that DynamoSQL rejects, and valid queries that return different results, are gaps. Only features marked as supported in `../../SQL_GRAMMAR.md` or `../../FUNCTIONS.md` are listed here.

## SHOW CHARACTER SET without LIKE

- Query: `SHOW CHARACTER SET;`
- MySQL 8.4: about 40 rows, one per character set (for example `armscii8`, `ascii`, `big5`, ... `utf8mb4`).
- DynamoSQL: 2 rows (`utf8mb4`, `ascii`), because it lists only the rows in `information_schema.CHARACTER_SETS`.

## SHOW COLLATION without LIKE

- Query: `SHOW COLLATION;`
- MySQL 8.4: 286 rows, one per collation (for example `armscii8_bin`, `ascii_bin`, ... `utf8mb4_0900_as_ci`, ... `utf8mb4_bin`).
- DynamoSQL: 6 rows, because it lists only the collations in `COLLATIONS_LIST`.

## Decimal width through a derived NULL column

- Query: `CREATE TEMPORARY TABLE v AS SELECT IFNULL(d.nn, 1.5) AS c FROM (SELECT NULL AS nn) AS d;`, then `SHOW COLUMNS FROM v;` (`COALESCE(d.nn, 1.5)` and `IF(d.nn IS NULL, 1.5, d.nn)` behave the same way)
- MySQL 8.4: `c` is `decimal(31,30)`.
- DynamoSQL: `c` is `decimal(2,1)`, the width of the literal `1.5`.
- Cause: not determined. Direct `IFNULL(NULL, 1.5)` gives `decimal(2,1)` on both engines, so the difference appears only with a derived NULL column.
