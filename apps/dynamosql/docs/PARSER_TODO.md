# Parser TODO

Mismatches between node-sql-parser (MySQL grammar) and MySQL 8.4. Each form was checked against MySQL 8.4.11.

- `SELECT a FROM t1 UNION (SELECT b FROM t2 UNION ALL SELECT c FROM t3)`: node-sql-parser parses the parenthesized right operand as a join (`join: "union"`, no alias) instead of a set operation. MySQL 8.4 accepts it. Found via `CREATE TEMPORARY TABLE ... AS` in test/ctas_types/query_shapes.sql (t_u2).
- `SELECT SUM(x) OVER (ORDER BY o ROWS 2 PRECEDING)`: node-sql-parser's TypeScript types omit `over` on `AggrFunc` and `Function`, and type `WindowSpec.window_frame_clause` as `string | null` while the parser returns an object (`{ type: 'rows', expr }` or a `BETWEEN` binary_expr with `origin` and `number` bounds such as `"2 PRECEDING"`).
- `SELECT CHAR(65 USING utf8mb4)`: node-sql-parser rejects the `USING` charset clause inside `CHAR(...)`. MySQL 8.4 accepts it. Found via the CHAR typing work (not tested).
- `SELECT CAST(1 AS SIGNED INTEGER)` and `UNSIGNED INTEGER`: node-sql-parser returns `dataType: "SIGNED INTEGER"`, with the optional `INTEGER` kept inside the type name. MySQL 8.4 accepts it as SIGNED.
- `SELECT CAST(1.5 AS DOUBLE PRECISION)`: node-sql-parser returns `dataType: "DOUBLE PRECISION"`. MySQL 8.4 accepts it as DOUBLE.
- `SELECT UTC_DATE, UTC_TIME, UTC_TIMESTAMP`: node-sql-parser fails on the bare forms without parentheses ("Expected ... but end of input found"). MySQL 8.4 accepts them.
- `SELECT EXTRACT(MICROSECOND FROM '10:11:12.5')`: node-sql-parser's MySQL grammar rejects `MICROSECOND` as an EXTRACT unit (parse error at the unit). MySQL 8.4 accepts it. Found via test/expression/function_extract.sql.
- `SELECT 1 << 2 + 1`: node-sql-parser binds `<<` tighter than `+` and returns `(1 << 2) + 1`, which gives 5. MySQL 8.4 gives `1 << (2 + 1)`, which gives 8. Found via test/expression/operator_shift.sql.
- `SELECT SUM(a && b) FROM t`: node-sql-parser rejects `&&` inside a function argument list ("Expected ... but \"&\" found"). MySQL 8.4 accepts it. Found via test/expression/operator_logical_alias.sql.
- `SELECT IF(1, 1, NULL && a)`: node-sql-parser parses the `&&` operand as a flat list of the earlier arguments (`[1, 1, NULL]`), so `IF` receives one argument. MySQL 8.4 parses it as `IF(1, 1, (NULL && a))`. Found via test/expression/operator_logical_alias.sql.
- `SELECT 'a' REGEXP NULL`: node-sql-parser rejects a NULL right operand of REGEXP ("Expected ... but end of input found"). MySQL 8.4 returns NULL. `SELECT NULL RLIKE 'a'` parses fine. Found via test/expression/operator_regexp.sql.
- `SELECT BINARY 'a'`: node-sql-parser drops the `BINARY` keyword and returns a plain string, so `BINARY 'a' = 'A'` compares as `'a' = 'A'` (1). MySQL 8.4 compares as binary and returns 0. The CAST form, `CAST('a' AS BINARY)`, parses fine. Found via FUNCTIONS.md BINARY row.
- `SELECT BINARY 123` and `SELECT BINARY NULL`: node-sql-parser rejects the `BINARY` prefix on a number or NULL (parse error). MySQL 8.4 accepts both. Found via the BINARY operator check.
- `SELECT GET_FORMAT(DATE, 'EUR')`: node-sql-parser parses the `DATE`/`TIME`/`DATETIME`/`TIMESTAMP` keyword as a `column_ref`, so the engine resolves it as a column (`ER_BAD_FIELD_ERROR`). MySQL 8.4 accepts it.
