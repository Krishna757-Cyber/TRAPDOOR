import { AsyncLocalStorage } from 'node:async_hooks';
import { Hono } from 'hono';
import { handle } from 'hono/vercel';
import { ensureBankLoaded } from '../src/server/core/bank';
import type { ServerPlatform } from '../src/server/platform';
import { InMemoryRedis } from '../src/server/redis/memory';
import { createApiRouter } from '../src/server/routes/api';

type ReqIdentity = {
  readonly userId: string;
  readonly username: string;
};

const reqStorage = new AsyncLocalStorage<ReqIdentity>();

const globalStore = globalThis as typeof globalThis & {
  __trapdoorVercelRedis?: InMemoryRedis;
  __trapdoorVercelApp?: Hono;
};

const redis = (globalStore.__trapdoorVercelRedis ??= new InMemoryRedis());

function parseCookieUid(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === 'trapdoor_uid' && v && /^t2_web_[a-z0-9]+$/i.test(v)) {
      return v;
    }
  }
  return null;
}

const vercelPlatform: ServerPlatform = {
  get context() {
    const reqCtx = reqStorage.getStore();
    return {
      postId: 't3_vercel_preview',
      subredditName: 'trapdoor_preview',
      userId: reqCtx?.userId,
      username: reqCtx?.username,
      snoovatar: undefined,
    };
  },
  redis,
  reddit: {
    async getCurrentUsername() {
      return reqStorage.getStore()?.username;
    },
    async getSnoovatarUrl() {
      return undefined;
    },
    async submitCustomPost() {
      return { id: `t3_preview_${Date.now()}` };
    },
    async submitComment(opts) {
      return { id: `t1_preview_${Date.now()}_${opts.id}` };
    },
    async subscribeToCurrentSubreddit() {
      // Not available outside Reddit WebView
    },
  },
  scheduler: {
    async runJob() {
      return 'preview_noop';
    },
  },
};

function getApp(): Hono {
  if (globalStore.__trapdoorVercelApp) {
    return globalStore.__trapdoorVercelApp;
  }
  const root = new Hono();
  root.use('/api/*', async (c, next) => {
    await ensureBankLoaded(vercelPlatform);
    const cookieUid = parseCookieUid(c.req.header('cookie') ?? null);
    let userId: string;
    let assignedCookie: string | null = null;
    if (cookieUid) {
      userId = cookieUid;
    } else {
      userId = `t2_web_${Math.random().toString(36).slice(2, 10)}`;
      assignedCookie = `trapdoor_uid=${userId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`;
    }
    const username = `web_${userId.slice(-6)}`;
    await reqStorage.run({ userId, username }, async () => {
      await next();
    });
    if (assignedCookie) {
      c.res.headers.append('Set-Cookie', assignedCookie);
    }
  });
  root.route('/api', createApiRouter(vercelPlatform));
  globalStore.__trapdoorVercelApp = root;
  return root;
}

const handler = handle(getApp());

export const GET = handler;
export const POST = handler;
