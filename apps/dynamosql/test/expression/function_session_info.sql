-- Bare CURRENT_USER keyword returns user@host; compare values by shape, since the user differs per server
SELECT CURRENT_USER LIKE '%@%' AS bare_user_test;
SELECT CURRENT_USER IS NOT NULL AS bare_user_not_null;
SELECT LENGTH(CURRENT_USER) > 0 AS bare_user_length;

SELECT CURRENT_ROLE() AS current_role_value;
SELECT COLLATION(CURRENT_ROLE()) AS current_role_collation;
SELECT LENGTH(CURRENT_ROLE()) AS current_role_length;
SELECT CURRENT_ROLE() = 'NONE' AS current_role_is_none;
