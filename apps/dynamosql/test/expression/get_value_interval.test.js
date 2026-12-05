const { runTests } = require('../test_sql_helper');
const path = require('node:path');

describe('getValueAsync interval', function () {
  runTests(
    'get_value_interval.sql',
    path.join(__dirname, 'get_value_interval.sql'),
    { verify_field_types: true }
  );
});
