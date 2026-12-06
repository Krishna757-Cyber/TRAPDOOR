import { atomId, atomFromId, evalAtom } from './atoms';
import { cardOf, type CardId } from './cards';
import { acceptsCard, maskOf, type Mask } from './mask';
import type { Tier } from './rule';
import type {
  ExperimentRecord,
  ReasoningProfile,
  ScoreBreakdown,
} from './types';

export type ScoreInput = {
  readonly solved: boolean;
  readonly experiments: readonly ExperimentRecord[];
  readonly attemptsUsed: number;
  readonly maxExperiments?: number;
};

export function scorePlayer(input: ScoreInput): ScoreBreakdown {
  const maxExperiments = input.maxExperiments ?? 8;
  const experimentsUsed = input.experiments.length;
  const brokeGuess = input.experiments.some((e) => e.counterexample) ? 15 : 0;
  const solve = input.solved ? 100 : 0;
  const unused = input.solved
    ? Math.max(0, maxExperiments - experimentsUsed) * 2
    : 0;
  const firstTry = input.solved && input.attemptsUsed === 1 ? 10 : 0;
  const completion = 5;
  const total = solve + brokeGuess + unused + firstTry + completion;

  return {
    total,
    solve,
    brokeGuess,
    unused,
    firstTry,
    completion,
  };
}

export function encodeLeaderboardScore(opts: {
  readonly solved: boolean;
  readonly totalScore: number;
  readonly experimentsUsed: number;
  readonly finishMinuteOfDay: number;
}): number {
  const s = opts.solved ? 1 : 0;
  const clampedTotal = Math.max(0, Math.min(999, Math.floor(opts.totalScore)));
  const unused = Math.max(0, Math.min(8, 8 - opts.experimentsUsed));
  const clampedMin = Math.max(
    0,
    Math.min(1439, Math.floor(opts.finishMinuteOfDay))
  );
  return (
    s * 1_000_000_000 +
    clampedTotal * 1_000_000 +
    unused * 10_000 +
    (9999 - clampedMin)
  );
}

export function countInformativeTests(opts: {
  readonly starterIds: readonly [CardId, CardId, CardId];
  readonly experiments: readonly ExperimentRecord[];
  readonly candidateMasks: readonly Mask[];
}): number {
  let pool = opts.candidateMasks.filter((m) =>
    opts.starterIds.every((id) => acceptsCard(m, id))
  );
  let informative = 0;

  for (const exp of opts.experiments) {
    const expectedAccept = exp.verdict === 'accept';
    const nextPool = pool.filter(
      (m) => acceptsCard(m, exp.cardId) === expectedAccept
    );
    if (nextPool.length < pool.length) {
      informative++;
    }
    pool = nextPool;
  }

  return informative;
}

export function reasoningProfile(opts: {
  readonly lockedGuess: string | null;
  readonly starterIds: readonly [CardId, CardId, CardId];
  readonly experiments: readonly ExperimentRecord[];
  readonly candidateMasks: readonly Mask[];
  readonly tier?: Tier;
}): ReasoningProfile {
  const lockedAtom = opts.lockedGuess ? atomFromId(opts.lockedGuess) : null;
  let positiveMatches = 0;
  if (lockedAtom) {
    for (const exp of opts.experiments) {
      if (evalAtom(lockedAtom, cardOf(exp.cardId))) {
        positiveMatches++;
      }
    }
  }

  const positiveTestRatio =
    lockedAtom && opts.experiments.length > 0
      ? Number((positiveMatches / opts.experiments.length).toFixed(4))
      : 0;

  const counterexampleFound = opts.experiments.some((e) => e.counterexample);
  const surprises = opts.experiments.filter((e) => e.surprise).length;
  const informativeTests = countInformativeTests({
    starterIds: opts.starterIds,
    experiments: opts.experiments,
    candidateMasks: opts.candidateMasks,
  });

  return {
    positiveTestRatio,
    counterexampleFound,
    informativeTests,
    surprises,
  };
}

export function doesExperimentBreakGuess(
  lockedGuess: string | null,
  cardId: CardId,
  verdict: 'accept' | 'reject'
): boolean {
  if (!lockedGuess) return false;
  const atom = atomFromId(lockedGuess);
  if (!atom) return false;
  const guessAccepts = evalAtom(atom, cardOf(cardId));
  const actualAccepts = verdict === 'accept';
  return guessAccepts !== actualAccepts;
}

export function isGuessOptionId(
  optionId: string,
  validOptions: readonly string[]
): boolean {
  if (optionId === 'else' || optionId === 'none') return true;
  if (!validOptions.includes(optionId)) return false;
  return atomFromId(optionId) !== null;
}

export function atomIds(atoms: readonly import('./atoms').Atom[]): string[] {
  return atoms.map((a) => atomId(a));
}

export function uniqueMasksOfRules(
  rules: readonly import('./rule').Rule[]
): Mask[] {
  const set = new Set<Mask>();
  for (const r of rules) {
    set.add(maskOf(r));
  }
  return [...set];
}

export function formatShareCommentText(opts: {
  readonly dayNumber: number;
  readonly weekday: string;
  readonly solved: boolean;
  readonly score: number;
  readonly firstGuessBroken: boolean;
  readonly experiments: readonly Pick<ExperimentRecord, 'verdict'>[];
}): string {
  const num = String(opts.dayNumber).padStart(3, '0');
  const statusLine = opts.solved
    ? `Solved in ${opts.experiments.length}/8${
        opts.firstGuessBroken ? ' · broke my first guess' : ''
      } (${opts.score} pts)`
    : `Machine jammed (${opts.experiments.length}/8)`;
  const trace =
    opts.experiments.length > 0
      ? opts.experiments
          .map((e) => (e.verdict === 'accept' ? '🟨' : '⬛'))
          .join('')
      : '⬛';
  return `**TRAPDOOR #${num}** · ${opts.weekday}\n\n${statusLine}\n\n${trace}\n\n*No rule, no spoilers.*`;
}
