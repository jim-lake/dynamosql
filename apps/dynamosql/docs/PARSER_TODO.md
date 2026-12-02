# Parser TODO

Mismatches between node-sql-parser (MySQL grammar) and MySQL 8.4. Each form was checked against MySQL 8.4.11.

- `SELECT a FROM t1 UNION (SELECT b FROM t2 UNION ALL SELECT c FROM t3)`: node-sql-parser parses the parenthesized right operand as a join (`join: "union"`, no alias) instead of a set operation. MySQL 8.4 accepts it. Found via `CREATE TEMPORARY TABLE ... AS` in test/ctas_types/query_shapes.sql (t_u2).
- `SELECT true;` / `SELECT False;`: MySQL names a bare boolean literal by its typed spelling (`true`, `False`). node-sql-parser returns `{type: "bool", value}` with no spelling, so `TRUE` and `FALSE` are the only names the engine can produce.
