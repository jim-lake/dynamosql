-- Test database-qualified and alias-qualified star expansion
CREATE DATABASE IF NOT EXISTS qualified_star_a;
CREATE DATABASE IF NOT EXISTS qualified_star_b;
CREATE TEMPORARY TABLE qualified_star_a.orders (id INT PRIMARY KEY, a INT);
CREATE TEMPORARY TABLE qualified_star_b.orders (id INT PRIMARY KEY, b VARCHAR(5));
INSERT INTO qualified_star_a.orders (id, a) VALUES (1, 10), (2, 20);
INSERT INTO qualified_star_b.orders (id, b) VALUES (1, 'x'), (2, 'y');

-- Database-qualified star on a single table
SELECT qualified_star_a.orders.* FROM qualified_star_a.orders ORDER BY id;

-- Database-qualified star selects only the named database when table names collide
SELECT qualified_star_b.orders.* FROM qualified_star_a.orders JOIN qualified_star_b.orders ON qualified_star_a.orders.id = qualified_star_b.orders.id ORDER BY qualified_star_a.orders.id;
SELECT qualified_star_a.orders.* FROM qualified_star_a.orders JOIN qualified_star_b.orders ON qualified_star_a.orders.id = qualified_star_b.orders.id ORDER BY qualified_star_a.orders.id;

-- Database-qualified star mixed with a column from the other database
SELECT qualified_star_a.orders.*, qualified_star_b.orders.b FROM qualified_star_a.orders JOIN qualified_star_b.orders ON qualified_star_a.orders.id = qualified_star_b.orders.id ORDER BY qualified_star_a.orders.id;

-- Alias-qualified star on one side of a join
SELECT o2.* FROM qualified_star_a.orders o1 JOIN qualified_star_b.orders o2 ON o1.id = o2.id ORDER BY o2.id;
SELECT o1.* FROM qualified_star_a.orders o1 JOIN qualified_star_b.orders o2 ON o1.id = o2.id ORDER BY o1.id;

-- Table-qualified star on a joined table with a different name
SELECT u.* FROM qualified_star_a.orders t JOIN qualified_star_b.orders u ON t.id = u.id ORDER BY u.id;
