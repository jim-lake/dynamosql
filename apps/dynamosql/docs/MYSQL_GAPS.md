# MySQL gaps

Scenarios where DynamoSQL does not match MySQL 8.4. Each entry gives the query, the MySQL result, and the DynamoSQL result.

Matching MySQL is not a goal for illegal statements. Parse errors (`ER_PARSE_ERROR`) and other errors for invalid statements, such as `ER_CANT_REOPEN_TABLE`, are not hard requirements. Entries about those errors are kept only as reference and are not targets to fix. Valid MySQL syntax that DynamoSQL rejects, and valid queries that return different results, are gaps. Only features marked as supported in `../../SQL_GRAMMAR.md` or `../../FUNCTIONS.md` are listed here.

## Decimal integer literals above BIGINT max are typed as signed

- Query: `SELECT 18446744073709551615 DIV 1 AS r;` (also `+ 0` and `* 1`).
- MySQL 8.4: `18446744073709551615`, typed `BIGINT` unsigned.
- DynamoSQL: `ER_DATA_OUT_OF_RANGE` ("DOUBLE value is out of range"). The literal type is signed BIGINT, so the result is range-checked against the signed bounds.

## Default time zone name

- Query: `SELECT @@time_zone AS r` on a new session with no `SET time_zone`.
- MySQL 8.4: `+00:00` (VARCHAR).
- DynamoSQL: `UTC`.

## CHARSET and COLLATION on derived-table columns

- Query: `SELECT CHARSET(t.s) AS c FROM (SELECT 'abc' AS s) t;` (also `COLLATION(t.s)`).
- MySQL 8.4: `utf8mb4` for CHARSET and `utf8mb4_general_ci` for COLLATION.
- DynamoSQL: `binary` and `binary`.

## SUM over TRUNCATE on DECIMAL input loses the scale

- Query: `SELECT SUM(TRUNCATE(12.345, 1)) AS s;`
- MySQL 8.4: `12.3`.
- DynamoSQL: `12`. `TRUNCATE(12.345, 1)` alone returns `12.3`, so the value is right. The typing rule for `TRUNCATE` returns DECIMAL without a scale, and `SUM` then uses a scale of 0.

## TO_DAYS and TO_SECONDS on year 0 are one day low

- Query: `SELECT TO_DAYS('0000-01-01') AS d;` and `SELECT TO_SECONDS('0000-01-01 00:00:00') AS s;`
- MySQL 8.4: `1` and `86400`.
- DynamoSQL: `0` and `0`. Dates after year 0 match MySQL.

## Fractional seconds in TIME and DATETIME results

- Query: `SELECT TIMEDIFF('2000-01-01 00:00:00.5', '2000-01-01 00:00:00') AS r;` and `SELECT TIMESTAMP('2003-12-31 12:00:00.5') AS r;`
- MySQL 8.4: `00:00:00.5` and `2003-12-31 12:00:00.5`. The text shows the fraction at the width of the input.
- DynamoSQL: `00:00:00.500000` and `2003-12-31 12:00:00.500000`. The value is the same, but the display always has six fraction digits.

## Fraction width of ADDTIME and SUBTIME on string input

- Query: `SELECT ADDTIME('00:00:01.5', '00:00:00.25') AS r;` and `SELECT SUBTIME('00:00:01.5', '00:00:00.25') AS r;`
- MySQL 8.4: `00:00:01.750000` and `00:00:01.250000`. Whole-second results such as `00:00:03` have no fraction.
- DynamoSQL: `00:00:01.75` and `00:00:01.25`. The value is the same, but the fraction is shorter than MySQL's six digits.

## Negative zero TIME values

- Query: `SELECT CAST('-00:00:00' AS TIME) AS r;` and `SELECT TIME_FORMAT('-00:00:00', '%H') AS r;`
- MySQL 8.4: `-00:00:00` and `-00`. MySQL keeps the sign on a zero TIME.
- DynamoSQL: `00:00:00` and `00`. The TIME value has no sign when it is zero.

## LONGTEXT results inside IF and MAX report the wrong field type

- Query: `SELECT IF(1, REGEXP_REPLACE('abc', 'b', 'x'), 'q') AS r;` and `SELECT MAX(REGEXP_REPLACE(s, 'a', 'b')) AS r FROM t;` (also `IF(1, JSON_PRETTY('[1]'), 'q')`).
- MySQL 8.4: field type `LONG_BLOB`.
- DynamoSQL: `VAR_STRING` for `IF` and `BLOB` for `MAX`. The values match.

## Regular expressions use JavaScript RegExp syntax, not ICU

- Query: `SELECT REGEXP_LIKE('abc', '[[:alpha:]]+') AS r;`
- MySQL 8.4: `1`.
- DynamoSQL: `ER_REGEXP_RULE_SYNTAX`. Common syntax (anchors, ranges, `\d`, quantifiers, groups, alternation) matches. POSIX classes and other ICU-only syntax do not.

## @@last_insert_id in the same statement as LAST_INSERT_ID(expr) returns the old value

- Query: `SELECT LAST_INSERT_ID(5), @@last_insert_id;`
- MySQL 8.4: `5` for both columns.
- DynamoSQL: `5` and `0`. System variables are read when the statement compiles, so a same-statement read does not see the value that LAST_INSERT_ID(expr) sets.
