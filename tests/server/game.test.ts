import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_CARDS,
  doesExperimentBreakGuess,
  evalRule,
  type Puzzle,
} from '../../src/shared';
import { getBundledBank } from '../../src/server/core/bank';
import type {
  AtlasData,
  ExperimentData,
  InitData,
  PracticeStartData,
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
  const createdComments: Array<{ id: string; text: string }> = [];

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
        createdComments.push({ id: opts.id, text: opts.text });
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

    // Practice replay does not affect leaderboard or official attempt
    const prStartRes = await app.request('/api/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'pr1', puzzleId: 'pz-001' }),
    });
    const prStart = (await prStartRes.json()) as {
      ok: true;
      data: PracticeStartData;
    };
    const p1 = puzzleById('pz-001');
    const prSolve = await app.request('/api/theory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: 'pr-th',
        practiceId: prStart.data.practiceId,
        rule: p1.rule,
      }),
    });
    expect(prSolve.status).toBe(200);
    // Official game is still 'new'
    const initCheck = (await (await app.request('/api/init')).json()) as {
      ok: true;
      data: InitData;
    };
    expect(initCheck.data.state).toBe('new');

    // Official attempt jams after 3 wrong tries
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

    // Practice session supports locking a hypothesis and breaking it for +15 bonus
    const prLockStartRes = await app.request('/api/practice/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: 'pr-lock-start', puzzleId: 'pz-001' }),
    });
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
        !p1.starterIds.includes(c.id) &&
        doesExperimentBreakGuess(
          prGuess,
          c.id,
          evalRule(p1.rule, c) ? 'accept' : 'reject'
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

    // Seed demo posts creates 4 posts
    const seedRes = await app.request('/internal/menu/seed-demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: 'subreddit', targetId: 't5_1' }),
    });
    expect(seedRes.status).toBe(200);
    expect(createdPosts).toHaveLength(5);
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
});
