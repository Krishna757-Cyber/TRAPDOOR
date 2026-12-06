import type { CardId } from '../cards';
import { acceptsCard, type Mask } from '../mask';
import type { Tier } from '../rule';
import { enumerateRules } from './enumerate';

export type GreedySolveResult = {
  readonly solved: boolean;
  readonly steps: number;
  readonly chosenCards: readonly CardId[];
  readonly remainingCandidates: number;
};

export function solveGreedy(opts: {
  readonly starterIds: readonly [CardId, CardId, CardId];
  readonly targetMask: Mask;
  readonly tier: Tier;
  readonly candidateMasks?: readonly Mask[];
  readonly maxSteps?: number;
}): GreedySolveResult {
  const maxSteps = opts.maxSteps ?? (opts.tier === 5 ? 7 : 6);
  const baseMasks =
    opts.candidateMasks ??
    enumerateRules(opts.tier, { excludeSimplerTiers: false }).map(
      (r) => r.mask
    );

  let pool = baseMasks.filter((m) =>
    opts.starterIds.every((id) => acceptsCard(m, id))
  );
  if (!pool.includes(opts.targetMask)) {
    return {
      solved: false,
      steps: 0,
      chosenCards: [],
      remainingCandidates: pool.length,
    };
  }

  const tested = new Set<CardId>(opts.starterIds);
  const chosenCards: CardId[] = [];

  for (let step = 0; step < maxSteps; step++) {
    if (pool.length === 1) {
      return {
        solved: true,
        steps: step,
        chosenCards,
        remainingCandidates: 1,
      };
    }

    let bestCard: CardId | null = null;
    let bestWorstBranch = Number.POSITIVE_INFINITY;

    for (let id = 0; id < 48; id++) {
      if (tested.has(id)) continue;
      let yesCount = 0;
      for (const mask of pool) {
        if (acceptsCard(mask, id)) yesCount++;
      }
      const noCount = pool.length - yesCount;
      if (yesCount === 0 || noCount === 0) continue;
      const worstBranch = Math.max(yesCount, noCount);
      if (worstBranch < bestWorstBranch) {
        bestWorstBranch = worstBranch;
        bestCard = id;
      }
    }

    if (bestCard === null) {
      return {
        solved: false,
        steps: chosenCards.length,
        chosenCards,
        remainingCandidates: pool.length,
      };
    }

    tested.add(bestCard);
    chosenCards.push(bestCard);
    const actual = acceptsCard(opts.targetMask, bestCard);
    pool = pool.filter((m) => acceptsCard(m, bestCard) === actual);

    if (pool.length === 1) {
      return {
        solved: true,
        steps: chosenCards.length,
        chosenCards,
        remainingCandidates: 1,
      };
    }
  }

  return {
    solved: pool.length === 1,
    steps: chosenCards.length,
    chosenCards,
    remainingCandidates: pool.length,
  };
}
