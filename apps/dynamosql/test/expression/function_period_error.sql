-- PERIOD_ADD and PERIOD_DIFF errors
SELECT PERIOD_ADD(0, 1) AS period_add_zero;
SELECT PERIOD_ADD(200813, 1) AS period_add_bad_month;
SELECT PERIOD_DIFF(200813, 200801) AS period_diff_bad_month;
SELECT PERIOD_DIFF(200801, 0) AS period_diff_zero;
