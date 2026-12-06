import {
  atomFromId,
  atomId,
  atomToHypothesisLabel,
  encodeLeaderboardScore,
  type ExperimentRecord,
  type Puzzle,
} from '../../shared';
import type {
  AtlasData,
  BeaconPoint,
  CommunityReport,
  LeaderboardEntry,
  ResultsData,
  Settings,
} from '../../shared/api';
import type { ServerPlatform } from '../platform';
import { keys, PLAYER_TTL_SECONDS } from '../redis/keys';

function formatHypothesisLabel(
  optionId: string,
  puzzle: Puzzle
): string {
  if (optionId === 'else') return 'Something else';
  if (optionId === 'none') return 'No idea yet';
  const found = puzzle.hypothesisOptions.find((a) => atomId(a) === optionId);
  if (found) return atomToHypothesisLabel(found);
  const atom = atomFromId(optionId);
  return atom ? atomToHypothesisLabel(atom) : optionId;
}

export async function upsertLeaderboardEntry(opts: {
  readonly platform: ServerPlatform;
  readonly puzzleId: string;
  readonly userId: string;
  readonly solved: boolean;
  readonly score: number;
  readonly experimentsUsed: number;
  readonly finishedAtMs: number;
}): Promise<void> {
  const d = new Date(opts.finishedAtMs);
  const minuteOfDay = d.getUTCHours() * 60 + d.getUTCMinutes();
  const composite = encodeLeaderboardScore({
    solved: opts.solved,
    totalScore: opts.score,
    experimentsUsed: opts.experimentsUsed,
    finishMinuteOfDay: minuteOfDay,
  });
  await opts.platform.redis.zAdd(keys.leaderboard(opts.puzzleId), {
    member: opts.userId,
    score: composite,
  });
  await opts.platform.redis.expire(
    keys.leaderboard(opts.puzzleId),
    PLAYER_TTL_SECONDS
  );
}

