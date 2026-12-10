-- SELECT ... INTO @var
CREATE DATABASE IF NOT EXISTS select_into_db;
CREATE TEMPORARY TABLE select_into_db.t (id INT PRIMARY KEY, a INT, b VARCHAR(10));
INSERT INTO select_into_db.t VALUES (1, 10, 'x'), (2, 20, 'y');

SET @n = 'before';
SELECT COUNT(*) INTO @n FROM select_into_db.t;
SELECT @n AS count_into;

SELECT a, b INTO @x, @y FROM select_into_db.t WHERE id = 1;
SELECT @x AS x, @y AS y;

SET @x = 'keep', @y = 'keep_too';
SELECT a, b INTO @x, @y FROM select_into_db.t WHERE id = 99;
SELECT @x AS x_after_zero_rows, @y AS y_after_zero_rows;

SELECT a INTO @single FROM select_into_db.t WHERE id = 2;
SELECT @single AS single;

SELECT a + 1 INTO @plus FROM select_into_db.t WHERE id = 2;
SELECT @plus AS plus;

SELECT 'text' INTO @s;
SELECT @s AS literal_text;
