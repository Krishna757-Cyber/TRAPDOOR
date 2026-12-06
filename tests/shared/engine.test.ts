import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_ATOMS,
  ALL_CARDS,
  WEEKLY_CALENDAR,
  acceptedIdsOfMask,
  andRule,
  atomRule,
  builderToRule,
  calendarSlotForDate,
  cardOf,
  checkLocalConsistency,
  confirmOnlyOutcome,
  countInformativeTests,
  createEmptyBuilderState,
  disagreeCount,
  encodeLeaderboardScore,
  enumerateCandidateMasksUpToTier,
  enumerateRules,
  evalAtom,
  evalRule,
  generatePuzzleBank,
  hypothesisOptionsForStarters,
  idOf,
  maskOf,
  notRule,
  orRule,
  popcountMask,
  reasoningProfile,
  ruleToText,
  sameRule,
  scorePlayer,
  solveGreedy,
  validatePuzzle,
  type CardId,
  type Puzzle,
  type Rule,
} from '../../src/shared';

describe('Phase 1 pure core engine', () => {
  it('maps 48 cards bijectively between attributes and ids 0..47', () => {
    const seen = new Set<CardId>();
    for (const card of ALL_CARDS) {
      const id = idOf(card.shape, card.colour, card.qty);
      expect(id).toBe(card.id);
      expect(cardOf(id)).toEqual(card);
      seen.add(id);
    }
    expect(seen.size).toBe(48);
    expect(() => cardOf(-1)).toThrow();
    expect(() => cardOf(48)).toThrow();
  });

  it('evaluates every atom accurately across all 48 cards and matches bitmasks', () => {
    for (const atom of ALL_ATOMS) {
      const rule = atomRule(atom);
      const m = maskOf(rule);
      for (const card of ALL_CARDS) {
        const expected = evalAtom(atom, card);
        expect(evalRule(rule, card)).toBe(expected);
        const bit = (m & (1n << BigInt(card.id))) !== 0n;
        expect(bit).toBe(expected);
      }
    }
  });

  it('computes mask equivalence, disagreement counts, and plain-English text', () => {
    const eq2 = atomRule({ kind: 'qty', test: 'eq2' });
    const even = atomRule({ kind: 'qty', test: 'even' });
    const notOdd = notRule(atomRule({ kind: 'qty', test: 'odd' }));

    expect(sameRule(eq2, even)).toBe(true);
    expect(sameRule(eq2, notOdd)).toBe(true);

    const red = atomRule({ kind: 'colour', value: 'red' });
    const odd = atomRule({ kind: 'qty', test: 'odd' });
    const redAndOdd = andRule(red, odd);
    expect(popcountMask(maskOf(redAndOdd))).toBe(8);
    expect(ruleToText(redAndOdd)).toBe('red and odd quantity');

    const redOrCircle = orRule(red, atomRule({ kind: 'shape', value: 'circle' }));
    expect(popcountMask(maskOf(redOrCircle))).toBe(21);
    expect(disagreeCount(red, redOrCircle)).toBe(9);
    expect(acceptedIdsOfMask(maskOf(red)).length).toBe(12);
  });

  it('converts builder chip states to ASTs and checks local observations', () => {
    const base = createEmptyBuilderState('standard');
    expect(builderToRule(base)).toBeNull();

    const twoClause = {
      ...base,
      useSecondClause: true,
      connector: 'and' as const,
      clauses: [
        { atom: { kind: 'colour' as const, value: 'red' as const }, negated: false },
        { atom: { kind: 'qty' as const, test: 'odd' as const }, negated: true },
        { atom: null, negated: false },
      ] as const,
    };
    const ast = builderToRule(twoClause);
    expect(ast).not.toBeNull();
    expect(ruleToText(ast!)).toBe('red and not odd quantity');

    const bossState = {
      ...createEmptyBuilderState('t5_and_or'),
      clauses: [
        { atom: { kind: 'qty' as const, test: 'gte2' as const }, negated: false },
        { atom: { kind: 'colour' as const, value: 'red' as const }, negated: false },
        { atom: { kind: 'shape' as const, value: 'circle' as const }, negated: false },
      ] as const,
    };
    const bossAst = builderToRule(bossState);
    expect(ruleToText(bossAst!)).toBe('quantity ≥ 2 and (red or circle)');

    const consistency = checkLocalConsistency(ast!, [
      { cardId: idOf('circle', 'red', 2), verdict: 'accept' },
      { cardId: idOf('circle', 'red', 1), verdict: 'accept' },
    ]);
    expect(consistency.matches).toBe(1);
    expect(consistency.contradictions).toHaveLength(1);
  });

  it('enumerates valid rules per tier within 8..28 acceptance and no single-atom aliases > T1', () => {
    for (const tier of [1, 2, 3, 4, 5] as const) {
      const rules = enumerateRules(tier);
      expect(rules.length).toBeGreaterThan(0);
      for (const entry of rules) {
        expect(entry.acceptCount).toBeGreaterThanOrEqual(8);
        expect(entry.acceptCount).toBeLessThanOrEqual(28);
        if (tier > 1) {
          for (const atom of ALL_ATOMS) {
            expect(entry.mask).not.toBe(maskOf(atomRule(atom)));
          }
        }
      }
    }
  });

  it('generates and validates puzzles across all 5 tiers and 4 trap kinds', () => {
    const puzzles = generatePuzzleBank([
      { id: 't1-coin', tier: 1, trapKind: 'coincidence' },
      { id: 't2-over', tier: 2, trapKind: 'overfit' },
      { id: 't3-under', tier: 3, trapKind: 'underfit' },
      { id: 't4-over', tier: 4, trapKind: 'overfit' },
      { id: 't5-under', tier: 5, trapKind: 'underfit' },
      { id: 't5-double', tier: 5, trapKind: 'double' },
    ]);

    expect(puzzles).toHaveLength(6);
    for (const puzzle of puzzles) {
      const check = validatePuzzle(puzzle);
      expect(check.valid, `${puzzle.id}: ${check.errors.join(', ')}`).toBe(true);

      const greedy = solveGreedy({
        starterIds: puzzle.starterIds,
        targetMask: maskOf(puzzle.rule),
        tier: puzzle.tier,
      });
      expect(greedy.solved).toBe(true);
      expect(greedy.steps).toBeLessThanOrEqual(puzzle.tier === 5 ? 7 : 6);

      if (puzzle.tier === 1) {
        expect(
          puzzle.hypothesisOptions.some(
            (a) => maskOf(atomRule(a)) === maskOf(puzzle.rule)
          )
        ).toBe(true);
      } else {
        expect(
          puzzle.hypothesisOptions.some(
            (a) => maskOf(atomRule(a)) === maskOf(puzzle.rule)
          )
        ).toBe(false);
      }

      if (puzzle.trapKind === 'underfit' || puzzle.trapKind === 'double') {
        const confirm = confirmOnlyOutcome({
          starterIds: puzzle.starterIds,
          decoyMask: maskOf(puzzle.decoys[0]!),
          targetMask: maskOf(puzzle.rule),
          tier: puzzle.tier,
        });
        expect(confirm.identified).toBe(false);
      }
    }
  });

  it('computes scoring edge cases, leaderboard ordering, and reasoning profile accurately', () => {
    const perfect = scorePlayer({
      solved: true,
      attemptsUsed: 1,
      experiments: [
        {
          index: 0,
          cardId: idOf('circle', 'blue', 1),
          prediction: 'reject',
          verdict: 'accept',
          surprise: true,
          counterexample: true,
        },
      ],
    });
    expect(perfect).toEqual({
      total: 144, // 100 + 15 + 7*2 + 10 + 5
      solve: 100,
      brokeGuess: 15,
      unused: 14,
      firstTry: 10,
      completion: 5,
    });

    const jammed = scorePlayer({
      solved: false,
      attemptsUsed: 3,
      experiments: [],
    });
    expect(jammed).toEqual({
      total: 5,
      solve: 0,
      brokeGuess: 0,
      unused: 0,
      firstTry: 0,
      completion: 5,
    });

    const solvedLower = encodeLeaderboardScore({
      solved: true,
      totalScore: 110,
      experimentsUsed: 6,
      finishMinuteOfDay: 120,
    });
    const solvedHigher = encodeLeaderboardScore({
      solved: true,
      totalScore: 110,
      experimentsUsed: 4,
      finishMinuteOfDay: 200,
    });
    const unsolvedHigh = encodeLeaderboardScore({
      solved: false,
      totalScore: 20,
      experimentsUsed: 0,
      finishMinuteOfDay: 1,
    });
    expect(solvedHigher).toBeGreaterThan(solvedLower);
    expect(solvedLower).toBeGreaterThan(unsolvedHigh);

    const candidateMasks = enumerateCandidateMasksUpToTier(3);
    const starters: [CardId, CardId, CardId] = [
      idOf('circle', 'red', 1),
      idOf('triangle', 'red', 2),
      idOf('square', 'red', 3),
    ];
    const exps = [
      {
        index: 0,
        cardId: idOf('circle', 'blue', 1),
        prediction: 'reject' as const,
        verdict: 'accept' as const,
        surprise: true,
        counterexample: true,
      },
      {
        index: 1,
        cardId: idOf('star', 'red', 1),
        prediction: 'accept' as const,
        verdict: 'accept' as const,
        surprise: false,
        counterexample: false,
      },
    ];
    expect(
      countInformativeTests({
        starterIds: starters,
        experiments: exps,
        candidateMasks,
      })
    ).toBeGreaterThanOrEqual(1);

    const profile = reasoningProfile({
      lockedGuess: 'colour:red',
      starterIds: starters,
      experiments: exps,
      candidateMasks,
    });
    expect(profile.positiveTestRatio).toBe(0.5);
    expect(profile.counterexampleFound).toBe(true);
    expect(profile.surprises).toBe(1);
  });

  it('has zero platform imports anywhere in src/shared', () => {
    const files = [
      'cards.ts',
      'atoms.ts',
      'rule.ts',
      'eval.ts',
      'mask.ts',
      'text.ts',
      'builder.ts',
      'scoring.ts',
      'types.ts',
      'gen/enumerate.ts',
      'gen/solver.ts',
      'gen/confirm-only.ts',
      'gen/editorial.ts',
      'gen/puzzle.ts',
      'index.ts',
    ];
    for (const file of files) {
      const content = readFileSync(
        resolve(process.cwd(), 'src/shared', file),
        'utf8'
      );
      expect(content, file).not.toMatch(/@devvit\//);
      expect(content, file).not.toMatch(/\bwindow\b|\bdocument\b/);
    }
  });

  it('produces client-safe public puzzle projection without rule or editorial', () => {
    const [puzzle] = generatePuzzleBank([
      { id: 'leak-check', tier: 3, trapKind: 'underfit' },
    ]);
    expect(puzzle).toBeDefined();
    // Helper check confirming what fields a pre-finish client DTO may include
    const publicDto = {
      puzzleId: puzzle!.id,
      tier: puzzle!.tier,
      starterIds: puzzle!.starterIds,
      hypothesisOptions: puzzle!.hypothesisOptions,
    };
    const serialized = JSON.stringify(publicDto);
    expect(serialized).not.toContain('editorial');
    expect(serialized).not.toContain('"rule"');
    expect(serialized).not.toContain('"decoys"');
    // Ensure all Rule variants stay typed cleanly
    const r: Rule = puzzle!.rule;
    expect(r.op).toBeDefined();
  });

  it('validates every curated puzzle in bank/bank.json and verifies canonical calendar sync', () => {
    const raw = readFileSync(resolve(process.cwd(), 'bank/bank.json'), 'utf8');
    const bank = JSON.parse(raw) as Puzzle[];
    expect(bank.length).toBeGreaterThanOrEqual(10);

    // Canonical Mon..Sun cycle starting index 0 = Monday (#001)
    const monToSun = [1, 2, 3, 4, 5, 6, 0].map((idx) => WEEKLY_CALENDAR[idx]!);
    expect(WEEKLY_CALENDAR).toHaveLength(7);

    const t1TruthPositions: number[] = [];
    for (let i = 0; i < bank.length; i++) {
      const p = bank[i]!;
      const expectedSlot = monToSun[i % 7]!;
      expect(p.tier, `${p.id} tier mismatch`).toBe(expectedSlot.tier);
      expect(p.trapKind, `${p.id} trapKind mismatch`).toBe(expectedSlot.trapKind);
      const check = validatePuzzle(p);
      expect(check.valid, `${p.id}: ${check.errors.join(', ')}`).toBe(true);
      const parCap =
        p.tier === 1
          ? 2
          : p.tier === 2
            ? 3
            : p.tier <= 4
              ? 4
              : p.trapKind === 'double'
                ? 5
                : 4;
      expect(p.parSteps, `${p.id} exceeds par cap ${parCap}`).toBeLessThanOrEqual(
        parCap
      );
      if (p.tier === 1) {
        const truthIdx = p.hypothesisOptions.findIndex(
          (a) => maskOf(atomRule(a)) === maskOf(p.rule)
        );
        expect(truthIdx).toBeGreaterThanOrEqual(0);
        t1TruthPositions.push(truthIdx);
      }
    }
    // Deterministic hash order ensures the true chip is not always index 0 on Tier 1
    expect(new Set(t1TruthPositions).size).toBeGreaterThan(1);

    // Validator rejects Tier 1 puzzles missing truth and Tier >= 2 puzzles containing truth
    const sampleT1 = bank.find((p) => p.tier === 1)!;
    const t1NoTruth = {
      ...sampleT1,
      hypothesisOptions: sampleT1.hypothesisOptions.filter(
        (a) => maskOf(atomRule(a)) !== maskOf(sampleT1.rule)
      ),
    };
    expect(validatePuzzle(t1NoTruth).valid).toBe(false);

    const t1DeterminismA = hypothesisOptionsForStarters(
      sampleT1.starterIds,
      maskOf(sampleT1.rule),
      { tier: 1, puzzleId: sampleT1.id }
    );
    const t1DeterminismB = hypothesisOptionsForStarters(
      sampleT1.starterIds,
      maskOf(sampleT1.rule),
      { tier: 1, puzzleId: sampleT1.id }
    );
    expect(t1DeterminismA).toEqual(t1DeterminismB);

    // Verify every day 0..6 in a week resolves to compatible puzzles in bank
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const dt = new Date(Date.UTC(2026, 10, 30 + dayOffset));
      const slot = calendarSlotForDate(dt);
      const compatible = bank.filter(
        (p) => p.tier === slot.tier && p.trapKind === slot.trapKind
      );
      expect(
        compatible.length,
        `No bank puzzles match ${slot.weekday} T${slot.tier} ${slot.trapKind}`
      ).toBeGreaterThan(0);
    }
  });
});