export async function recordFinishStats(opts: {
  readonly platform: ServerPlatform;
  readonly puzzle: Puzzle;
  readonly userId: string;
  readonly username: string;
  readonly solved: boolean;
  readonly score: number;
  readonly lockedGuess: string | null;
  readonly experiments: readonly ExperimentRecord[];
  readonly finishedAtMs: number;
  readonly settings: Settings;
}): Promise<void> {
  const { platform, puzzle, userId, username, solved, score, lockedGuess, experiments } =
    opts;
  const pid = puzzle.id;

  const finishersKey = keys.statFinishers(pid);
  const solvedKey = keys.statSolved(pid);
  const solvedExpSumKey = keys.statSolvedExperimentsSum(pid);
  const brokeKey = keys.statCounterBroken(pid);
  const hypKey = keys.statHyp(pid);
  const testedKey = keys.statTested(pid);
  const acceptedKey = keys.statAccepted(pid);
  const firstCounterKey = keys.statFirstCounter(pid);

  await platform.redis.incrBy(finishersKey, 1);
  if (solved) {
    await platform.redis.incrBy(solvedKey, 1);
    if (experiments.length > 0) {
      await platform.redis.incrBy(solvedExpSumKey, experiments.length);
    }
  }
  const firstCounter = experiments.find((e) => e.counterexample);
  if (firstCounter) {
    await platform.redis.incrBy(brokeKey, 1);
    await platform.redis.hIncrBy(
      firstCounterKey,
      String(firstCounter.cardId),
      1
    );
  }

  if (lockedGuess) {
    await platform.redis.hIncrBy(hypKey, lockedGuess, 1);
  }

  for (const exp of experiments) {
    const cid = String(exp.cardId);
    await platform.redis.hIncrBy(testedKey, cid, 1);
    if (exp.verdict === 'accept') {
      await platform.redis.hIncrBy(acceptedKey, cid, 1);
    }
  }

  if (!opts.settings.hideMe) {
    await upsertLeaderboardEntry({
      platform,
      puzzleId: pid,
      userId,
      solved,
      score,
      experimentsUsed: experiments.length,
      finishedAtMs: opts.finishedAtMs,
    });
  }

  if (opts.settings.beacon && !opts.settings.hideMe && firstCounter) {
    await setBeacon(
      platform,
      pid,
      userId,
      username,
      firstCounter.cardId,
      opts.finishedAtMs
    );
  }

  await Promise.all([
    platform.redis.expire(finishersKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(solvedKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(solvedExpSumKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(brokeKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(hypKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(testedKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(acceptedKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(firstCounterKey, PLAYER_TTL_SECONDS),
    platform.redis.expire(keys.leaderboard(pid), PLAYER_TTL_SECONDS),
  ]);
}

export async function setBeacon(
  platform: ServerPlatform,
  puzzleId: string,
  userId: string,
  username: string,
  cardId: number,
  timestampMs: number
): Promise<void> {
  let avatarUrl: string | null = platform.context.snoovatar ?? null;
  if (!avatarUrl) {
    try {
      avatarUrl = (await platform.reddit.getSnoovatarUrl(username)) ?? null;
    } catch {
      avatarUrl = null;
    }
  }

  await platform.redis.zAdd(keys.beacons(puzzleId), {
    member: userId,
    score: timestampMs,
  });
  await platform.redis.hSet(keys.beaconMeta(puzzleId, userId), {
    cardId: String(cardId),
    username,
    avatarUrl: avatarUrl ?? '',
  });
  await platform.redis.expire(keys.beacons(puzzleId), PLAYER_TTL_SECONDS);
  await platform.redis.expire(
    keys.beaconMeta(puzzleId, userId),
    PLAYER_TTL_SECONDS
  );
}

export async function removeBeacon(
  platform: ServerPlatform,
  puzzleId: string,
  userId: string
): Promise<void> {
  await platform.redis.zRem(keys.beacons(puzzleId), [userId]);
  await platform.redis.del(keys.beaconMeta(puzzleId, userId));
}

function decodeLeaderboardComposite(composite: number): {
  solved: boolean;
  score: number;
  experiments: number;
} {
  const solved = composite >= 1_000_000_000;
  const remAfterSolve = composite % 1_000_000_000;
  const score = Math.floor(remAfterSolve / 1_000_000);
  const remAfterScore = remAfterSolve % 1_000_000;
  const unused = Math.floor(remAfterScore / 10_000);
  const experiments = Math.max(0, Math.min(8, 8 - unused));
  return { solved, score, experiments };
}

export async function buildResultsData(opts: {
  readonly platform: ServerPlatform;
  readonly puzzle: Puzzle;
  readonly userId: string;
  readonly streak: number;
  readonly bestStreak: number;
  readonly badges: readonly string[];
}): Promise<ResultsData> {
  const { platform, puzzle, userId } = opts;
  const pid = puzzle.id;

  const [
    finishersRaw,
    solvedRaw,
    solvedExpSumRaw,
    brokeRaw,
    hypMap,
    testedMap,
    topMembers,
    totalLbCount,
    myRankAsc,
  ] = await Promise.all([
    platform.redis.get(keys.statFinishers(pid)),
    platform.redis.get(keys.statSolved(pid)),
    platform.redis.get(keys.statSolvedExperimentsSum(pid)),
    platform.redis.get(keys.statCounterBroken(pid)),
    platform.redis.hGetAll(keys.statHyp(pid)),
    platform.redis.hGetAll(keys.statTested(pid)),
    platform.redis.zRange(keys.leaderboard(pid), 0, 9, {
      by: 'rank',
      reverse: true,
    }),
    platform.redis.zCard(keys.leaderboard(pid)),
    platform.redis.zRank(keys.leaderboard(pid), userId),
  ]);

  const finishers = finishersRaw ? Number.parseInt(finishersRaw, 10) || 0 : 0;
  const solvedCount = solvedRaw ? Number.parseInt(solvedRaw, 10) || 0 : 0;
  const solvedExpSum = solvedExpSumRaw
    ? Number.parseInt(solvedExpSumRaw, 10) || 0
    : 0;
  const brokeCount = brokeRaw ? Number.parseInt(brokeRaw, 10) || 0 : 0;

  let mostPopularExperiment: { cardId: number; count: number } | null = null;
  for (const [cidStr, cntStr] of Object.entries(testedMap)) {
    const cardId = Number.parseInt(cidStr, 10);
    const count = Number.parseInt(cntStr, 10) || 0;
    if (
      Number.isInteger(cardId) &&
      cardId >= 0 &&
      cardId <= 47 &&
      count > (mostPopularExperiment?.count ?? 0)
    ) {
      mostPopularExperiment = { cardId, count };
    }
  }

  let community: CommunityReport | null = null;
  if (finishers >= 10) {
    const entries = Object.entries(hypMap)
      .map(([optionId, countStr]) => ({
        optionId,
        count: Number.parseInt(countStr, 10) || 0,
      }))
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count);

    const totalGuesses = entries.reduce((acc, e) => acc + e.count, 0) || finishers;
    const firstGuess = entries.map((e) => ({
      optionId: e.optionId,
      label: formatHypothesisLabel(e.optionId, puzzle),
      share: Number((e.count / totalGuesses).toFixed(3)),
    }));

    const topWrongEntry = entries.find(
      (e) => e.optionId !== 'none' && e.optionId !== 'else'
    );

    community = {
      finishers,
      solvedRate: Number((solvedCount / finishers).toFixed(3)),
      counterexampleRate: Number((brokeCount / finishers).toFixed(3)),
      avgExperimentsToSolve:
        solvedCount > 0 ? Number((solvedExpSum / solvedCount).toFixed(1)) : null,
      mostPopularExperiment,
      firstGuess,
      topWrong: topWrongEntry
        ? {
            label: formatHypothesisLabel(topWrongEntry.optionId, puzzle),
            share: Number((topWrongEntry.count / totalGuesses).toFixed(3)),
          }
        : null,
    };
  }

  const leaderboard: LeaderboardEntry[] = await Promise.all(
    topMembers.map(async (item, index) => {
      const uname =
        (await platform.redis.get(keys.username(item.member))) ??
        `investigator_${item.member.slice(-4)}`;
      const decoded = decodeLeaderboardComposite(item.score);
      return {
        rank: index + 1,
        username: uname,
        score: decoded.score,
        experiments: decoded.experiments,
        solved: decoded.solved,
      };
    })
  );

  const myRank =
    myRankAsc !== undefined && totalLbCount > 0
      ? totalLbCount - myRankAsc
      : null;

  return {
    community,
    earlyTally: {
      finishers,
      solvedCount,
      brokeCount,
    },
    leaderboard,
    me: {
      rank: myRank,
      streak: opts.streak,
      bestStreak: opts.bestStreak,
      badges: [...opts.badges],
    },
  };
}

export async function buildAtlasData(
  platform: ServerPlatform,
  puzzleId: string
): Promise<AtlasData> {
  const [testedMap, acceptedMap, firstCounterMap, beaconMembers] =
    await Promise.all([
      platform.redis.hGetAll(keys.statTested(puzzleId)),
      platform.redis.hGetAll(keys.statAccepted(puzzleId)),
      platform.redis.hGetAll(keys.statFirstCounter(puzzleId)),
      platform.redis.zRange(keys.beacons(puzzleId), 0, 11, {
        by: 'rank',
        reverse: true,
      }),
    ]);

  const tested: number[] = [];
  const acceptedShare: number[] = [];
  const firstCounter: number[] = [];

  for (let id = 0; id < 48; id++) {
    const key = String(id);
    const t = Number.parseInt(testedMap[key] ?? '0', 10) || 0;
    const a = Number.parseInt(acceptedMap[key] ?? '0', 10) || 0;
    const fc = Number.parseInt(firstCounterMap[key] ?? '0', 10) || 0;
    tested.push(t);
    acceptedShare.push(t > 0 ? Number((a / t).toFixed(3)) : 0);
    firstCounter.push(fc);
  }

  const beacons: BeaconPoint[] = [];
  for (const item of beaconMembers) {
    const meta = await platform.redis.hGetAll(
      keys.beaconMeta(puzzleId, item.member)
    );
    const cardId = Number.parseInt(meta.cardId ?? '', 10);
    if (!Number.isInteger(cardId) || cardId < 0 || cardId > 47) continue;
    beacons.push({
      cardId,
      username: meta.username || `investigator_${item.member.slice(-4)}`,
      avatarUrl: meta.avatarUrl ? meta.avatarUrl : null,
    });
  }

  return {
    tested,
    acceptedShare,
    firstCounter,
    beacons,
  };
}

export async function repairPuzzleRollup(
  platform: ServerPlatform,
  puzzleId: string
): Promise<{ leaderboardCount: number; finishers: number }> {
  const [lbCount, finRaw] = await Promise.all([
    platform.redis.zCard(keys.leaderboard(puzzleId)),
    platform.redis.get(keys.statFinishers(puzzleId)),
  ]);
  const finishers = finRaw ? Number.parseInt(finRaw, 10) || 0 : 0;
  if (lbCount > finishers) {
    await platform.redis.set(keys.statFinishers(puzzleId), String(lbCount));
    return { leaderboardCount: lbCount, finishers: lbCount };
  }
  return { leaderboardCount: lbCount, finishers };
}
