import type { CardId } from '../cards';
import { acceptsCard, type Mask } from '../mask';
import type { Tier } from '../rule';
import { enumerateRules } from './enumerate';

export type ConfirmOnlyOutcome = {
  readonly identified: boolean;
  readonly steps: number;
  readonly firstCounterexampleAt: number | null;
  readonly remainingCandidates: number;
};

export function confirmOnlyOutcome(opts: {
  readonly starterIds: readonly [CardId, CardId, CardId];
  readonly decoyMask: Mask;
  readonly targetMask: Mask;
  readonly tier: Tier;
  readonly candidateMasks?: readonly Mask[];
  readonly maxExperiments?: number;
}): ConfirmOnlyOutcome {
  const maxExperiments = opts.maxExperiments ?? 8;
  const baseMasks =
    opts.candidateMasks ??
    enumerateRules(opts.tier, { excludeSimplerTiers: false }).map(
      (r) => r.mask
    );

  let pool = baseMasks.filter((m) =>
    opts.starterIds.every((id) => acceptsCard(m, id))
  );
  const tested = new Set<CardId>(opts.starterIds);
  let firstCounterexampleAt: number | null = null;
  let steps = 0;

  while (steps < maxExperiments && pool.length > 1) {
    let bestCard: CardId | null = null;
    let bestWorstBranch = Number.POSITIVE_INFINITY;

    for (let id = 0; id < 48; id++) {
      if (tested.has(id)) continue;
      if (!acceptsCard(opts.decoyMask, id)) continue;

      let yesCount = 0;
      for (const mask of pool) {
        if (acceptsCard(mask, id)) yesCount++;
      }
      const noCount = pool.length - yesCount;
      const worstBranch = Math.max(yesCount, noCount);
      if (worstBranch < bestWorstBranch) {
        bestWorstBranch = worstBranch;
        bestCard = id;
      }
    }

    if (bestCard === null) {
      break;
    }

    tested.add(bestCard);
    steps++;

    const actual = acceptsCard(opts.targetMask, bestCard);
    if (!actual && firstCounterexampleAt === null) {
      firstCounterexampleAt = steps;
    }

    pool = pool.filter((m) => acceptsCard(m, bestCard) === actual);
  }

  return {
    identified: pool.length === 1,
    steps,
    firstCounterexampleAt,
    remainingCandidates: pool.length,
  };
}
