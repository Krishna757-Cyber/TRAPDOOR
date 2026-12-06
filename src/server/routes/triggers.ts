import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { ensureBankLoaded } from '../core/bank';
import { createIdempotentDailyPost } from '../core/post';
import type { ServerPlatform } from '../platform';

export const createTriggersRouter = (platform: ServerPlatform): Hono => {
  const triggers = new Hono();

  triggers.post('/on-app-install', async (c) => {
    try {
      const input = await c.req.json<OnAppInstallRequest>().catch(() => null);
      await ensureBankLoaded(platform);
      const created = await createIdempotentDailyPost(platform);
      console.info(
        `onAppInstall: loaded bank, postId=${created.postId} puzzleId=${created.puzzleId} (trigger=${input?.type ?? 'unknown'})`
      );
      return c.json<TriggerResponse>({}, 200);
    } catch (error) {
      console.error('onAppInstall failed:', error);
      return c.json<TriggerResponse>({}, 400);
    }
  });

  return triggers;
};
