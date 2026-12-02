import { getExprName } from './name_expression';

import type { FunctionRule } from './name_expression';

export const functionRules: Record<string, FunctionRule | undefined> = {
  position: (args, state) =>
    `POSITION(${getExprName(args[0], state, true)} IN ${getExprName(args[1], state, true)})`,
};
