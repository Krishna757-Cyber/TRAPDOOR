import {
  acceptedIdsOfMask,
  atomId,
  atomToHypothesisLabel,
  disagreeCount,
  doesExperimentBreakGuess,
  enumerateCandidateMasksUpToTier,
  evalRuleById,
  formatShareCommentText,
  isGuessOptionId,
  maskOf,
  reasoningProfile,
  ruleToText,
  sameRule,
  scorePlayer,
  type CardId,
  type ExperimentRecord,
  type HypothesisChoice,
  type Puzzle,
  type Rule,
} from '../../shared';
import {
  DEFAULT_SETTINGS,
  type ExperimentData,
  type HypothesisData,
  type InitData,
  type PracticeStartData,
  type PracticeSummary,
  type ProfileData,
  type Reveal,
  type Settings,
  type ShareCommentData,
  type TheoryData,
} from '../../shared/api';
import type { ServerPlatform } from '../platform';
import {
  keys,
  PLAYER_TTL_SECONDS,
  PRACTICE_TTL_SECONDS,
} from '../redis/keys';
import {
  getBundledBank,
  loadPuzzleById,
  nextMidnightUtcIso,
  previousUtcDateKey,
  resolvePostPuzzle,
  utcDateKey,
} from './bank';
import type { Identity } from './identity';
import {
  buildAtlasData,
  buildResultsData,
  recordFinishStats,
  removeBeacon,
  setBeacon,
  upsertLeaderboardEntry,
} from './stats';

export type StoredAttempt = {
  status: 'new' | 'inProgress' | 'finished';
  lockedGuess: string | null;
  experiments: ExperimentRecord[];
  attemptsUsed: number;
  score: number;
  startedAt: string;
  finishedAt: string | null;
  dayKey: string;
  reveal: Reveal | null;
};

export class AppError extends Error {
  readonly status: number;
  readonly code:
    | 'UNAUTHENTICATED'
    | 'NOT_FOUND'
    | 'BAD_REQUEST'
    | 'ALREADY_FINISHED'
    | 'NO_TOKENS'
    | 'DUPLICATE_CARD'
    | 'NOT_FINISHED'
    | 'RATE_LIMITED'
    | 'INTERNAL';

