const { runDynamoTests } = require('../test_dynamo_sql_helper');
const path = require('node:path');

describe('mvcc DDL', function () {
  runDynamoTests('mvcc_ddl.sql', path.join(__dirname, 'mvcc_ddl.sql'), {
    timeout: 60000,
    slow: true,
  });
});
