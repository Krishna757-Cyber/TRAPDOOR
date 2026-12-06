import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { ensureBankLoaded, getBundledBank } from '../core/bank';
import { createTrapdoorPost, formatWeekdayForDemo } from '../core/post';
import type { ServerPlatform } from '../platform';

export const createFormsRouter = (platform: ServerPlatform): Hono => {
  const forms = new Hono();

  forms.post('/pick-puzzle', async (c) => {
    try {
      await ensureBankLoaded(platform);
      const body = (await c.req.json().catch(() => ({}))) as {
        puzzleId?: string | string[];
      };
      const rawId = Array.isArray(body.puzzleId)
        ? body.puzzleId[0]
        : body.puzzleId;
      const bank = getBundledBank();
      const idx = bank.findIndex((p) => p.id === rawId);
      const selected = idx >= 0 ? bank[idx]! : bank[0]!;
      const dayNumber = idx >= 0 ? idx + 1 : 1;

      const created = await createTrapdoorPost(platform, {
        puzzleId: selected.id,
        dayNumber,
        weekday: formatWeekdayForDemo(idx >= 0 ? idx : 0),
        addStickyComment: true,
      });

      const postUrl = platform.context.subredditName
        ? `https://reddit.com/r/${platform.context.subredditName}/comments/${created.postId}`
        : undefined;

      if (postUrl) {
        return c.json<UiResponse>({ navigateTo: postUrl }, 200);
      }
      return c.json<UiResponse>(
        { showToast: `Created TRAPDOOR #${dayNumber}` },
        200
      );
    } catch (err) {
      console.error('form/pick-puzzle failed:', err);
      return c.json<UiResponse>(
        { showToast: 'Failed to create post' },
        400
      );
    }
  });

  return forms;
};
