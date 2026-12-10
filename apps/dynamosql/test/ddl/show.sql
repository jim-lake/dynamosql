-- Cleanup any leftover tables from failed tests
USE _dynamodb;
DROP TABLE IF EXISTS alter_error_test;
DROP TABLE IF EXISTS alter_error_test2;
DROP TABLE IF EXISTS test_unknown_engine;
DROP TABLE IF EXISTS test_memory_in_dynamodb;
DROP TABLE IF EXISTS test_dup_pk;

-- Test the fixture tables with database context
SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('foo', 'bar', 'other', 'otherother', 'empty') ORDER BY TABLE_NAME;
SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = '_dynamodb' AND TABLE_NAME IN ('foo', 'bar', 'other', 'otherother', 'empty') ORDER BY TABLE_NAME;

-- SHOW TABLES on a database that holds only memory tables
DROP DATABASE IF EXISTS show_tables_mem;
CREATE DATABASE show_tables_mem;
USE show_tables_mem;
SHOW TABLES;
CREATE TABLE beta (id INT PRIMARY KEY) ENGINE=MEMORY;
CREATE TABLE alpha (id INT PRIMARY KEY, v VARCHAR(10)) ENGINE=MEMORY;
SHOW TABLES;
SHOW TABLES FROM show_tables_mem;
USE _dynamodb;
SHOW TABLES FROM show_tables_mem;
DROP TABLE show_tables_mem.beta;
SHOW TABLES FROM show_tables_mem;
DROP DATABASE show_tables_mem;
