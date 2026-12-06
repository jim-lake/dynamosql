import { compareKeyValues, evaluateKeys, keyString } from './stage_keys';

import type {
  EvaluationState,
  FrameBound,
  WindowRegistration,
} from '../expression';
import type { SourceRow } from '../handler_types';

interface PartitionEntry {
  row: SourceRow;
  orderValues: unknown[];
}

export interface WindowStageParams {
  iter: AsyncIterable<SourceRow[]>;
  windows: WindowRegistration[];
  state: EvaluationState;
}
export async function* windowStage(
  params: WindowStageParams
): AsyncIterable<SourceRow[]> {
  const { iter, windows, state } = params;
  const rows: SourceRow[] = [];
  for await (const batch of iter) {
    for (const row of batch) {
      rows.push(row);
    }
  }
  const passes = new Map<string, WindowRegistration[]>();
  for (const registration of windows) {
    const pass = passes.get(registration.passKey) ?? [];
    pass.push(registration);
    passes.set(registration.passKey, pass);
  }
  for (const registrations of passes.values()) {
    const [lead] = registrations;
    if (!lead) {
      continue;
    }
    const { partitionKeys, orderKeys } = lead;
    const partitions = new Map<string, PartitionEntry[]>();
    for (const row of rows) {
      const partitionValues = evaluateKeys(partitionKeys, state, row);
      const key = keyString(
        partitionValues instanceof Promise
          ? await partitionValues
          : partitionValues,
        partitionKeys
      );
      const orderResult = evaluateKeys(orderKeys, state, row);
      const orderValues =
        orderResult instanceof Promise ? await orderResult : orderResult;
      const entries = partitions.get(key) ?? [];
      entries.push({ row, orderValues });
      partitions.set(key, entries);
    }
    for (const entries of partitions.values()) {
      entries.sort((a, b) => {
        for (const [index, key] of orderKeys.entries()) {
          const result = compareKeyValues(
            a.orderValues[index],
            b.orderValues[index],
            key.collation
          );
          if (result !== 0) {
            return key.descending ? -result : result;
          }
        }
        return 0;
      });
      const peers: { start: number; end: number; group: number }[] = [];
      let start = 0;
      let group = -1;
      for (const [index, entry] of entries.entries()) {
        const previous = entries[index - 1];
        if (
          !previous ||
          !orderKeys.every(
            (key, keyIndex) =>
              compareKeyValues(
                previous.orderValues[keyIndex],
                entry.orderValues[keyIndex],
                key.collation
              ) === 0
          )
        ) {
          start = index;
          group++;
        }
        peers.push({ start, end: index, group });
        for (let back = index - 1; back >= start; back--) {
          const peer = peers[back];
          if (peer) {
            peer.end = index;
          }
        }
      }
      for (const registration of registrations) {
        const { frame, slot, add } = registration;
        const accumulator = registration.create(state);
        const count = entries.length;
        function bound(
          value: FrameBound,
          index: number,
          peer: { start: number; end: number },
          isStart: boolean
        ): number {
          switch (value) {
            case 'unbounded':
              return isStart ? 0 : count - 1;
            case 'peer_group_start':
              return peer.start;
            case 'peer_group_end':
              return peer.end;
            case 'before_peer_group':
              return peer.start - 1;
            default:
              return index + value;
          }
        }
        let first = 0;
        let next = 0;
        for (const [index, entry] of entries.entries()) {
          const peer = peers[index] ?? { start: index, end: index, group: 0 };
          const lo = Math.min(
            Math.max(bound(frame.start, index, peer, true), 0),
            count
          );
          const hi = Math.min(
            Math.max(bound(frame.end, index, peer, false), -1),
            count - 1
          );
          while (first < Math.min(lo, next)) {
            const leaving = entries[first];
            if (leaving) {
              accumulator.remove(state, leaving.row);
            }
            first++;
          }
          if (first < lo) {
            first = lo;
            next = lo;
          }
          while (next <= hi) {
            const entering = entries[next];
            if (entering) {
              const added = add(accumulator, state, entering.row);
              if (added instanceof Promise) {
                await added;
              }
            }
            next++;
          }
          entry.row.windowValues ??= [];
          entry.row.windowValues[slot] = accumulator.result(state, entry.row, {
            index,
            count,
            peerStart: peer.start,
            peerEnd: peer.end,
            peerGroup: peer.group,
          });
        }
      }
    }
  }
  yield rows;
}
