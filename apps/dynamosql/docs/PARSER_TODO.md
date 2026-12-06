# Parser TODO

Mismatches between node-sql-parser (MySQL grammar) and MySQL 8.4. Each form was checked against MySQL 8.4.11.

- `SELECT a FROM t1 UNION (SELECT b FROM t2 UNION ALL SELECT c FROM t3)`: node-sql-parser parses the parenthesized right operand as a join (`join: "union"`, no alias) instead of a set operation. MySQL 8.4 accepts it. Found via `CREATE TEMPORARY TABLE ... AS` in test/ctas_types/query_shapes.sql (t_u2).
- `SELECT SUM(x) OVER (ORDER BY o ROWS 2 PRECEDING)`: node-sql-parser's TypeScript types omit `over` on `AggrFunc` and `Function`, and type `WindowSpec.window_frame_clause` as `string | null` while the parser returns an object (`{ type: 'rows', expr }` or a `BETWEEN` binary_expr with `origin` and `number` bounds such as `"2 PRECEDING"`).
- `SELECT CHAR(65 USING utf8mb4)`: node-sql-parser rejects the `USING` charset clause inside `CHAR(...)`. MySQL 8.4 accepts it. Found via the CHAR typing work (not tested).
- `SELECT CAST(1 AS SIGNED INTEGER)` and `UNSIGNED INTEGER`: node-sql-parser returns `dataType: "SIGNED INTEGER"`, with the optional `INTEGER` kept inside the type name. MySQL 8.4 accepts it as SIGNED.
- `SELECT CAST(1.5 AS DOUBLE PRECISION)`: node-sql-parser returns `dataType: "DOUBLE PRECISION"`. MySQL 8.4 accepts it as DOUBLE.
