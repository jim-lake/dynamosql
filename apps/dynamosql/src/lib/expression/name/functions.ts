import { getExprName } from './name_expression';

import type { FunctionRule } from './name_expression';

export const functionRules: Record<string, FunctionRule | undefined> = {
  name_const: (args) => {
    const name = args[0] as { value?: unknown } | undefined;
    return String(name?.value ?? '');
  },
  position: (args, state) =>
    `POSITION(${getExprName(args[0], state, true)} IN ${getExprName(args[1], state, true)})`,
};
