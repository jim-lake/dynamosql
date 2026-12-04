SET collation_connection = 'utf8mb4_0900_ai_ci';
SET @c = 'a' COLLATE utf8mb4_bin;
SET @g = 'a' COLLATE utf8mb4_general_ci;
SELECT CONCAT(@c, @g) AS result;
SELECT @c = @g AS result;
