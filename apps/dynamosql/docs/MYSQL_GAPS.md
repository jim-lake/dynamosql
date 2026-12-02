# MySQL gaps

Scenarios where DynamoSQL does not match MySQL 8.4. Each entry gives the query, the MySQL result, and the DynamoSQL result.

Matching MySQL is not a goal for illegal statements. Parse errors (`ER_PARSE_ERROR`) and other errors for invalid statements, such as `ER_CANT_REOPEN_TABLE`, are not hard requirements. Entries about those errors are kept only as reference and are not targets to fix. Valid MySQL syntax that DynamoSQL rejects, and valid queries that return different results, are gaps. Only features marked as supported in `../../SQL_GRAMMAR.md` or `../../FUNCTIONS.md` are listed here.

## Column resolution

- `SELECT extra FROM t JOIN (SELECT id, extra FROM u) s ON s.id = t.id;`, where `extra` exists only in the derived table: MySQL returns the values of `s.extra`. DynamoSQL returns `ER_BAD_FIELD_ERROR`. An unqualified column resolves through the first FROM item (`firstFrom` in `_resolveObject`), and derived tables are not searched.
- `SELECT x.j, i2 FROM (SELECT i AS j FROM s) x, t;`, where the unqualified `i2` exists only in base table `t` and the derived table comes first: MySQL returns the values of `t.i2`. DynamoSQL returns NULL for `i2`, and `CREATE TABLE ... AS SELECT` over the same query creates `i2` as a `json` column. The `JOIN` form and a qualified `t.i2` both resolve correctly.
- `SELECT s.ID FROM (SELECT id FROM t) s;` with a mismatched alias case, such as `S.NAME` for alias `s`: MySQL returns `ER_BAD_FIELD_ERROR`. DynamoSQL returns `ER_NO_SUCH_TABLE`, because table and alias lookup both fail with the table error. This is an error case for an invalid statement, so it is kept as reference only.

## Column names of bare literals

- `SELECT 'a' FROM t WHERE 1 = 0;` and `SELECT * FROM (SELECT 1+1) x;`: MySQL names the columns `a` and `1+1`. DynamoSQL returns an empty column name, because an unaliased computed column is named from the first row it evaluates, and an empty result has no rows.
