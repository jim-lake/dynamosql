const { runTests } = require('../test_sql_helper');
const path = require('node:path');

describe('getValueAsync phase 1', function () {
  runTests(
    'get_value_phase1.sql',
    path.join(__dirname, 'get_value_phase1.sql'),
    { verify_field_types: true }
  );
  runTests(
    'get_value_phase1_error.sql',
    path.join(__dirname, 'get_value_phase1_error.sql'),
    { allowedErrors: 'SAME_CODE', verify_field_types: true }
  );
});
