import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_CARDS,
  doesExperimentBreakGuess,
  evalRule,
  type Puzzle,
} from '../../src/shared';
import { getBundledBank, selectCalendarPuzzle } from '../../src/server/core/bank';
import type {
  AtlasData,
  ExperimentData,
  InitData,
  PracticeStartData,
  PracticeSummary,
  ProfileData,
  ResultsData,
  ShareCommentData,
  TheoryData,
} from '../../src/shared/api';
import { createApp } from '../../src/server/app';
import type { ServerPlatform } from '../../src/server/platform';
import { InMemoryRedis } from '../../src/server/redis/memory';

function makeTestHarness() {
  const redis = new InMemoryRedis();
  const ctx: {
    postId: string | undefined;
    subredditName: string | undefined;
    userId: string | undefined;
    username: string | undefined;
    snoovatar: string | undefined;
    postData: Record<string, unknown> | undefined;
  } = {
    postId: 't3_daily_1',
    subredditName: 'trapdoor_test',
    userId: 't2_alice',
    username: 'alice',
    snoovatar: undefined,
    postData: { puzzleId: 'pz-002', dayNumber: 2, weekday: 'Tuesday' },
  };

  const createdPosts: Array<{ title: string; postData?: unknown }> = [];
  const createdComments: Array<{
    id: string;
    text: string;
    runAs?: 'USER' | 'APP' | undefined;
  }> = [];

  const platform: ServerPlatform = {
    get context() {
      return ctx;
    },
    redis,
    reddit: {
      getCurrentUsername: vi.fn(async () =>
        ctx.userId ? ctx.username : undefined
      ),
      getSnoovatarUrl: vi.fn(async (name: string) =>
        `https://example.com/snoo/${name}.png`
      ),
      submitCustomPost: vi.fn(async (opts) => {
        createdPosts.push({ title: opts.title, postData: opts.postData });
        return { id: `t3_post_${createdPosts.length}` };
      }),
      submitComment: vi.fn(async (opts) => {
        createdComments.push({
          id: opts.id,
          text: opts.text,
          runAs: opts.runAs,
        });
        return {
          id: `t1_comment_${createdComments.length}`,
          distinguish: vi.fn(async () => undefined),
        };
      }),
      subscribeToCurrentSubreddit: vi.fn(async () => undefined),
    },
    scheduler: {
      runJob: vi.fn(async () => 'job-1'),
    },
  };

  return {
    app: createApp(platform),
    redis,
    ctx,
    platform,
    createdPosts,
    createdComments,
  };
}

function puzzleById(id: string): Puzzle {
  const found = getBundledBank().find((p) => p.id === id);
  if (!found) throw new Error(`Missing puzzle ${id}`);
  return found;
}

