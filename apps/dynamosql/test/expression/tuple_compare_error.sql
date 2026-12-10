-- Row constructor comparison with mismatched arity
SELECT (1, 2) = (1, 2, 3) AS tuple_arity_mismatch;
SELECT (1, 2) <> (1) AS tuple_arity_mismatch_ne;
SELECT ROW(1, 2) <=> (1, 2, 3) AS tuple_arity_mismatch_nullsafe;
