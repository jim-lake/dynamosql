# Parser TODO

Mismatches between node-sql-parser (MySQL grammar) and MySQL 8.4. Each form was checked against MySQL 8.4.11. A wrong AST type in `types/mysql.d.ts` is a parser gap.

- A join after a parenthesized group joined with `CROSS JOIN` (`FROM ta CROSS JOIN (tb JOIN tc USING (id)) JOIN td ON td.id = ta.id`) is placed in the group's `joins` array instead of the top-level `from` list, so the group's AST no longer matches `JoinGroup` (whose `joins` is always empty).