  constructor(
    status: number,
    code: AppError['code'],
    message: string
  ) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function hypothesisChoicesForPuzzle(puzzle: Puzzle): HypothesisChoice[] {
  return puzzle.hypothesisOptions.map((atom) => ({
    id: atomId(atom),
    label: atomToHypothesisLabel(atom),
  }));
}

export async function getSettings(
  platform: ServerPlatform,
  userId?: string
): Promise<Settings> {
  if (!userId) return { ...DEFAULT_SETTINGS };
  const raw = await platform.redis.hGetAll(keys.settings(userId));
  if (Object.keys(raw).length === 0) return { ...DEFAULT_SETTINGS };
  return {
    sound: raw.sound !== 'false',
    reducedMotion: raw.reducedMotion === 'true',
    highContrast: raw.highContrast === 'true',
    beacon: raw.beacon === 'true',
    hideMe: raw.hideMe === 'true',
    tutorialDone: raw.tutorialDone === 'true',
  };
}

export async function updateSettings(
  platform: ServerPlatform,
  userId: string,
  username: string,
  patch: Partial<Settings>
): Promise<Settings> {
  const current = await getSettings(platform, userId);
  const next: Settings = {
    sound: patch.sound ?? current.sound,
    reducedMotion: patch.reducedMotion ?? current.reducedMotion,
    highContrast: patch.highContrast ?? current.highContrast,
    beacon: patch.beacon ?? current.beacon,
    hideMe: patch.hideMe ?? current.hideMe,
    tutorialDone: patch.tutorialDone ?? current.tutorialDone,
  };

  await platform.redis.hSet(keys.settings(userId), {
    sound: String(next.sound),
    reducedMotion: String(next.reducedMotion),
    highContrast: String(next.highContrast),
    beacon: String(next.beacon),
    hideMe: String(next.hideMe),
    tutorialDone: String(next.tutorialDone),
  });
  await platform.redis.expire(keys.settings(userId), PLAYER_TTL_SECONDS);

  const playedPuzzles = await platform.redis.hKeys(keys.playerIndex(userId));
  for (const pid of playedPuzzles) {
    if (next.hideMe) {
      await platform.redis.zRem(keys.leaderboard(pid), [userId]);
      await removeBeacon(platform, pid, userId);
      continue;
    }

    const attempt = await loadStoredAttempt(
      platform,
      keys.player(pid, userId)
    );
    if (attempt && attempt.status === 'finished' && attempt.reveal) {
      if (current.hideMe && !next.hideMe) {
        const finishedMs = attempt.finishedAt
          ? Date.parse(attempt.finishedAt)
          : Date.now();
        await upsertLeaderboardEntry({
          platform,
          puzzleId: pid,
          userId,
          solved: attempt.reveal.status === 'solved',
          score: attempt.score,
          experimentsUsed: attempt.experiments.length,
          finishedAtMs: Number.isFinite(finishedMs) ? finishedMs : Date.now(),
        });
      }
      if (next.beacon && (!current.beacon || current.hideMe)) {
        const firstCounter = attempt.experiments.find((e) => e.counterexample);
        if (firstCounter) {
          await setBeacon(
            platform,
            pid,
            userId,
            username,
            firstCounter.cardId,
            Date.now()
          );
        }
      } else if (!next.beacon && current.beacon) {
        await removeBeacon(platform, pid, userId);
      }
    }
  }

  return next;
}

export async function getStreak(
  platform: ServerPlatform,
  userId?: string
): Promise<{ current: number; best: number; lastDay: string | null }> {
  if (!userId) return { current: 0, best: 0, lastDay: null };
  const raw = await platform.redis.hGetAll(keys.streak(userId));
  const current = Number.parseInt(raw.current ?? '0', 10) || 0;
  const best = Number.parseInt(raw.best ?? '0', 10) || 0;
  const lastDay = raw.lastDay || null;
  const today = utcDateKey();
  const yesterday = previousUtcDateKey(today);
  const activeCurrent =
    lastDay === today || lastDay === yesterday ? current : 0;
  return { current: activeCurrent, best, lastDay };
}

async function loadStoredAttempt(
  platform: ServerPlatform,
  attemptKey: string
): Promise<StoredAttempt | null> {
  const raw = await platform.redis.hGetAll(attemptKey);
  if (!raw.status) return null;
  const experiments = JSON.parse(raw.experiments ?? '[]') as ExperimentRecord[];
  const reveal = raw.revealJson ? (JSON.parse(raw.revealJson) as Reveal) : null;
  return {
    status: raw.status as StoredAttempt['status'],
    lockedGuess: raw.lockedGuess ? raw.lockedGuess : null,
    experiments,
    attemptsUsed: Number.parseInt(raw.attemptsUsed ?? '0', 10) || 0,
    score: Number.parseInt(raw.score ?? '0', 10) || 0,
    startedAt: raw.startedAt ?? new Date().toISOString(),
    finishedAt: raw.finishedAt || null,
    dayKey: raw.dayKey ?? utcDateKey(),
    reveal,
  };
}

async function ensureAttemptInitialized(opts: {
  readonly platform: ServerPlatform;
  readonly attemptKey: string;
  readonly puzzleId: string;
  readonly userId: string;
  readonly dayKey: string;
  readonly isPractice: boolean;
  readonly ttlSeconds: number;
}): Promise<StoredAttempt> {
  const { platform, attemptKey } = opts;
  const inserted = await platform.redis.hSetNX(
    attemptKey,
    'status',
    'inProgress'
  );
  if (inserted === 1) {
    await platform.redis.hSet(attemptKey, {
      puzzleId: opts.puzzleId,
      lockedGuess: '',
      experiments: '[]',
      attemptsUsed: '0',
      score: '0',
      startedAt: new Date().toISOString(),
      finishedAt: '',
      dayKey: opts.dayKey,
      revealJson: '',
      isPractice: opts.isPractice ? '1' : '0',
    });
    await platform.redis.expire(attemptKey, opts.ttlSeconds);
    if (!opts.isPractice) {
      await platform.redis.hSet(keys.playerIndex(opts.userId), {
        [opts.puzzleId]: '1',
      });
      await platform.redis.expire(
        keys.playerIndex(opts.userId),
        PLAYER_TTL_SECONDS
      );
    }
  }
  const loaded = await loadStoredAttempt(platform, attemptKey);
  if (!loaded) {
    throw new AppError(500, 'INTERNAL', 'Unable to initialize attempt.');
  }
  return loaded;
}

export async function getInitData(
  platform: ServerPlatform,
  identity: Identity
): Promise<InitData> {
  const resolved = await resolvePostPuzzle(platform);
  const { puzzle, dayNumber, dayKey, weekday } = resolved;
  const now = new Date();
  const endsAtUtc = nextMidnightUtcIso(now);

  const [investigatorsRaw, settings] = await Promise.all([
    platform.redis.get(keys.statFinishers(puzzle.id)),
    getSettings(
      platform,
      identity.kind === 'user' ? identity.userId : undefined
    ),
  ]);

  const finishers = finishersCountFromRaw(investigatorsRaw);
  const lbCount = await platform.redis.zCard(keys.leaderboard(puzzle.id));
  const rawInvestigators = Math.max(finishers, lbCount);
  const investigatorsToday = rawInvestigators >= 3 ? rawInvestigators : null;

  if (identity.kind === 'guest') {
    return {
      puzzleId: puzzle.id,
      dayNumber,
      dayKey,
      weekday,
      tier: puzzle.tier,
      endsAtUtc,
      investigatorsToday,
      subredditName: platform.context.subredditName ?? null,
      me: { signedIn: false, streak: 0, bestStreak: 0 },
      state: 'tutorialOnly',
      settings,
    };
  }

  const [streak, existingAttempt] = await Promise.all([
    getStreak(platform, identity.userId),
    loadStoredAttempt(platform, keys.player(puzzle.id, identity.userId)),
  ]);

  const state: InitData['state'] = !existingAttempt
    ? 'new'
    : existingAttempt.status === 'finished'
      ? 'finished'
      : 'inProgress';

  const base: InitData = {
    puzzleId: puzzle.id,
    dayNumber,
    dayKey,
    weekday,
    tier: puzzle.tier,
    endsAtUtc,
    investigatorsToday,
    subredditName: platform.context.subredditName ?? null,
    me: {
      signedIn: true,
      username: identity.username,
      streak: streak.current,
      bestStreak: streak.best,
    },
    state,
    starters: [...puzzle.starterIds] as [CardId, CardId, CardId],
    hypothesisOptions: hypothesisChoicesForPuzzle(puzzle),
    settings,
  };

  if (existingAttempt) {
    base.progress = {
      lockedGuess: existingAttempt.lockedGuess,
      experiments: existingAttempt.experiments,
      tokensLeft: Math.max(0, 8 - existingAttempt.experiments.length),
      attemptsLeft: Math.max(0, 3 - existingAttempt.attemptsUsed),
    };
    if (existingAttempt.status === 'finished' && existingAttempt.reveal) {
      base.reveal = existingAttempt.reveal;
    }
  }

  return base;
}

function finishersCountFromRaw(raw: string | undefined): number {
  return raw ? Number.parseInt(raw, 10) || 0 : 0;
}

export async function lockHypothesis(opts: {
  readonly platform: ServerPlatform;
  readonly identity: Extract<Identity, { kind: 'user' }>;
  readonly optionId: string;
  readonly practiceId?: string;
}): Promise<HypothesisData> {
  const { platform, identity, optionId, practiceId } = opts;
  const target = practiceId
    ? await resolveTargetPuzzleAndAttempt({
        platform,
        userId: identity.userId,
        practiceId,
      })
    : await (async () => {
        const resolved = await resolvePostPuzzle(platform);
        const attemptKey = keys.player(resolved.puzzle.id, identity.userId);
        await ensureAttemptInitialized({
          platform,
          attemptKey,
          puzzleId: resolved.puzzle.id,
          userId: identity.userId,
          dayKey: resolved.dayKey,
          isPractice: false,
          ttlSeconds: PLAYER_TTL_SECONDS,
        });
        return {
          puzzle: resolved.puzzle,
          attemptKey,
          isPractice: false,
          dayKey: resolved.dayKey,
          ttlSeconds: PLAYER_TTL_SECONDS,
        };
      })();

  const { puzzle, attemptKey, ttlSeconds } = target;
  const validOptionIds = hypothesisChoicesForPuzzle(puzzle).map((h) => h.id);
  if (!isGuessOptionId(optionId, validOptionIds)) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid hypothesis option.');
  }

