# MySQL gaps

Scenarios where DynamoSQL does not match MySQL 8.4. Each entry gives the query, the MySQL result, and the DynamoSQL result.

Matching MySQL is not a goal for illegal statements. Parse errors (`ER_PARSE_ERROR`) and other errors for invalid statements, such as `ER_CANT_REOPEN_TABLE`, are not hard requirements. Entries about those errors are kept only as reference and are not targets to fix. Valid MySQL syntax that DynamoSQL rejects, and valid queries that return different results, are gaps. Only features marked as supported in `../../SQL_GRAMMAR.md` or `../../FUNCTIONS.md` are listed here.

## Column resolution

- `SELECT extra FROM t JOIN (SELECT id, extra FROM u) s ON s.id = t.id;`, where `extra` exists only in the derived table: MySQL returns the values of `s.extra`. DynamoSQL returns `ER_BAD_FIELD_ERROR`. An unqualified column resolves through the first FROM item (`firstFrom` in `_resolveObject`), and derived tables are not searched.
- `SELECT x.j, i2 FROM (SELECT i AS j FROM s) x, t;`, where the unqualified `i2` exists only in base table `t` and the derived table comes first: MySQL returns the values of `t.i2`. DynamoSQL returns NULL for `i2`, and `CREATE TABLE ... AS SELECT` over the same query creates `i2` as a `json` column. The `JOIN` form and a qualified `t.i2` both resolve correctly.
- `SELECT s.ID FROM (SELECT id FROM t) s;` with a mismatched alias case, such as `S.NAME` for alias `s`: MySQL returns `ER_BAD_FIELD_ERROR`. DynamoSQL returns `ER_NO_SUCH_TABLE`, because table and alias lookup both fail with the table error. This is an error case for an invalid statement, so it is kept as reference only.

## Named locks

- `SELECT IS_USED_LOCK('x');` while another session holds `x`: MySQL returns that session's connection id. DynamoSQL returns the holder's session thread id, which can differ from the MySQL connection id.

## DROP DATABASE IF EXISTS

- `DROP DATABASE IF EXISTS missing_db;`, where `missing_db` does not exist: MySQL 8.4 returns success with a warning (1008). DynamoSQL returns `ER_BAD_DB_ERROR`. `drop_handler.ts` never reads `ast.prefix`, and `schema_manager.dropDatabase` throws `db_not_found` without a check for the flag.

## SHOW GRANTS FOR

- `SHOW GRANTS FOR 'nobody'@'%';`, where that account does not exist: MySQL returns `ER_NONEXISTING_GRANT`. DynamoSQL ignores the `FOR` target and returns the grants of the connected user.

## Column names of bare literals

- `SELECT 'a' FROM t WHERE 1 = 0;` and `SELECT * FROM (SELECT 1+1) x;`: MySQL names the columns `a` and `1+1`. DynamoSQL returns an empty column name, because an unaliased computed column is named from the first row it evaluates, and an empty result has no rows.
- `SELECT NULL;`: MySQL names the column `NULL`. DynamoSQL names it `null`. The value matches. The same naming applies to the first branch of `SELECT NULL UNION SELECT NULL;`.

## DATE_FORMAT %f

- `SELECT DATE_FORMAT('2020-01-02 03:04:05.5', '%f');`: MySQL returns `500000` (six-digit microseconds). DynamoSQL returns `000`. `dateFormat` in `helpers/date_format.ts` reads the fraction from a JavaScript `Date`, which has only millisecond precision and drops the stored fraction. The same applies to `FROM_UNIXTIME(ts, format)` with `%f`.

## ADDDATE with a day count

- `SELECT ADDDATE('2020-01-02', 1);` (the two-argument form, where the second argument is a day count): MySQL returns `2020-01-03`. DynamoSQL returns `ER_PARSE_ERROR`, because `adddate` is an alias of `date_add`, which requires an `INTERVAL` second argument.

## CTAS defaults through a derived table

- `CREATE TEMPORARY TABLE p AS SELECT * FROM (SELECT i, j FROM s) AS dd;`, where `s.i` is `INT NOT NULL` with no default and `s.j` is `INT NOT NULL DEFAULT 5`: MySQL creates `i` with no default and `j` with default `0`. DynamoSQL gives both columns default `0`. The derived-table column carries no record of whether the inner column had a default.
