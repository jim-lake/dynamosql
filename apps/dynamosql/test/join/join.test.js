const { runTests } = require('../test_sql_helper');
const path = require('node:path');

describe('Join', function () {
  runTests('join.sql', path.join(__dirname, 'join.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests('edge_cases.sql', path.join(__dirname, 'edge_cases.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests('join_using.sql', path.join(__dirname, 'join_using.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests(
    'column_resolution.sql',
    path.join(__dirname, 'column_resolution.sql'),
    {
      session: { resultObjects: true },
      nestTables: true,
      verify_field_types: true,
    }
  );
  runTests(
    'column_resolution_error.sql',
    path.join(__dirname, 'column_resolution_error.sql'),
    {
      session: { resultObjects: true },
      nestTables: true,
      allowedErrors: 'SAME_CODE',
      verify_field_types: true,
    }
  );
  runTests('lateral.sql', path.join(__dirname, 'lateral.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests('lateral_error.sql', path.join(__dirname, 'lateral_error.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    allowedErrors: 'SAME_CODE',
    verify_field_types: true,
  });
  runTests('lateral_raw.sql', path.join(__dirname, 'lateral_raw.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests('syntax.sql', path.join(__dirname, 'syntax.sql'), {
    verify_field_types: true,
  });
});