  for (let retry = 0; retry < 3; retry++) {
    const tx = await platform.redis.watch(attemptKey);
    const current = await loadStoredAttempt(platform, attemptKey);
    if (!current) {
      await tx.discard();
      throw new AppError(500, 'INTERNAL', 'Attempt missing.');
    }
    if (current.status === 'finished') {
      await tx.discard();
      throw new AppError(
        409,
        'ALREADY_FINISHED',
        'Today’s machine is already finished.'
      );
    }
    if (current.lockedGuess !== null) {
      await tx.discard();
      return { lockedGuess: current.lockedGuess };
    }
    await tx.multi();
    await tx.hSet(attemptKey, { lockedGuess: optionId });
    await tx.expire(attemptKey, ttlSeconds);
    try {
      const execResult = await tx.exec();
      if (!Array.isArray(execResult) || execResult.length === 0) {
        continue;
      }
      return { lockedGuess: optionId };
    } catch {
      // Retry on WATCH conflict
    }
  }

  throw new AppError(409, 'BAD_REQUEST', 'Concurrent hypothesis lock conflict.');
}

async function resolveTargetPuzzleAndAttempt(opts: {
  readonly platform: ServerPlatform;
  readonly userId: string;
  readonly practiceId?: string;
}): Promise<{
  readonly puzzle: Puzzle;
  readonly attemptKey: string;
  readonly isPractice: boolean;
  readonly dayKey: string;
  readonly ttlSeconds: number;
}> {
  if (opts.practiceId) {
    const attemptKey = keys.practice(opts.practiceId, opts.userId);
    const rawPid = await opts.platform.redis.hGet(attemptKey, 'puzzleId');
    if (!rawPid) {
      throw new AppError(404, 'NOT_FOUND', 'Practice session not found.');
    }
    const puzzle = await loadPuzzleById(opts.platform, rawPid);
    if (!puzzle) {
      throw new AppError(404, 'NOT_FOUND', 'Practice puzzle not found.');
    }
    return {
      puzzle,
      attemptKey,
      isPractice: true,
      dayKey: utcDateKey(),
      ttlSeconds: PRACTICE_TTL_SECONDS,
    };
  }

  const resolved = await resolvePostPuzzle(opts.platform);
  return {
    puzzle: resolved.puzzle,
    attemptKey: keys.player(resolved.puzzle.id, opts.userId),
    isPractice: false,
    dayKey: resolved.dayKey,
    ttlSeconds: PLAYER_TTL_SECONDS,
  };
}

