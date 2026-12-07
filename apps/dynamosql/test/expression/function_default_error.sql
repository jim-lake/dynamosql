CREATE DATABASE IF NOT EXISTS function_default_error;
DROP TEMPORARY TABLE IF EXISTS function_default_error.default_required;
CREATE TEMPORARY TABLE function_default_error.default_required (id INT PRIMARY KEY, f INT NOT NULL) ENGINE=MEMORY;
SELECT DEFAULT(f) FROM function_default_error.default_required;
DROP TEMPORARY TABLE function_default_error.default_required;
