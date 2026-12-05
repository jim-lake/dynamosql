import { evaluateKeys, keyString } from './stage_keys';

import type {
  Accumulator,
  AggregateRegistration,
  EvaluationState,
} from '../expression';
import type { SourceRow } from '../handler_types';
import type { StageKey } from './stage_keys';

export function containsNode(
  node: unknown,
  match: (node: unknown) => boolean
): boolean {
  if (typeof node !== 'object' || node === null) {
    return false;
  }
  if (Array.isArray(node)) {
    return node.some((child) => containsNode(child, match));
  }
  if (match(node)) {
    return true;
  }
  if ('type' in node && node.type === 'select') {
    return false;
  }
  return Object.values(node).some((child) => containsNode(child, match));
}

export interface GroupStageParams {
  iter: AsyncIterable<SourceRow[]>;
  aggregates: AggregateRegistration[];
  keys: StageKey[];
  state: EvaluationState;
}
export async function* groupStage(
  params: GroupStageParams
): AsyncIterable<SourceRow[]> {
  const { iter, aggregates, keys, state } = params;
  const groups = new Map<
    string,
    { row: SourceRow; accumulators: Accumulator[] }
  >();
  function createGroup(row: SourceRow) {
    return {
      row,
      accumulators: aggregates.map((aggregate) => aggregate.create(state)),
    };
  }
  for await (const batch of iter) {
    for (const row of batch) {
      const keyValues = evaluateKeys(keys, state, row);
      const key = keyString(
        keyValues instanceof Promise ? await keyValues : keyValues,
        keys
      );
      let group = groups.get(key);
      if (!group) {
        group = createGroup(row);
        groups.set(key, group);
      }
      for (const [index, accumulator] of group.accumulators.entries()) {
        const added = aggregates[index]?.add(accumulator, state, row);
        if (added instanceof Promise) {
          await added;
        }
      }
    }
  }
  if (keys.length === 0 && groups.size === 0) {
    groups.set(
      '',
      createGroup({ source: new Map(), group: null, result: null })
    );
  }
  const output: SourceRow[] = [];
  for (const { row, accumulators } of groups.values()) {
    row.aggValues = accumulators.map((accumulator) =>
      accumulator.result(state, row)
    );
    output.push(row);
  }
  yield output;
}
