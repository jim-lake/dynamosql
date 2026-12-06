import { getExprMysqlType } from './mysql_type_expression';

import type { FunctionRule } from './functions';

export const ValuesRules: Record<string, FunctionRule> = {
  values: (args, state) => getExprMysqlType(args[0], state),
};
