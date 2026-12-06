import { ALL_ATOMS, atomId, evalAtom, type Atom } from '../atoms';
import {
  attributeDifferenceCount,
  cardOf,
  type CardId,
} from '../cards';
import {
  acceptsCard,
  maskOf,
  maskOfAtom,
  popcountMask,
  sameRule,
  ALL_SINGLE_ATOM_MASKS,
  type Mask,
} from '../mask';
import { atomRule, type Rule, type Tier, type TrapKind } from '../rule';
import { atomToHypothesisLabel, ruleToText } from '../text';
import { confirmOnlyOutcome } from './confirm-only';
import { buildEditorial } from './editorial';
import { enumerateCandidateMasksUpToTier, enumerateRules } from './enumerate';
import { solveGreedy } from './solver';
import type { Puzzle } from '../types';

export type ValidationResult = {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly parSteps: number;
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function hashPuzzleChipKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hypothesisOptionsForStarters(
  starterIds: readonly [CardId, CardId, CardId],
  targetMask: Mask,
  opts?: {
    readonly tier?: Tier;
    readonly puzzleId?: string;
    readonly decoyMask?: Mask;
  }
): Atom[] {
  const includeTarget = opts?.tier === 1;
  const seenMasks = new Set<Mask>();
  const result: Atom[] = [];

  for (const atom of ALL_ATOMS) {
    const m = maskOfAtom(atom);
    if (!includeTarget && m === targetMask) continue;
    if (seenMasks.has(m)) continue;
    if (starterIds.every((id) => evalAtom(atom, cardOf(id)))) {
      seenMasks.add(m);
      result.push(atom);
    }
  }

  if (includeTarget) {
    let picked = result;
    if (picked.length > 4) {
      const must = picked.filter((a) => {
        const m = maskOfAtom(a);
        return m === targetMask || m === opts?.decoyMask;
      });
      const rest = picked.filter((a) => !must.includes(a));
      picked = [...must, ...rest].slice(0, 4);
    }
    const seedKey = opts?.puzzleId ?? '';
    return [...picked].sort((a, b) => {
      const ha = hashPuzzleChipKey(`${seedKey}:${atomId(a)}`);
      const hb = hashPuzzleChipKey(`${seedKey}:${atomId(b)}`);
      return ha !== hb ? ha - hb : atomId(a).localeCompare(atomId(b));
    });
  }

  return result.slice(0, 4);
}

function starterPairwiseMinDiff(
  starters: readonly [CardId, CardId, CardId]
): { readonly minDiff: number; readonly sumDiff: number } {
  const d01 = attributeDifferenceCount(starters[0], starters[1]);
  const d12 = attributeDifferenceCount(starters[1], starters[2]);
  const d02 = attributeDifferenceCount(starters[0], starters[2]);
  return {
    minDiff: Math.min(d01, d12, d02),
    sumDiff: d01 + d12 + d02,
  };
}

function isStarterDiversityValid(
  tier: Tier,
  starters: readonly [CardId, CardId, CardId],
  targetRule?: Rule
): boolean {
  const { minDiff, sumDiff } = starterPairwiseMinDiff(starters);
  if (tier === 2) {
    // Mathematically, an 8-card Tier-2 rule fixes one attribute and restricts qty to 2 values,
    // so by pigeonhole at least one pair shares 2 attributes (minDiff === 1, sumDiff === 5).
    return minDiff >= 1 && sumDiff >= 5;
  }
  if (
    tier === 1 &&
    targetRule?.op === 'atom' &&
    targetRule.atom.kind !== 'qty'
  ) {
    // Same pigeonhole bound applies when target fixes shape/colour and decoy fixes another single atom.
    return minDiff >= 1 && sumDiff >= 5;
  }
  return minDiff >= 2;
}

function solverPoolForTier(tier: Tier): Mask[] {
  const masks = new Set<Mask>(ALL_SINGLE_ATOM_MASKS);
  for (const m of enumerateCandidateMasksUpToTier(tier)) {
    masks.add(m);
  }
  return [...masks];
}

export function validatePuzzle(puzzle: Puzzle): ValidationResult {
  const errors: string[] = [];
  const targetMask = maskOf(puzzle.rule);
  const acceptCount = popcountMask(targetMask);

  if (acceptCount < 8 || acceptCount > 28) {
    errors.push(`Accepted count ${acceptCount} outside [8, 28].`);
  }
  if (puzzle.tier > 1 && ALL_SINGLE_ATOM_MASKS.has(targetMask)) {
    errors.push(`Tier ${puzzle.tier} rule equals a single atom.`);
  }

  const starterSet = new Set(puzzle.starterIds);
  if (starterSet.size !== 3) {
    errors.push('Starter IDs must be 3 distinct cards.');
  }
  for (const id of puzzle.starterIds) {
    if (!acceptsCard(targetMask, id)) {
      errors.push(`Starter ${id} is not accepted by target rule.`);
    }
  }
  if (!isStarterDiversityValid(puzzle.tier, puzzle.starterIds, puzzle.rule)) {
    errors.push('Starter pairwise attribute diversity check failed.');
  }

  if (puzzle.decoys.length === 0) {
    errors.push('Puzzle must specify at least one decoy rule.');
  }
  if (puzzle.trapKind === 'double' && puzzle.decoys.length < 2) {
    errors.push('Double-decoy puzzle must specify at least two decoy rules.');
  }

  for (const decoy of puzzle.decoys) {
    if (sameRule(decoy, puzzle.rule)) {
      errors.push('Decoy rule must differ from target rule by mask.');
    }
    const decoyMask = maskOf(decoy);
    for (const id of puzzle.starterIds) {
      if (!acceptsCard(decoyMask, id)) {
        errors.push(`Starter ${id} is not accepted by decoy "${ruleToText(decoy)}".`);
      }
    }
  }

  if (
    puzzle.hypothesisOptions.length === 0 ||
    puzzle.hypothesisOptions.length > 4
  ) {
    errors.push(
      `Expected 1..4 hypothesis options, got ${puzzle.hypothesisOptions.length}.`
    );
  }
  const hypMasks = new Set<Mask>();
  for (const atom of puzzle.hypothesisOptions) {
    const m = maskOfAtom(atom);
    if (puzzle.tier > 1 && m === targetMask) {
      errors.push(
        `Hypothesis option "${atomToHypothesisLabel(atom)}" matches target rule.`
      );
    }
    if (hypMasks.has(m)) {
      errors.push('Duplicate mask in hypothesis options.');
    }
    hypMasks.add(m);
    for (const id of puzzle.starterIds) {
      if (!acceptsCard(m, id)) {
        errors.push(
          `Hypothesis option "${atomToHypothesisLabel(atom)}" rejects starter ${id}.`
        );
      }
    }
  }
  if (puzzle.tier === 1 && !hypMasks.has(targetMask)) {
    errors.push('Tier 1 puzzle hypothesis options must include the true rule.');
  }

  const maxSteps = puzzle.tier === 5 ? 7 : 6;
  const solverPool = solverPoolForTier(puzzle.tier);

  const greedy = solveGreedy({
    starterIds: puzzle.starterIds,
    targetMask,
    tier: puzzle.tier,
    candidateMasks: solverPool,
    maxSteps,
  });
  if (!greedy.solved || greedy.steps > maxSteps) {
    errors.push(
      `Greedy solver failed or exceeded ${maxSteps} steps (solved=${greedy.solved}, steps=${greedy.steps}).`
    );
  }

  const primaryDecoy = puzzle.decoys[0];
  if (primaryDecoy) {
    const decoyMask = maskOf(primaryDecoy);
    const confirm = confirmOnlyOutcome({
      starterIds: puzzle.starterIds,
      decoyMask,
      targetMask,
      tier: puzzle.tier,
      candidateMasks: solverPool,
      maxExperiments: 8,
    });

    if (puzzle.trapKind === 'underfit' || puzzle.trapKind === 'double') {
      if ((decoyMask & targetMask) !== decoyMask) {
        errors.push(
          `${puzzle.trapKind} primary decoy "${ruleToText(primaryDecoy)}" is not a subset of target.`
        );
      }
      if (confirm.identified) {
        errors.push(
          `Confirm-only player unexpectedly identified ${puzzle.trapKind} rule in ${confirm.steps} steps.`
        );
      }
    } else if (puzzle.trapKind === 'overfit') {
      if ((targetMask & decoyMask) !== targetMask) {
        errors.push(
          `Overfit target is not a subset of decoy "${ruleToText(primaryDecoy)}".`
        );
      }
      if (
        confirm.firstCounterexampleAt === null ||
        confirm.firstCounterexampleAt > 2
      ) {
        errors.push(
          `Overfit trap failed to produce counterexample within 2 confirm-only steps (got ${confirm.firstCounterexampleAt}).`
        );
      }
    } else if (puzzle.trapKind === 'coincidence') {
      if (
        (decoyMask & targetMask) === decoyMask ||
        (targetMask & decoyMask) === targetMask ||
        popcountMask(decoyMask & targetMask) < 3
      ) {
        errors.push(
          `Coincidence decoy "${ruleToText(primaryDecoy)}" must overlap target without subset/superset relation.`
        );
      }
      if (confirm.firstCounterexampleAt === null) {
        errors.push(
          'Coincidence trap did not produce a counterexample when testing inside decoy.'
        );
      }
    }
  }

  if (puzzle.editorial.trim().length < 20) {
    errors.push('Editorial text is missing or too short.');
  }

  return {
    valid: errors.length === 0,
    errors,
    parSteps: greedy.steps,
  };
}

function canonicalAtoms(): Atom[] {
  const seen = new Set<Mask>();
  const out: Atom[] = [];
  for (const atom of ALL_ATOMS) {
    const m = maskOfAtom(atom);
    if (!seen.has(m)) {
      seen.add(m);
      out.push(atom);
    }
  }
  return out;
}

function candidateDecoysForTarget(
  tier: Tier,
  trapKind: TrapKind,
  targetMask: Mask
): Rule[] {
  const atoms = canonicalAtoms();

  if (trapKind === 'underfit' || trapKind === 'double') {
    const subsets = atoms
      .filter((atom) => {
        const m = maskOfAtom(atom);
        return m !== targetMask && (m & targetMask) === m;
      })
      .map((atom) => atomRule(atom));

    if (subsets.length > 0) {
      return subsets;
    }

    if (tier >= 4) {
      return enumerateRules(2, { excludeSimplerTiers: false })
        .filter((e) => e.mask !== targetMask && (e.mask & targetMask) === e.mask)
        .map((e) => e.rule);
    }
    return [];
  }

  if (trapKind === 'overfit') {
    return atoms
      .filter((atom) => {
        const m = maskOfAtom(atom);
        return m !== targetMask && (targetMask & m) === targetMask;
      })
      .map((atom) => atomRule(atom));
  }

  // Coincidence: single atoms sharing at least 3 cards with targetMask, without subset/superset relation
  return atoms
    .filter((atom) => {
      const m = maskOfAtom(atom);
      return (
        m !== targetMask &&
        (m & targetMask) !== m &&
        (targetMask & m) !== targetMask &&
        popcountMask(m & targetMask) >= 3
      );
    })
    .map((atom) => atomRule(atom));
}

function pickStarters(
  intersectionIds: readonly CardId[],
  puzzleId: string,
  tier: Tier,
  targetRule: Rule,
  targetMask: Mask,
  decoyMask: Mask,
  rng: () => number
): [CardId, CardId, CardId] | null {
  const shuffled = shuffleWithRng(intersectionIds, rng);
  const limit = Math.min(shuffled.length, 16);
  let fallback: [CardId, CardId, CardId] | null = null;

  for (let i = 0; i < limit; i++) {
    for (let j = i + 1; j < limit; j++) {
      for (let k = j + 1; k < limit; k++) {
        const triple: [CardId, CardId, CardId] = [
          shuffled[i]!,
          shuffled[j]!,
          shuffled[k]!,
        ];
        if (!isStarterDiversityValid(tier, triple, targetRule)) continue;
        const hyp = hypothesisOptionsForStarters(triple, targetMask, {
          tier,
          puzzleId,
          decoyMask,
        });
        if (hyp.length === 0) continue;
        if (tier === 1 && !hyp.some((a) => maskOfAtom(a) === targetMask)) continue;
        if (!hyp.some((a) => maskOfAtom(a) === decoyMask)) {
          if (ALL_SINGLE_ATOM_MASKS.has(decoyMask)) continue;
        }
        if (starterPairwiseMinDiff(triple).minDiff >= 2) {
          return triple;
        }
        if (!fallback) {
          fallback = triple;
        }
      }
    }
  }
  return fallback;
}

export function buildPuzzle(opts: {
  readonly id: string;
  readonly tier: Tier;
  readonly trapKind: TrapKind;
  readonly seed?: number;
  readonly excludeMasks?: ReadonlySet<Mask>;
  readonly maxPar?: number;
}): Puzzle | null {
  const rng = mulberry32(opts.seed ?? 1);
  const rules = shuffleWithRng(enumerateRules(opts.tier), rng);
  const solverPool = solverPoolForTier(opts.tier);

  for (const entry of rules) {
    if (opts.excludeMasks?.has(entry.mask)) continue;
    const targetMask = entry.mask;
    const decoys = shuffleWithRng(
      candidateDecoysForTarget(opts.tier, opts.trapKind, targetMask),
      rng
    );

    for (const primaryDecoy of decoys) {
      const decoyMask = maskOf(primaryDecoy);
      const intersection: CardId[] = [];
      for (let id = 0; id < 48; id++) {
        if (acceptsCard(targetMask, id) && acceptsCard(decoyMask, id)) {
          intersection.push(id);
        }
      }
      if (intersection.length < 3) continue;

      const starters = pickStarters(
        intersection,
        opts.id,
        opts.tier,
        entry.rule,
        targetMask,
        decoyMask,
        rng
      );
      if (!starters) continue;

      const hyp = hypothesisOptionsForStarters(starters, targetMask, {
        tier: opts.tier,
        puzzleId: opts.id,
        decoyMask,
      });
      if (hyp.length === 0) continue;

      const decoyList: Rule[] = [primaryDecoy];
      if (opts.trapKind === 'double') {
        const secondAtom = hyp.find((a) => maskOfAtom(a) !== decoyMask);
        if (secondAtom) {
          decoyList.push(atomRule(secondAtom));
        } else {
          // Fallback second decoy: another simpler rule accepting starters
          const t2Alt = enumerateRules(2, { excludeSimplerTiers: false }).find(
            (e) =>
              e.mask !== targetMask &&
              e.mask !== decoyMask &&
              starters.every((id) => acceptsCard(e.mask, id))
          );
          if (!t2Alt) continue;
          decoyList.push(t2Alt.rule);
        }
      }

      const maxSteps = opts.maxPar ?? (opts.tier === 5 ? 7 : 6);
      const greedy = solveGreedy({
        starterIds: starters,
        targetMask,
        tier: opts.tier,
        candidateMasks: solverPool,
        maxSteps,
      });
      if (!greedy.solved || greedy.steps > maxSteps) continue;

      const editorial = buildEditorial({
        trapKind: opts.trapKind,
        targetRule: entry.rule,
        decoyRule: decoyList[0]!,
        ...(decoyList[1] ? { secondaryDecoyRule: decoyList[1] } : {}),
      });

      const candidate: Puzzle = {
        id: opts.id,
        tier: opts.tier,
        trapKind: opts.trapKind,
        rule: entry.rule,
        decoys: decoyList,
        starterIds: starters,
        hypothesisOptions: hyp,
        parSteps: greedy.steps,
        editorial,
      };

      const check = validatePuzzle(candidate);
      if (check.valid) {
        return candidate;
      }
    }
  }

  return null;
}

export function generatePuzzleBank(
  specs: readonly {
    readonly id: string;
    readonly tier: Tier;
    readonly trapKind: TrapKind;
    readonly maxPar?: number;
  }[],
  baseSeed = 20261130
): Puzzle[] {
  const usedMasks = new Set<Mask>();
  const puzzles: Puzzle[] = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    let built = buildPuzzle({
      id: spec.id,
      tier: spec.tier,
      trapKind: spec.trapKind,
      seed: baseSeed + i * 97,
      excludeMasks: usedMasks,
      ...(spec.maxPar !== undefined ? { maxPar: spec.maxPar } : {}),
    });
    if (!built && spec.tier === 5 && (spec.maxPar ?? 7) < 5) {
      built = buildPuzzle({
        id: spec.id,
        tier: spec.tier,
        trapKind: spec.trapKind,
        seed: baseSeed + i * 97,
        excludeMasks: usedMasks,
        maxPar: 5,
      });
    }
    if (!built) {
      built = buildPuzzle({
        id: spec.id,
        tier: spec.tier,
        trapKind: spec.trapKind,
        seed: baseSeed + i * 97 + 13,
        excludeMasks: usedMasks,
        ...(spec.maxPar !== undefined ? { maxPar: spec.maxPar } : {}),
      });
    }
    if (!built) {
      throw new Error(
        `Unable to generate valid puzzle for ${spec.id} (T${spec.tier} ${spec.trapKind}).`
      );
    }
    usedMasks.add(maskOf(built.rule));
    puzzles.push(built);
  }

  return puzzles;
}
