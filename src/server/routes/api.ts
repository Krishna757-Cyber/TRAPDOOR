import type { Context } from 'hono';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  ExperimentRequestSchema,
  HypothesisRequestSchema,
  PracticeStartRequestSchema,
  ResetRequestSchema,
  SettingsRequestSchema,
  ShareCommentRequestSchema,
  SubscribeRequestSchema,
  TheoryRequestSchema,
  type ApiErrorCode,
  type ApiResult,
  type SubscribeData,
} from '../../shared/api';
import {
  AppError,
  getAtlasForPlayer,
  getInitData,
  getPlayerProfile,
  getResultsForPlayer,
  listPracticeSummaries,
  lockHypothesis,
  resetPlayerData,
  runExperiment,
  shareTraceComment,
  startPracticeSession,
  submitTheory,
  updateSettings,
} from '../core/game';
import {
  enforceRateLimit,
  readIdempotentResponse,
  resolveIdentity,
  storeIdempotentResponse,
} from '../core/identity';
import type { ServerPlatform } from '../platform';

function errorResponse(
  c: Context,
  status: number,
  code: ApiErrorCode,
  message: string
) {
  return c.json<ApiResult<never>>(
    { ok: false, error: { code, message } },
    status as 400 | 401 | 403 | 404 | 409 | 429 | 500
  );
}

function handleCaughtError(c: Context, route: string, err: unknown) {
  if (err instanceof AppError) {
    return errorResponse(c, err.status, err.code, err.message);
  }
  console.error(`${route} error:`, err);
  return errorResponse(
    c,
    500,
    'INTERNAL',
    'Something jammed. Tap to retry.'
  );
}

