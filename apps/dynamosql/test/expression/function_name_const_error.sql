SELECT NAME_CONST(NULL, 5) AS null_name;
SELECT NAME_CONST('x', 5 + 1) AS expression_value;
SELECT NAME_CONST('x') AS one_arg;
SELECT NAME_CONST('x', TRUE) AS bool_value;
