import type { CardId } from '../../shared';
import { ALL_NODE_POSITIONS, latticeNeighbors } from './layout';

function distanceSq(a: CardId, b: CardId): number {
  const pa = ALL_NODE_POSITIONS[a]!;
  const pb = ALL_NODE_POSITIONS[b]!;
  const dx = pa[0] - pb[0];
  const dy = pa[1] - pb[1];
  const dz = pa[2] - pb[2];
  return dx * dx + dy * dy + dz * dz;
}

export function computeFloodOrder(opts: {
  readonly acceptedIds: readonly CardId[];
  readonly startId: CardId | null;
}): readonly CardId[] {
  if (opts.acceptedIds.length === 0) return [];
  const acceptedSet = new Set<CardId>(opts.acceptedIds);
  const visited = new Set<CardId>();
  const order: CardId[] = [];

  const sortedAll = [...acceptedSet].sort((a, b) => a - b);
  const seed =
    opts.startId !== null && acceptedSet.has(opts.startId)
      ? opts.startId
      : opts.startId !== null
        ? [...sortedAll].sort(
            (a, b) => distanceSq(a, opts.startId!) - distanceSq(b, opts.startId!) || a - b
          )[0]!
        : sortedAll[0]!;

  const queue: CardId[] = [seed];
  visited.add(seed);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    order.push(curr);
    const neighbors = latticeNeighbors(curr)
      .filter((n) => acceptedSet.has(n) && !visited.has(n))
      .sort((a, b) => a - b);
    for (const n of neighbors) {
      visited.add(n);
      queue.push(n);
    }
  }

  const remaining = sortedAll
    .filter((id) => !visited.has(id))
    .sort((a, b) => distanceSq(a, seed) - distanceSq(b, seed) || a - b);

  for (const id of remaining) {
    order.push(id);
  }

  return order;
}

export function floodStaggerMs(count: number): number {
  if (count <= 0) return 30;
  return Math.min(30, Math.floor(900 / count));
}