async function runIdempotentMutation<TInput extends { requestId: string }, TData>(
  c: Context,
  platform: ServerPlatform,
  route: string,
  schema: z.ZodType<TInput>,
  handler: (
    userId: string,
    username: string,
    input: TInput
  ) => Promise<TData>
) {
  const startedAt = Date.now();
  try {
    const identity = await resolveIdentity(platform);
    if (identity.kind !== 'user') {
      return errorResponse(
        c,
        401,
        'UNAUTHENTICATED',
        'Log in to Reddit to play today’s machine.'
      );
    }

    const allowed = await enforceRateLimit(platform, identity.userId);
    if (!allowed) {
      return errorResponse(
        c,
        429,
        'RATE_LIMITED',
        'Too many requests. Wait a moment and try again.'
      );
    }

    const rawBody: unknown = await c.req.json().catch(() => null);
    const parsed = schema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(c, 400, 'BAD_REQUEST', 'Invalid request payload.');
    }

    const cached = await readIdempotentResponse(
      platform,
      identity.userId,
      `${route}:${parsed.data.requestId}`
    );
    if (cached) {
      return new Response(cached, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const data = await handler(
      identity.userId,
      identity.username,
      parsed.data
    );
    const payload: ApiResult<TData> = { ok: true, data };
    const serialized = JSON.stringify(payload);
    await storeIdempotentResponse(
      platform,
      identity.userId,
      `${route}:${parsed.data.requestId}`,
      serialized
    );

    console.info(
      JSON.stringify({
        route,
        requestId: parsed.data.requestId,
        userId: identity.userId,
        durationMs: Date.now() - startedAt,
      })
    );

    return new Response(serialized, {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return handleCaughtError(c, route, err);
  }
}

export const createApiRouter = (platform: ServerPlatform): Hono => {
  const api = new Hono();

  api.get('/init', async (c) => {
    const startedAt = Date.now();
    try {
      const identity = await resolveIdentity(platform);
      const data = await getInitData(platform, identity);
      console.info(
        JSON.stringify({
          route: 'GET /api/init',
          userId: identity.kind === 'user' ? identity.userId : null,
          durationMs: Date.now() - startedAt,
        })
      );
      return c.json<ApiResult<typeof data>>({ ok: true, data });
    } catch (err) {
      return handleCaughtError(c, 'GET /api/init', err);
    }
  });

  api.post('/hypothesis', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/hypothesis',
      HypothesisRequestSchema,
      async (userId, username, input) =>
        lockHypothesis({
          platform,
          identity: { kind: 'user', userId, username },
          optionId: input.optionId,
          ...(input.practiceId ? { practiceId: input.practiceId } : {}),
        })
    );
  });

  api.post('/experiment', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/experiment',
      ExperimentRequestSchema,
      async (userId, username, input) =>
        runExperiment({
          platform,
          identity: { kind: 'user', userId, username },
          index: input.index,
          cardId: input.cardId,
          prediction: input.prediction,
          ...(input.practiceId ? { practiceId: input.practiceId } : {}),
        })
    );
  });

  api.post('/theory', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/theory',
      TheoryRequestSchema,
      async (userId, username, input) =>
        submitTheory({
          platform,
          identity: { kind: 'user', userId, username },
          rule: input.rule,
          ...(input.practiceId ? { practiceId: input.practiceId } : {}),
        })
    );
  });

  api.get('/results', async (c) => {
    const startedAt = Date.now();
    try {
      const identity = await resolveIdentity(platform);
      if (identity.kind !== 'user') {
        return errorResponse(
          c,
          401,
          'UNAUTHENTICATED',
          'Log in to Reddit to view community results.'
        );
      }
      const data = await getResultsForPlayer(platform, identity);
      console.info(
        JSON.stringify({
          route: 'GET /api/results',
          userId: identity.userId,
          durationMs: Date.now() - startedAt,
        })
      );
      return c.json<ApiResult<typeof data>>({ ok: true, data });
    } catch (err) {
      return handleCaughtError(c, 'GET /api/results', err);
    }
  });

  api.get('/atlas', async (c) => {
    const startedAt = Date.now();
    try {
      const identity = await resolveIdentity(platform);
      if (identity.kind !== 'user') {
        return errorResponse(
          c,
          401,
          'UNAUTHENTICATED',
          'Log in to Reddit to view the Collective Atlas.'
        );
      }
      const data = await getAtlasForPlayer(platform, identity);
      console.info(
        JSON.stringify({
          route: 'GET /api/atlas',
          userId: identity.userId,
          durationMs: Date.now() - startedAt,
        })
      );
      return c.json<ApiResult<typeof data>>({ ok: true, data });
    } catch (err) {
      return handleCaughtError(c, 'GET /api/atlas', err);
    }
  });

  api.post('/settings', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/settings',
      SettingsRequestSchema,
      async (userId, username, input) => {
        const { requestId: _reqId, ...patch } = input;
        return updateSettings(platform, userId, username, patch);
      }
    );
  });

  api.post('/reset', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/reset',
      ResetRequestSchema,
      async (userId) => {
        await resetPlayerData(platform, userId);
        return { reset: true };
      }
    );
  });

  api.get('/practice/list', async (c) => {
    try {
      const identity = await resolveIdentity(platform);
      const list = await listPracticeSummaries(platform, identity);
      return c.json<ApiResult<typeof list>>({ ok: true, data: list });
    } catch (err) {
      return handleCaughtError(c, 'GET /api/practice/list', err);
    }
  });

  api.post('/practice/start', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/practice/start',
      PracticeStartRequestSchema,
      async (userId, username, input) =>
        startPracticeSession({
          platform,
          identity: { kind: 'user', userId, username },
          puzzleId: input.puzzleId,
        })
    );
  });

  api.post('/subscribe', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/subscribe',
      SubscribeRequestSchema,
      async () => {
        try {
          await platform.reddit.subscribeToCurrentSubreddit();
          const res: SubscribeData = {
            subscribed: true,
            message: 'Subscribed to subreddit.',
          };
          return res;
        } catch {
          const res: SubscribeData = {
            subscribed: false,
            message: 'Join directly from the subreddit banner.',
          };
          return res;
        }
      }
    );
  });

  api.get('/profile', async (c) => {
    try {
      const identity = await resolveIdentity(platform);
      if (identity.kind !== 'user') {
        return errorResponse(
          c,
          401,
          'UNAUTHENTICATED',
          'Log in to Reddit to view your field dossier.'
        );
      }
      const data = await getPlayerProfile(platform, identity);
      return c.json<ApiResult<typeof data>>({ ok: true, data });
    } catch (err) {
      return handleCaughtError(c, 'GET /api/profile', err);
    }
  });

  api.post('/share-comment', async (c) => {
    return runIdempotentMutation(
      c,
      platform,
      'POST /api/share-comment',
      ShareCommentRequestSchema,
      async (userId, username) =>
        shareTraceComment(platform, { kind: 'user', userId, username })
    );
  });

  return api;
};
