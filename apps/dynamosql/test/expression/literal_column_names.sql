-- Unaliased NULL literals are named NULL, whatever the case of the source text
SELECT NULL;
SELECT null;
SELECT Null;
SELECT NULL UNION SELECT NULL;
SELECT NULL UNION SELECT 1;
SELECT NULL AS n, null;
