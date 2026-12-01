# Parser TODO

Mismatches between node-sql-parser (MySQL grammar) and MySQL 8.4. Each form was checked against MySQL 8.4.11.

- Nested parenthesized union `(SELECT 1 UNION SELECT 2) UNION SELECT 3` fails to parse with "Expected [A-Za-z0-9_$\x80-\u{FFFF}] but ' ' found".
- Bare `LOCALTIME`, `LOCALTIMESTAMP`, and `CURRENT_USER` (no parentheses) fail to parse with "Expected ... but end of input found".
- `SUBSTRING(str FROM pos)` and `SUBSTRING(str FROM pos FOR len)` fail to parse with "Expected ... but \"F\" found".
- `expr IS [NOT] UNKNOWN` parses `UNKNOWN` as a column reference rather than the boolean literal.
