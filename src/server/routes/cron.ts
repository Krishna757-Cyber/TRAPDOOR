import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { ensureBankLoaded, resolveDayInfo } from '../core/bank';
import { createIdempotentDailyPost } from '../core/post';
import { repairPuzzleRollup } from '../core/stats';
import type { ServerPlatform } from '../platform';

export const createCronRouter = (platform: ServerPlatform): Hono => {
  const cron = new Hono();

  cron.post('/daily-post', async (c) => {
    try {
      await ensureBankLoaded(platform);
      const res = await createIdempotentDailyPost(platform);
      console.info(
        `cron/daily-post: created=${res.created} postId=${res.postId} puzzleId=${res.puzzleId}`
      );
      return c.json<TaskResponse>({}, 200);
    } catch (err) {
      console.error('cron/daily-post failed:', err);
      return c.json<TaskResponse>({}, 500);
    }
  });

  cron.post('/rollup', async (c) => {
    try {
      await ensureBankLoaded(platform);
      const dayInfo = await resolveDayInfo(platform);
      const stats = await repairPuzzleRollup(platform, dayInfo.puzzle.id);
      console.info(
        `cron/rollup: puzzle=${dayInfo.puzzle.id} lb=${stats.leaderboardCount} finishers=${stats.finishers}`
      );
      return c.json<TaskResponse>({}, 200);
    } catch (err) {
      console.error('cron/rollup failed:', err);
      return c.json<TaskResponse>({}, 500);
    }
  });

  return cron;
};
