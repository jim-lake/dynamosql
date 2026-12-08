# MySQL gaps

Scenarios where DynamoSQL does not match MySQL 8.4. Each entry gives the query, the MySQL result, and the DynamoSQL result.

Matching MySQL is not a goal for illegal statements. Parse errors (`ER_PARSE_ERROR`) and other errors for invalid statements, such as `ER_CANT_REOPEN_TABLE`, are not hard requirements. Entries about those errors are kept only as reference and are not targets to fix. Valid MySQL syntax that DynamoSQL rejects, and valid queries that return different results, are gaps. Only features marked as supported in `../../SQL_GRAMMAR.md` or `../../FUNCTIONS.md` are listed here.

## TO_DAYS and TO_SECONDS on year 0 are one day low

- Query: `SELECT TO_DAYS('0000-01-01') AS d;` and `SELECT TO_SECONDS('0000-01-01 00:00:00') AS s;`
- MySQL 8.4: `1` and `86400`.
- DynamoSQL: `0` and `0`. Dates after year 0 match MySQL.

## Fraction width of ADDTIME and SUBTIME on string input

- Query: `SELECT ADDTIME('00:00:01.5', '00:00:00.25') AS r;` and `SELECT SUBTIME('00:00:01.5', '00:00:00.25') AS r;`
- MySQL 8.4: `00:00:01.750000` and `00:00:01.250000`. Whole-second results such as `00:00:03` have no fraction.
- DynamoSQL: `00:00:01.75` and `00:00:01.25`. The value is the same, but the fraction is shorter than MySQL's six digits.

## @@last_insert_id in the same statement as LAST_INSERT_ID(expr) returns the old value

- Query: `SELECT LAST_INSERT_ID(5), @@last_insert_id;`
- MySQL 8.4: `5` for both columns.
- DynamoSQL: `5` and `0`. System variables are read when the statement compiles, so a same-statement read does not see the value that LAST_INSERT_ID(expr) sets.
