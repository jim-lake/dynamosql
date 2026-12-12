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
  runTests('join_right.sql', path.join(__dirname, 'join_right.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests(
    'join_right_raw.sql',
    path.join(__dirname, 'join_right_raw.sql'),
    { timeout: 60000, session: { resultObjects: true }, nestTables: true },
    true
  );
  runTests(
    'join_cross_straight.sql',
    path.join(__dirname, 'join_cross_straight.sql'),
    {
      session: { resultObjects: true },
      nestTables: true,
      verify_field_types: true,
    }
  );
  runTests('join_natural.sql', path.join(__dirname, 'join_natural.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests('join_union.sql', path.join(__dirname, 'join_union.sql'), {
    session: { resultObjects: true },
    verify_field_types: true,
  });
  runTests('join_forms.sql', path.join(__dirname, 'join_forms.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests('join_group.sql', path.join(__dirname, 'join_group.sql'), {
    session: { resultObjects: true },
    nestTables: true,
    verify_field_types: true,
  });
  runTests(
    'join_group_outer.sql',
    path.join(__dirname, 'join_group_outer.sql'),
    {
      session: { resultObjects: true },
      nestTables: true,
      verify_field_types: true,
    }
  );
  runTests(
    'join_group_using.sql',
    path.join(__dirname, 'join_group_using.sql'),
    {
      session: { resultObjects: true },
      nestTables: true,
      verify_field_types: true,
    }
  );
  runTests('join_odbc_oj.sql', path.join(__dirname, 'join_odbc_oj.sql'), {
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
  runTests(
    'join_on_subquery.sql',
    path.join(__dirname, 'join_on_subquery.sql'),
    {
      session: { resultObjects: true },
      nestTables: true,
      verify_field_types: true,
    }
  );
  runTests(
    'join_on_subquery_error.sql',
    path.join(__dirname, 'join_on_subquery_error.sql'),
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
