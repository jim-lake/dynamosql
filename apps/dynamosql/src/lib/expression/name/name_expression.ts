import { getFunctionName } from '../../helpers/ast_helper';

import type { EvaluationState } from '../evaluate';
import type { FunctionName } from 'node-sql-parser/build/mysql';

interface ValueNode {
  value?: unknown;
}

interface OperatorNode {
  operator: string;
  left?: unknown;
  right?: unknown;
  expr?: unknown;
}

interface CallArgs {
  expr?: unknown;
  distinct?: string | null;
  value?: unknown[];
}

interface CallNode {
  name: string | FunctionName;
  args?: CallArgs | null;
  over?: unknown;
}

interface CaseArm {
  cond?: unknown;
  result?: unknown;
}

interface CaseNode {
  expr?: unknown;
  args: CaseArm[];
}

interface VarNode {
  name: string;
  members: string[];
  prefix: string;
}

interface CastNode {
  expr: unknown;
  target: { dataType: string }[] | { dataType: string };
}

interface IntervalNode {
  expr: unknown;
  unit: string;
}

export function getExprName(expr: unknown, state: EvaluationState): string {
  const node = expr as { type?: string };
  switch (node.type) {
    case 'number':
    case 'bigint':
      return String((expr as ValueNode).value);
    case 'single_quote_string':
      return `'${(expr as ValueNode).value}'`;
    case 'double_quote_string':
      return `"${(expr as ValueNode).value}"`;
    case 'null':
      return 'NULL';
    case 'bool':
      return (expr as ValueNode).value ? 'TRUE' : 'FALSE';
    case 'hex_string':
    case 'full_hex_string':
      return `x'${(expr as ValueNode).value}'`;
    case 'star':
      return '*';
    case 'column_ref':
      return String((expr as { column: unknown }).column);
    case 'var': {
      const { prefix, name, members } = expr as VarNode;
      return prefix + [name, ...members].join('.');
    }
    case 'assign': {
      const { left, right } = expr as { left: unknown; right: unknown };
      return `${getExprName(left, state)} := ${getExprName(right, state)}`;
    }
    case 'binary_expr': {
      const { operator, left, right } = expr as OperatorNode;
      const leftName = getExprName(left, state);
      return `${leftName} ${operator} ${getExprName(right, state)}`;
    }
    case 'unary_expr': {
      const { operator, expr: child } = expr as OperatorNode;
      return `${operator} ${getExprName(child, state)}`;
    }
    case 'cast': {
      const { expr: child, target } = expr as CastNode;
      const dataType = Array.isArray(target)
        ? target[0]?.dataType
        : target.dataType;
      return `CAST(${getExprName(child, state)} AS ${dataType})`;
    }
    case 'interval': {
      const { expr: child, unit } = expr as IntervalNode;
      return `INTERVAL ${getExprName(child, state)} ${unit}`;
    }
    case 'case': {
      const { expr: subject, args } = expr as CaseNode;
      const parts = [subject, ...args.flatMap((arm) => [arm.cond, arm.result])];
      const names = parts
        .filter(Boolean)
        .map((part) => getExprName(part, state));
      return `CASE(${names.join(', ')})`;
    }
    case 'expr_list':
      return ((expr as ValueNode).value as unknown[])
        .map((item) => getExprName(item, state))
        .join(', ');
    case 'function':
    case 'aggr_func': {
      const call = expr as CallNode;
      const args = call.args;
      const argNames = args
        ? (args.value ?? [args.expr]).map((arg) => getExprName(arg, state))
        : undefined;
      const distinct = args?.distinct ? 'DISTINCT ' : '';
      const argList = argNames ? `(${distinct}${argNames.join(', ')})` : '';
      const overSuffix = call.over ? ' OVER ()' : '';
      return `${getFunctionName(call.name)}${argList}${overSuffix}`;
    }
    default:
      return '';
  }
}