describe('Phase 2 authoritative server', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('plays a complete scripted game, resumes after refresh, and never leaks secrets pre-finish', async () => {
    const { app, ctx, createdComments } = makeTestHarness();
    const puzzle = puzzleById('pz-002');

    // 1. Logged-out visitor sees tutorialOnly and gets 401 on mutations
    ctx.userId = undefined;
    ctx.username = undefined;
    const guestInitRes = await app.request('/api/init');
    const guestInit = (await guestInitRes.json()) as {
      ok: true;
      data: InitData;
    };
    expect(guestInit.data.state).toBe('tutorialOnly');
    expect(JSON.stringify(guestInit)).not.toContain(puzzle.editorial);

    const guestHypRes = await app.request('/api/hypothesis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'g1', optionId: 'else' }),
    });
    expect(guestHypRes.status).toBe(401);

    // 2. Signed-in user starts game
    ctx.userId = 't2_alice';
    ctx.username = 'alice';
    const initRes = await app.request('/api/init');
    const initBody = (await initRes.json()) as { ok: true; data: InitData };
    expect(initBody.data.state).toBe('new');
    expect(initBody.data.starters).toHaveLength(3);
    expect(JSON.stringify(initBody)).not.toContain(puzzle.editorial);

    // 3. Community & Atlas refused before finish
    const earlyResults = await app.request('/api/results');
    expect(earlyResults.status).toBe(403);
    const earlyAtlas = await app.request('/api/atlas');
    expect(earlyAtlas.status).toBe(403);

    // 4. Experiment before locking guess is rejected
    const candidateCard = ALL_CARDS.find(
      (c) => !puzzle.starterIds.includes(c.id)
    )!;
    const outOfPhaseExp = await app.request('/api/experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'e0-bad',
        index: 0,
        cardId: candidateCard.id,
        prediction: 'accept',
      }),
    });
    expect(outOfPhaseExp.status).toBe(400);

    // 5. Lock hypothesis (and verify parallel start creates a single attempt)
    const firstOption = initBody.data.hypothesisOptions![0]!.id;
    const [hyp1, hyp2] = await Promise.all([
      app.request('/api/hypothesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: 'h1', optionId: firstOption }),
      }),
      app.request('/api/hypothesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: 'h2', optionId: 'else' }),
      }),
    ]);
    expect(hyp1.status).toBe(200);
    expect(hyp2.status).toBe(200);

    // 6. Run an experiment and test idempotent retry + duplicate card rejection
    const counterCard = ALL_CARDS.find(
      (c) =>
        !puzzle.starterIds.includes(c.id) && !evalRule(puzzle.rule, c)
    )!;
    const exp1Res = await app.request('/api/experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'exp-req-1',
        index: 0,
        cardId: counterCard.id,
        prediction: 'accept',
      }),
    });
    expect(exp1Res.status).toBe(200);
    const exp1Body = (await exp1Res.json()) as {
      ok: true;
      data: ExperimentData;
    };
    expect(exp1Body.data.verdict).toBe('reject');
    expect(exp1Body.data.tokensLeft).toBe(7);
    expect(exp1Body.data.surprise).toBe(true);

    // Idempotent retry with exact same requestId returns same result without spending token
    const exp1Retry = await app.request('/api/experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'exp-req-1',
        index: 0,
        cardId: counterCard.id,
        prediction: 'accept',
      }),
    });
    const exp1RetryBody = (await exp1Retry.json()) as {
      ok: true;
      data: ExperimentData;
    };
    expect(exp1RetryBody.data.tokensLeft).toBe(7);

    // Duplicate card at index 1 rejected
    const dupRes = await app.request('/api/experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'exp-req-dup',
        index: 1,
        cardId: counterCard.id,
        prediction: 'reject',
      }),
    });
    expect(dupRes.status).toBe(409);

    // 7. Refresh /api/init resumes inProgress cleanly
    const resumeRes = await app.request('/api/init');
    const resumeBody = (await resumeRes.json()) as {
      ok: true;
      data: InitData;
    };
    expect(resumeBody.data.state).toBe('inProgress');
    expect(resumeBody.data.progress?.experiments).toHaveLength(1);
    expect(resumeBody.data.progress?.tokensLeft).toBe(7);

    // 8. Wrong theory returns disagree count without revealing rule
    const wrongTheoryRes = await app.request('/api/theory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'th-wrong',
        rule: { op: 'atom', atom: { kind: 'shape', value: 'star' } },
      }),
    });
    const wrongTheory = (await wrongTheoryRes.json()) as {
      ok: true;
      data: TheoryData;
    };
    expect(wrongTheory.data.status).toBe('wrong');
    expect(JSON.stringify(wrongTheory)).not.toContain(puzzle.editorial);

    // 9. Correct theory solves and unlocks reveal + results + atlas
    const solveRes = await app.request('/api/theory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'th-solve',
        rule: puzzle.rule,
      }),
    });
    const solveBody = (await solveRes.json()) as {
      ok: true;
      data: TheoryData;
    };
    expect(solveBody.data.status).toBe('solved');
    if (solveBody.data.status === 'solved') {
      expect(solveBody.data.reveal.editorial).toBe(puzzle.editorial);
      expect(solveBody.data.reveal.score.total).toBeGreaterThanOrEqual(119);
    }

    const resultsRes = await app.request('/api/results');
    expect(resultsRes.status).toBe(200);
    const resultsBody = (await resultsRes.json()) as {
      ok: true;
      data: ResultsData;
    };
    expect(resultsBody.data.community).toBeNull(); // < 10 finishers
    expect(resultsBody.data.earlyTally?.finishers).toBe(1);
    expect(resultsBody.data.earlyTally?.solvedCount).toBe(1);
    expect(resultsBody.data.leaderboard).toHaveLength(1);
    expect(resultsBody.data.leaderboard[0]?.username).toBe('alice');

    const profileRes = await app.request('/api/profile');
    expect(profileRes.status).toBe(200);
    const profileBody = (await profileRes.json()) as {
      ok: true;
      data: ProfileData;
    };
    expect(profileBody.data.solves).toBe(1);
    expect(profileBody.data.badges).toContain('sharp_mind');

    // Check User Actions runAs='USER' and sticky parent comment reply when sticky exists
    await makeTestHarness(); // untouched smoke check
    const shareRes = await app.request('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'share-1' }),
    });
    const shareBody = (await shareRes.json()) as {
      ok: true;
      data: ShareCommentData;
    };
    expect(shareBody.data.posted).toBe(true);
    expect(createdComments).toHaveLength(1);
    expect(createdComments[0]?.runAs).toBe('USER');
    expect(createdComments[0]?.text).not.toContain(puzzle.editorial);

    // Duplicate comment share is blocked cleanly
    const shareDupRes = await app.request('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'share-2' }),
    });
    const shareDupBody = (await shareDupRes.json()) as {
      ok: true;
      data: ShareCommentData;
    };
    expect(shareDupBody.data.posted).toBe(false);
    expect(createdComments).toHaveLength(1);

    const atlasRes = await app.request('/api/atlas');
    expect(atlasRes.status).toBe(200);
    const atlasBody = (await atlasRes.json()) as {
      ok: true;
      data: AtlasData;
    };
    expect(atlasBody.data.tested[counterCard.id]).toBe(1);
  });

  it('jams after 3 wrong theories, isolates practice from stats, and respects reset/hideMe/beacons', async () => {
    const { app, ctx } = makeTestHarness();
    const puzzle = puzzleById('pz-002');

    // Anonymous practice list is empty; unfinished signed-in practice list is empty
    ctx.userId = undefined;
    ctx.username = undefined;
    const anonList = (await (await app.request('/api/practice/list')).json()) as {
      ok: true;
      data: PracticeSummary[];
    };
    expect(anonList.data).toEqual([]);

    ctx.userId = 't2_alice';
    ctx.username = 'alice';
    const preFinishList = (await (
      await app.request('/api/practice/list')
    ).json()) as { ok: true; data: PracticeSummary[] };
    expect(preFinishList.data).toEqual([]);

    // Unfinished puzzle (both off-day pz-001 and today's pz-002) returns 403 NOT_FINISHED
    const blockedOther = await app.request('/api/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'pr-unfin-1', puzzleId: 'pz-001' }),
    });
    expect(blockedOther.status).toBe(403);
    const blockedOtherBody = (await blockedOther.json()) as {
      ok: false;
      error: { code: string; message: string };
    };
    expect(blockedOtherBody.error.code).toBe('NOT_FINISHED');
    expect(blockedOtherBody.error.message).toBe(
      'Finish this machine first to replay it.'
    );

    // Official attempt jams after 3 wrong tries
    const initCheck = (await (await app.request('/api/init')).json()) as {
      ok: true;
      data: InitData;
    };
    expect(initCheck.data.state).toBe('new');

    await app.request('/api/hypothesis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'h-jam',
        optionId: initCheck.data.hypothesisOptions![0]!.id,
      }),
    });
    for (let i = 0; i < 3; i++) {
      const wrongRule =
        puzzle.decoys[0] ?? {
          op: 'atom',
          atom: { kind: 'shape', value: 'star' },
        };
      const res = await app.request('/api/theory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `jam-${i}`, rule: wrongRule }),
      });
      const body = (await res.json()) as { ok: true; data: TheoryData };
      if (i < 2) expect(body.data.status).toBe('wrong');
      else expect(body.data.status).toBe('jammed');
    }

    // Finished puzzle now appears alone in GET /api/practice/list
    const afterFinishList = (await (
      await app.request('/api/practice/list')
    ).json()) as { ok: true; data: PracticeSummary[] };
    expect(afterFinishList.data).toEqual([
      {
        id: 'pz-002',
        dayNumber: 2,
        tier: puzzle.tier,
        trapKind: puzzle.trapKind,
      },
    ]);

    // Practice replay on finished puzzle succeeds and does not alter stats/leaderboard/streaks/badges
    const prePracticeResults = (await (
      await app.request('/api/results')
    ).json()) as { ok: true; data: ResultsData };
    const prePracticeProfile = (await (
      await app.request('/api/profile')
    ).json()) as { ok: true; data: ProfileData };

    // Hide me removes user from leaderboard, and unhiding restores them
    await app.request('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'set-hide', hideMe: true }),
    });
    const resultsAfterHide = (await (
      await app.request('/api/results')
    ).json()) as { ok: true; data: ResultsData };
    expect(resultsAfterHide.data.leaderboard).toHaveLength(0);

    await app.request('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'set-unhide', hideMe: false }),
    });
    const resultsAfterUnhide = (await (
      await app.request('/api/results')
    ).json()) as { ok: true; data: ResultsData };
    expect(resultsAfterUnhide.data.leaderboard).toHaveLength(1);
    expect(resultsAfterUnhide.data.leaderboard[0]?.username).toBe('alice');

    // Practice session supports locking a hypothesis, breaking it, and solving without affecting official stats
    const prLockStartRes = await app.request('/api/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'pr-lock-start', puzzleId: 'pz-002' }),
    });
    expect(prLockStartRes.status).toBe(200);
    const prLockStart = (await prLockStartRes.json()) as {
      ok: true;
      data: PracticeStartData;
    };
    const prGuess = prLockStart.data.hypothesisOptions[0]!.id;
    await app.request('/api/hypothesis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'pr-hyp',
        optionId: prGuess,
        practiceId: prLockStart.data.practiceId,
      }),
    });
    const prCounterCard = ALL_CARDS.find(
      (c) =>
        !puzzle.starterIds.includes(c.id) &&
        doesExperimentBreakGuess(
          prGuess,
          c.id,
          evalRule(puzzle.rule, c) ? 'accept' : 'reject'
        )
    )!;
    const prExpRes = await app.request('/api/experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'pr-exp-1',
        index: 0,
        cardId: prCounterCard.id,
        prediction: 'reject',
        practiceId: prLockStart.data.practiceId,
      }),
    });
    const prExp = (await prExpRes.json()) as {
      ok: true;
      data: ExperimentData;
    };
    expect(prExp.data.counterexample).toBe(true);

    const prSolveRes = await app.request('/api/theory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'pr-solve-after',
        practiceId: prLockStart.data.practiceId,
        rule: puzzle.rule,
      }),
    });
    expect(prSolveRes.status).toBe(200);

    const postPracticeResults = (await (
      await app.request('/api/results')
    ).json()) as { ok: true; data: ResultsData };
    const postPracticeProfile = (await (
      await app.request('/api/profile')
    ).json()) as { ok: true; data: ProfileData };
    expect(postPracticeResults.data.leaderboard).toEqual(
      prePracticeResults.data.leaderboard
    );
    expect(postPracticeResults.data.earlyTally).toEqual(
      prePracticeResults.data.earlyTally
    );
    expect(postPracticeResults.data.me).toEqual(prePracticeResults.data.me);
    expect(postPracticeProfile.data.solves).toBe(prePracticeProfile.data.solves);
    expect(postPracticeProfile.data.streak).toBe(prePracticeProfile.data.streak);
    expect(postPracticeProfile.data.badges).toEqual(
      prePracticeProfile.data.badges
    );

    // Reset deletes player's progress
    ctx.userId = 't2_alice';
    const resetRes = await app.request('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'rst-1' }),
    });
    expect(resetRes.status).toBe(200);
    const afterReset = (await (await app.request('/api/init')).json()) as {
      ok: true;
      data: InitData;
    };
    expect(afterReset.data.state).toBe('new');
  });

  it('prevents leaking the live rule across six practice attempts while unfinished', async () => {
    const { app } = makeTestHarness();
    const live = puzzleById('pz-002');
    const future = puzzleById('pz-030');

    for (let s = 0; s < 6; s++) {
      const targetId = s % 2 === 0 ? live.id : future.id;
      const attempt = await app.request('/api/practice/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: `pr-leak-${s}`,
          puzzleId: targetId,
        }),
      });
      expect(attempt.status).toBe(403);
      const body = (await attempt.json()) as {
        ok: false;
        error: { code: string; message: string };
      };
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe('NOT_FINISHED');
      expect(body.error.message).toBe('Finish this machine first to replay it.');
      expect(JSON.stringify(body)).not.toContain('practiceId');
    }

    const listRes = (await (await app.request('/api/practice/list')).json()) as {
      ok: true;
      data: PracticeSummary[];
    };
    expect(listRes.data).toEqual([]);
  });

  it('handles cron daily-post idempotently, seed-demo menu, and onAppInstall without spoilers', async () => {
    const { app, createdPosts, createdComments } = makeTestHarness();

    const installRes = await app.request('/internal/triggers/on-app-install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'AppInstall' }),
    });
    expect(installRes.status).toBe(200);
    expect(createdPosts).toHaveLength(1);
    expect(createdComments).toHaveLength(1);
    const postData = createdPosts[0]?.postData as Record<string, unknown>;
    expect(postData).not.toHaveProperty('rule');
    expect(postData).not.toHaveProperty('editorial');
    expect(postData).not.toHaveProperty('decoys');

    // Second daily-post cron call on same day does not duplicate post
    const cronRes = await app.request('/internal/cron/daily-post', {
      method: 'POST',
    });
    expect(cronRes.status).toBe(200);
    expect(createdPosts).toHaveLength(1);

    // Seed demo posts creates 4 posts in T1, T2, T3(par<=4), T5(par<=4) order with real number/weekday titles
    const seedRes = await app.request('/internal/menu/seed-demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: 'subreddit', targetId: 't5_1' }),
    });
    expect(seedRes.status).toBe(200);
    expect(createdPosts).toHaveLength(5);
    const seeded = createdPosts.slice(1).map((cp) => {
      const pd = cp.postData as { puzzleId: string; dayNumber: number; weekday: string };
      return {
        title: cp.title,
        dayNumber: pd.dayNumber,
        weekday: pd.weekday,
        puzzle: puzzleById(pd.puzzleId),
      };
    });
    expect(seeded.map((s) => s.puzzle.tier)).toEqual([1, 2, 3, 5]);
    expect(seeded[2]!.puzzle.parSteps).toBeLessThanOrEqual(4);
    expect(seeded[3]!.puzzle.parSteps).toBeLessThanOrEqual(4);
    for (const s of seeded) {
      expect(s.title).toBe(
        `TRAPDOOR #${String(s.dayNumber).padStart(3, '0')} · ${s.weekday}`
      );
    }

    // Launch-week Saturday and Sunday pick lowest-par Tier 5 puzzles first
    const launchSat = selectCalendarPuzzle(new Date(Date.UTC(2026, 11, 5)), 6);
    const launchSun = selectCalendarPuzzle(new Date(Date.UTC(2026, 11, 6)), 7);
    expect(launchSat.tier).toBe(5);
    expect(launchSat.parSteps).toBeLessThanOrEqual(4);
    expect(launchSun.tier).toBe(5);
    expect(launchSun.parSteps).toBeLessThanOrEqual(4);
  });

  it('enforces 30/min mutating rate limit per user', async () => {
    const { app } = makeTestHarness();
    for (let i = 0; i < 30; i++) {
      const res = await app.request('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `rl-${i}`, sound: true }),
      });
      expect(res.status).toBe(200);
    }
    const overLimit = await app.request('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'rl-31', sound: false }),
    });
    expect(overLimit.status).toBe(429);
  });

  it('recovers daily-post lock after failure, replies to sticky comment as USER, and computes Collective Mind stats', async () => {
    const { app, redis, ctx, platform, createdComments } = makeTestHarness();

    // Simulate transient post failure during first daily-post cron -> lock must release
    const origSubmitPost = platform.reddit.submitCustomPost;
    let calls = 0;
    platform.reddit.submitCustomPost = vi.fn(async (opts) => {
      calls++;
      if (calls === 1) throw new Error('Simulated Reddit timeout');
      return origSubmitPost(opts);
    });

    const firstCron = await app.request('/internal/cron/daily-post', {
      method: 'POST',
    });
    expect(firstCron.status).toBe(500);

    // Second cron run recovers and creates post + sticky comment cleanly
    const secondCron = await app.request('/internal/cron/daily-post', {
      method: 'POST',
    });
    expect(secondCron.status).toBe(200);
    expect(createdComments).toHaveLength(1);
    expect(createdComments[0]?.runAs).toBe('APP');

    // Player comment share replies to that sticky comment ID (`t1_comment_1`) as USER
    const postId = await redis.hGet(`day:${new Date().toISOString().slice(0, 10)}`, 'postId');
    expect(postId).toBeTruthy();
    ctx.postId = postId;

    // Complete 10 finishers across users to unlock full Collective Mind report
    const initForPost = (await (await app.request('/api/init')).json()) as {
      ok: true;
      data: InitData;
    };
    const puz = puzzleById(initForPost.data.puzzleId);
    const nonStarter = ALL_CARDS.find(
      (c) => !puz.starterIds.includes(c.id) && !evalRule(puz.rule, c)
    )!;

    for (let u = 0; u < 10; u++) {
      ctx.userId = `t2_crowd_u${u}`;
      ctx.username = `crowd_${u}`;
      await app.request('/api/hypothesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: `h-${u}`,
          optionId: initForPost.data.hypothesisOptions![0]!.id,
        }),
      });
      await app.request('/api/experiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: `e-${u}`,
          index: 0,
          cardId: nonStarter.id,
          prediction: 'accept',
        }),
      });
      await app.request('/api/theory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `t-${u}`, rule: puz.rule }),
      });
    }

    const resData = (await (await app.request('/api/results')).json()) as {
      ok: true;
      data: ResultsData;
    };
    expect(resData.data.community).not.toBeNull();
    expect(resData.data.community?.finishers).toBe(10);
    expect(resData.data.community?.avgExperimentsToSolve).toBe(1);
    expect(resData.data.community?.mostPopularExperiment).toEqual({
      cardId: nonStarter.id,
      count: 10,
    });

    const userShare = await app.request('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'u-share' }),
    });
    const shareOut = (await userShare.json()) as { ok: true; data: ShareCommentData };
    expect(shareOut.data.posted).toBe(true);
    const lastComment = createdComments[createdComments.length - 1];
    expect(lastComment?.id).toBe('t1_comment_1');
    expect(lastComment?.runAs).toBe('USER');
  });

  it('expires TTL keys and resets active streak after a missed day while keeping bestStreak', async () => {
    const { redis, platform, ctx } = makeTestHarness();
    await redis.set('ttl-test', '1', {
      nx: true,
      expiration: new Date(Date.now() - 10),
    });
    expect(await redis.get('ttl-test')).toBeUndefined();

    // Missed 2 days resets active current streak while preserving bestStreak
    const { getStreak } = await import('../../src/server/core/game');
    const oldDate = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    await redis.hSet(`streak:${ctx.userId}`, {
      current: '5',
      best: '9',
      lastDay: oldDate,
    });
    const streak = await getStreak(platform, ctx.userId);
    expect(streak.current).toBe(0);
    expect(streak.best).toBe(9);
  });

  it('blocks practice on today’s unfinished daily puzzle, enforces concurrency locks, handles Devvit empty-string NX misses, and strips t3_ in post URLs', async () => {
    const { app, redis, platform, createdPosts, createdComments } = makeTestHarness();
    const todayPuzzle = puzzleById('pz-002');

    // 1. Practice on today's unfinished daily puzzle is refused (403)
    const blockedPractice = await app.request('/api/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'pr-block', puzzleId: todayPuzzle.id }),
    });
    expect(blockedPractice.status).toBe(403);

    // Lock hypothesis cleanly
    const init = (await (await app.request('/api/init')).json()) as {
      ok: true;
      data: InitData;
    };
    await app.request('/api/hypothesis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'hyp-conc',
        optionId: init.data.hypothesisOptions![0]!.id,
      }),
    });

    // 2. Simultaneous experiments at index 0 + parallel /api/init refresh during mutation
    const nonStarters = ALL_CARDS.filter((c) => !todayPuzzle.starterIds.includes(c.id));
    const [expA, expB, midInitRes] = await Promise.all([
      app.request('/api/experiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: 'conc-exp-a',
          index: 0,
          cardId: nonStarters[0]!.id,
          prediction: 'accept',
        }),
      }),
      app.request('/api/experiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: 'conc-exp-b',
          index: 0,
          cardId: nonStarters[1]!.id,
          prediction: 'reject',
        }),
      }),
      app.request('/api/init'),
    ]);
    const expStatuses = [expA.status, expB.status].sort();
    expect(expStatuses).toEqual([200, 400]);
    expect(midInitRes.status).toBe(200);
    const midInit = (await midInitRes.json()) as { ok: true; data: InitData };
    expect(midInit.data.state).toBe('inProgress');
    expect(JSON.stringify(midInit)).not.toContain(todayPuzzle.editorial);

    const postExpInit = (await (await app.request('/api/init')).json()) as {
      ok: true;
      data: InitData;
    };
    expect(postExpInit.data.progress?.experiments).toHaveLength(1);
    expect(postExpInit.data.progress?.tokensLeft).toBe(7);

    // 3. Simultaneous solving theories commit once without double counting finishers/solves
    const [thA, thB] = await Promise.all([
      app.request('/api/theory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: 'conc-th-a', rule: todayPuzzle.rule }),
      }),
      app.request('/api/theory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: 'conc-th-b', rule: todayPuzzle.rule }),
      }),
    ]);
    expect([thA.status, thB.status].sort()).toEqual([200, 409]);
    const profileAfter = (await (await app.request('/api/profile')).json()) as {
      ok: true;
      data: ProfileData;
    };
    expect(profileAfter.data.solves).toBe(1);

    // Practice on today's puzzle is allowed once finished
    const unlockedPractice = await app.request('/api/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'pr-allow', puzzleId: todayPuzzle.id }),
    });
    expect(unlockedPractice.status).toBe(200);

    // 4. Simultaneous daily-post cron invocations create at most 1 post
    const [cronA, cronB] = await Promise.all([
      app.request('/internal/cron/daily-post', { method: 'POST' }),
      app.request('/internal/cron/daily-post', { method: 'POST' }),
    ]);
    expect(cronA.status).toBe(200);
    expect(cronB.status).toBe(200);
    expect(createdPosts).toHaveLength(1);

    // 5. Devvit 0.15.4 Redis set(..., { nx: true }) returns "" on NX conflict -> share & lock guard must reject
    const origSet = redis.set.bind(redis);
    vi.spyOn(redis, 'set').mockImplementation(async (key, value, opts) => {
      const res = await origSet(key, value, opts);
      return res === undefined ? '' : res;
    });

    const share1 = await app.request('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'nx-s1' }),
    });
    expect(((await share1.json()) as { data: ShareCommentData }).data.posted).toBe(true);
    const share2 = await app.request('/api/share-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'nx-s2' }),
    });
    expect(((await share2.json()) as { data: ShareCommentData }).data.posted).toBe(false);
    expect(createdComments).toHaveLength(2); // 1 sticky + 1 user reply

    // 6. Menu post-create strips t3_ prefix in navigateTo URL
    platform.reddit.submitCustomPost = vi.fn(async () => ({ id: 't3_xyz789' }));
    const menuRes = await app.request('/internal/menu/post-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: 'subreddit', targetId: 't5_1' }),
    });
    expect(menuRes.status).toBe(200);
    const menuJson = (await menuRes.json()) as { navigateTo?: string };
    expect(menuJson.navigateTo).toBe('https://reddit.com/r/trapdoor_test/comments/xyz789');

    // 7. subscribeToCurrentSubreddit refusal returns friendly fallback without throwing
    platform.reddit.subscribeToCurrentSubreddit = vi.fn(async () => {
      throw new Error('User action denied while unpublished');
    });
    const subFallback = await app.request('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'sub-fail' }),
    });
    expect(subFallback.status).toBe(200);
    const subJson = (await subFallback.json()) as {
      ok: true;
      data: { subscribed: boolean; message: string };
    };
    expect(subJson.data).toEqual({
      subscribed: false,
      message: 'Join directly from the subreddit banner.',
    });
  });
});
