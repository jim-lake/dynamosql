-- DROP DATABASE on a missing database must fail with ER_DB_DROP_EXISTS
DROP DATABASE drop_db_never_existed;
DROP SCHEMA drop_db_never_existed;
