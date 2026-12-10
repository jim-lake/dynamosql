-- Database-qualified star errors when the qualifier does not name the source
CREATE DATABASE IF NOT EXISTS qualified_star_err;
CREATE TEMPORARY TABLE qualified_star_err.orders (id INT PRIMARY KEY, a INT);
INSERT INTO qualified_star_err.orders (id, a) VALUES (1, 10);

-- Table name is aliased, so the full table name is not a valid qualifier
SELECT qualified_star_err.orders.* FROM qualified_star_err.orders o;

-- Database does not exist in the query
SELECT qualified_star_missing.orders.* FROM qualified_star_err.orders;