export async function runExperiment(opts: {
  readonly platform: ServerPlatform;
  readonly identity: Extract<Identity, { kind: 'user' }>;
  readonly index: number;
  readonly cardId: CardId;
  readonly prediction: 'accept' | 'reject';
  readonly practiceId?: string;
}): Promise<ExperimentData> {
  const { platform, identity, index, cardId, prediction, practiceId } = opts;
  const target = await resolveTargetPuzzleAndAttempt({
    platform,
    userId: identity.userId,
    practiceId,
  });

  const { puzzle, attemptKey, ttlSeconds } = target;
  if (puzzle.starterIds.includes(cardId)) {
    throw new AppError(
      409,
      'DUPLICATE_CARD',
      'That card is already a starter card.'
    );
  }

  for (let retry = 0; retry < 3; retry++) {
    const tx = await platform.redis.watch(attemptKey);
    const attempt = await loadStoredAttempt(platform, attemptKey);
    if (!attempt) {
      await tx.discard();
      throw new AppError(
        400,
        'BAD_REQUEST',
        'Lock your first guess before running experiments.'
      );
    }
    if (attempt.status === 'finished') {
      await tx.discard();
      throw new AppError(
        409,
        'ALREADY_FINISHED',
        'This machine is already finished.'
      );
    }
    if (!target.isPractice && attempt.lockedGuess === null) {
      await tx.discard();
      throw new AppError(
        400,
        'BAD_REQUEST',
        'Lock your first guess before running experiments.'
      );
    }

    const existingAtIndex = attempt.experiments[index];
    if (existingAtIndex) {
      await tx.discard();
      if (existingAtIndex.cardId !== cardId) {
        throw new AppError(
          400,
          'BAD_REQUEST',
          'Experiment index already used for another card.'
        );
      }
      return {
        verdict: existingAtIndex.verdict,
        tokensLeft: Math.max(0, 8 - attempt.experiments.length),
        surprise: existingAtIndex.surprise,
        counterexample: existingAtIndex.counterexample,
      };
    }

    if (index !== attempt.experiments.length) {
      await tx.discard();
      throw new AppError(
        400,
        'BAD_REQUEST',
        `Expected experiment index ${attempt.experiments.length}.`
      );
    }

    if (attempt.experiments.length >= 8) {
      await tx.discard();
      throw new AppError(400, 'NO_TOKENS', 'No experiment tokens left.');
    }

    if (attempt.experiments.some((e) => e.cardId === cardId)) {
      await tx.discard();
      throw new AppError(
        409,
        'DUPLICATE_CARD',
        'You already tested that card.'
      );
    }

    const verdict: 'accept' | 'reject' = evalRuleById(puzzle.rule, cardId)
      ? 'accept'
      : 'reject';
    const surprise = verdict !== prediction;
    const counterexample = doesExperimentBreakGuess(
      attempt.lockedGuess,
      cardId,
      verdict
    );

    const nextExperiments: ExperimentRecord[] = [
      ...attempt.experiments,
      { index, cardId, prediction, verdict, surprise, counterexample },
    ];

    await tx.multi();
    await tx.hSet(attemptKey, {
      experiments: JSON.stringify(nextExperiments),
    });
    await tx.expire(attemptKey, ttlSeconds);

    try {
      const execResult = await tx.exec();
      if (!Array.isArray(execResult) || execResult.length === 0) {
        continue;
      }
      return {
        verdict,
        tokensLeft: 8 - nextExperiments.length,
        surprise,
        counterexample,
      };
    } catch {
      // Retry on WATCH conflict
    }
  }

  throw new AppError(409, 'BAD_REQUEST', 'Concurrent experiment conflict.');
}

async function updateStreakAndBadgesOnFinish(opts: {
  readonly platform: ServerPlatform;
  readonly userId: string;
  readonly solved: boolean;
  readonly dayKey: string;
  readonly experiments: readonly ExperimentRecord[];
}): Promise<void> {
  const { platform, userId, solved, dayKey, experiments } = opts;
  const today = utcDateKey();

  if (solved && dayKey === today) {
    const streakKey = keys.streak(userId);
    const raw = await platform.redis.hGetAll(streakKey);
    const prevLastDay = raw.lastDay || null;
    if (prevLastDay !== today) {
      const prevCurrent = Number.parseInt(raw.current ?? '0', 10) || 0;
      const prevBest = Number.parseInt(raw.best ?? '0', 10) || 0;
      const yesterday = previousUtcDateKey(today);
      const nextCurrent = prevLastDay === yesterday ? prevCurrent + 1 : 1;
      const nextBest = Math.max(prevBest, nextCurrent);
      await platform.redis.hSet(streakKey, {
        current: String(nextCurrent),
        best: String(nextBest),
        lastDay: today,
      });
      await platform.redis.expire(streakKey, PLAYER_TTL_SECONDS);

      if (nextCurrent >= 30) {
        await platform.redis.hSet(keys.badges(userId), {
          unshakable: new Date().toISOString(),
        });
        await platform.redis.expire(keys.badges(userId), PLAYER_TTL_SECONDS);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const badgesToGrant: Record<string, string> = {};
  if (experiments.some((e) => e.counterexample)) {
    badgesToGrant.counter_hunter = nowIso;
  }
  if (solved && experiments.length <= 4) {
    badgesToGrant.sharp_mind = nowIso;
  }
  if (solved) {
    const solvedCount = await platform.redis.incrBy(
      keys.solves(userId),
      1
    );
    await platform.redis.expire(keys.solves(userId), PLAYER_TTL_SECONDS);
    if (solvedCount >= 7) {
      badgesToGrant.trap_master = nowIso;
    }
  }
  if (Object.keys(badgesToGrant).length > 0) {
    await platform.redis.hSet(keys.badges(userId), badgesToGrant);
    await platform.redis.expire(keys.badges(userId), PLAYER_TTL_SECONDS);
  }
}

export async function submitTheory(opts: {
  readonly platform: ServerPlatform;
  readonly identity: Extract<Identity, { kind: 'user' }>;
  readonly rule: Rule;
  readonly practiceId?: string;
}): Promise<TheoryData> {
  const { platform, identity, rule, practiceId } = opts;
  const target = await resolveTargetPuzzleAndAttempt({
    platform,
    userId: identity.userId,
    practiceId,
  });

  const { puzzle, attemptKey, isPractice, dayKey, ttlSeconds } = target;

  for (let retry = 0; retry < 3; retry++) {
    const tx = await platform.redis.watch(attemptKey);
    const attempt = await loadStoredAttempt(platform, attemptKey);
    if (!attempt) {
      await tx.discard();
      throw new AppError(
        400,
        'BAD_REQUEST',
        'Lock your first guess before submitting a theory.'
      );
    }
    if (attempt.status === 'finished') {
      await tx.discard();
      throw new AppError(
        409,
        'ALREADY_FINISHED',
        'This machine is already finished.'
      );
    }
    if (!isPractice && attempt.lockedGuess === null) {
      await tx.discard();
      throw new AppError(
        400,
        'BAD_REQUEST',
        'Lock your first guess before submitting a theory.'
      );
    }

    const attemptsUsed = attempt.attemptsUsed + 1;
    const isCorrect = sameRule(rule, puzzle.rule);

    if (!isCorrect && attemptsUsed < 3) {
      await tx.multi();
      await tx.hSet(attemptKey, { attemptsUsed: String(attemptsUsed) });
      await tx.expire(attemptKey, ttlSeconds);
      try {
        const execResult = await tx.exec();
        if (!Array.isArray(execResult) || execResult.length === 0) {
          continue;
        }
        return {
          status: 'wrong',
          disagree: disagreeCount(rule, puzzle.rule),
          attemptsLeft: 3 - attemptsUsed,
        };
      } catch {
        continue;
      }
    }

    const finalStatus: 'solved' | 'jammed' = isCorrect ? 'solved' : 'jammed';
    const finishedAtMs = Date.now();
    const finishedAt = new Date(finishedAtMs).toISOString();
    const score = scorePlayer({
      solved: isCorrect,
      experiments: attempt.experiments,
      attemptsUsed,
    });

    const candidateMasks = enumerateCandidateMasksUpToTier(puzzle.tier);
    const profile = reasoningProfile({
      lockedGuess: attempt.lockedGuess,
      starterIds: puzzle.starterIds,
      experiments: attempt.experiments,
      candidateMasks,
      tier: puzzle.tier,
    });

    const firstBroken = attempt.experiments.find((e) => e.counterexample);
    const reveal: Reveal = {
      status: finalStatus,
      ruleText: ruleToText(puzzle.rule),
      acceptedIds: acceptedIdsOfMask(maskOf(puzzle.rule)),
      editorial: puzzle.editorial,
      firstGuessBroken: Boolean(firstBroken),
      brokenAtExperiment: firstBroken ? firstBroken.index + 1 : null,
      score,
      profile,
    };

    await tx.multi();
    await tx.hSet(attemptKey, {
      status: 'finished',
      attemptsUsed: String(attemptsUsed),
      score: String(score.total),
      finishedAt,
      revealJson: JSON.stringify(reveal),
    });
    await tx.expire(attemptKey, ttlSeconds);

    try {
      const execResult = await tx.exec();
      if (!Array.isArray(execResult) || execResult.length === 0) {
        continue;
      }
    } catch {
      continue;
    }

    if (!isPractice) {
      const settings = await getSettings(platform, identity.userId);
      await Promise.all([
        recordFinishStats({
          platform,
          puzzle,
          userId: identity.userId,
          username: identity.username,
          solved: isCorrect,
          score: score.total,
          lockedGuess: attempt.lockedGuess,
          experiments: attempt.experiments,
          finishedAtMs,
          settings,
        }),
        updateStreakAndBadgesOnFinish({
          platform,
          userId: identity.userId,
          solved: isCorrect,
          dayKey,
          experiments: attempt.experiments,
        }),
      ]);
    }

    return {
      status: finalStatus,
      reveal,
    };
  }

  throw new AppError(409, 'BAD_REQUEST', 'Concurrent submission conflict.');
}

export async function getResultsForPlayer(
  platform: ServerPlatform,
  identity: Extract<Identity, { kind: 'user' }>
) {
  const resolved = await resolvePostPuzzle(platform);
  const attempt = await loadStoredAttempt(
    platform,
    keys.player(resolved.puzzle.id, identity.userId)
  );
  if (!attempt || attempt.status !== 'finished') {
    throw new AppError(
      403,
      'NOT_FINISHED',
      'Finish today’s puzzle before viewing the community report.'
    );
  }

  const [streak, badgesMap] = await Promise.all([
    getStreak(platform, identity.userId),
    platform.redis.hKeys(keys.badges(identity.userId)),
  ]);

  return buildResultsData({
    platform,
    puzzle: resolved.puzzle,
    userId: identity.userId,
    streak: streak.current,
    bestStreak: streak.best,
    badges: badgesMap,
  });
}

export async function getAtlasForPlayer(
  platform: ServerPlatform,
  identity: Extract<Identity, { kind: 'user' }>
) {
  const resolved = await resolvePostPuzzle(platform);
  const attempt = await loadStoredAttempt(
    platform,
    keys.player(resolved.puzzle.id, identity.userId)
  );
  if (!attempt || attempt.status !== 'finished') {
    throw new AppError(
      403,
      'NOT_FINISHED',
      'Finish today’s puzzle before opening the Collective Atlas.'
    );
  }
  return buildAtlasData(platform, resolved.puzzle.id);
}

export async function resetPlayerData(
  platform: ServerPlatform,
  userId: string
): Promise<void> {
  const played = await platform.redis.hKeys(keys.playerIndex(userId));
  for (const pid of played) {
    await platform.redis.del(keys.player(pid, userId));
    await platform.redis.zRem(keys.leaderboard(pid), [userId]);
    await removeBeacon(platform, pid, userId);
  }
  await platform.redis.del(
    keys.playerIndex(userId),
    keys.streak(userId),
    keys.settings(userId),
    keys.badges(userId),
    keys.solves(userId)
  );
}

export async function startPracticeSession(opts: {
  readonly platform: ServerPlatform;
  readonly identity: Extract<Identity, { kind: 'user' }>;
  readonly puzzleId: string;
}): Promise<PracticeStartData> {
  const puzzle = await loadPuzzleById(opts.platform, opts.puzzleId);
  if (!puzzle) {
    throw new AppError(404, 'NOT_FOUND', 'Practice puzzle not found.');
  }

  const official = await loadStoredAttempt(
    opts.platform,
    keys.player(puzzle.id, opts.identity.userId)
  );
  if (!official || official.status !== 'finished') {
    throw new AppError(
      403,
      'NOT_FINISHED',
      'Finish this machine first to replay it.'
    );
  }

  const practiceId = `pr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const attemptKey = keys.practice(practiceId, opts.identity.userId);
  await ensureAttemptInitialized({
    platform: opts.platform,
    attemptKey,
    puzzleId: puzzle.id,
    userId: opts.identity.userId,
    dayKey: utcDateKey(),
    isPractice: true,
    ttlSeconds: PRACTICE_TTL_SECONDS,
  });

  return {
    practiceId,
    puzzleId: puzzle.id,
    tier: puzzle.tier,
    starters: [...puzzle.starterIds] as [CardId, CardId, CardId],
    hypothesisOptions: hypothesisChoicesForPuzzle(puzzle),
  };
}

export async function listPracticeSummaries(
  platform: ServerPlatform,
  identity: Identity
): Promise<PracticeSummary[]> {
  if (identity.kind !== 'user') return [];
  const playedIds = await platform.redis.hKeys(
    keys.playerIndex(identity.userId)
  );
  if (playedIds.length === 0) return [];

  const finishedIds = new Set<string>();
  await Promise.all(
    playedIds.map(async (pid) => {
      const attempt = await loadStoredAttempt(
        platform,
        keys.player(pid, identity.userId)
      );
      if (attempt?.status === 'finished') {
        finishedIds.add(pid);
      }
    })
  );
  if (finishedIds.size === 0) return [];

  const summaries: PracticeSummary[] = [];
  getBundledBank().forEach((p, idx) => {
    if (finishedIds.has(p.id)) {
      summaries.push({
        id: p.id,
        dayNumber: idx + 1,
        tier: p.tier,
        trapKind: p.trapKind,
      });
      finishedIds.delete(p.id);
    }
  });

  for (const pid of finishedIds) {
    const custom = await loadPuzzleById(platform, pid);
    if (custom) {
      const matchNum = /\d+/.exec(pid);
      const dayNum = matchNum ? Number.parseInt(matchNum[0], 10) : 0;
      summaries.push({
        id: custom.id,
        dayNumber: Number.isFinite(dayNum) ? dayNum : 0,
        tier: custom.tier,
        trapKind: custom.trapKind,
      });
    }
  }

  return summaries;
}

export async function getPlayerProfile(
  platform: ServerPlatform,
  identity: Extract<Identity, { kind: 'user' }>
): Promise<ProfileData> {
  const [resolved, streak, badges, solvesRaw] = await Promise.all([
    resolvePostPuzzle(platform),
    getStreak(platform, identity.userId),
    platform.redis.hKeys(keys.badges(identity.userId)),
    platform.redis.get(keys.solves(identity.userId)),
  ]);

  return {
    streak: streak.current,
    bestStreak: streak.best,
    solves: Number.parseInt(solvesRaw ?? '0', 10) || 0,
    badges,
    dayNumber: resolved.dayNumber,
    weekday: resolved.weekday,
    tier: resolved.puzzle.tier,
  };
}

export async function shareTraceComment(
  platform: ServerPlatform,
  identity: Extract<Identity, { kind: 'user' }>
): Promise<ShareCommentData> {
  const resolved = await resolvePostPuzzle(platform);
  const attempt = await loadStoredAttempt(
    platform,
    keys.player(resolved.puzzle.id, identity.userId)
  );
  if (!attempt || attempt.status !== 'finished' || !attempt.reveal) {
    throw new AppError(
      403,
      'NOT_FINISHED',
      'Finish today’s puzzle before sharing to the thread.'
    );
  }

  const guardKey = `shared:${resolved.puzzle.id}:${identity.userId}`;
  const acquired = await platform.redis.set(guardKey, '1', { nx: true });
  if (acquired !== 'OK') {
    return {
      posted: false,
      message: 'Already posted today’s trace to this thread.',
    };
  }
  await platform.redis.expire(guardKey, PLAYER_TTL_SECONDS);

  const postId = platform.context.postId;
  if (!postId) {
    await platform.redis.del(guardKey);
    return {
      posted: false,
      message: 'Open a Reddit post to reply directly in the comments.',
    };
  }

  const stickyId =
    (await platform.redis.get(keys.stickyComment(postId))) ??
    (await platform.redis.hGet(keys.day(resolved.dayKey), 'stickyCommentId'));
  const targetParentId = stickyId || postId;

  const text = formatShareCommentText({
    dayNumber: resolved.dayNumber,
    weekday: resolved.weekday,
    solved: attempt.reveal.status === 'solved',
    score: attempt.reveal.score.total,
    firstGuessBroken: attempt.reveal.firstGuessBroken,
    experiments: attempt.experiments,
  });

  try {
    await platform.reddit.submitComment({
      id: targetParentId,
      text,
      runAs: 'USER',
    });
    return {
      posted: true,
      message: 'Posted your spoiler-free trace to the comments under your account!',
    };
  } catch {
    await platform.redis.del(guardKey);
    return {
      posted: false,
      message:
        'Could not post as your Reddit account here (requires User Actions approval on live posts) — copy text below instead.',
    };
  }
}
