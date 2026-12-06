import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { ensureBankLoaded, getBundledBank } from '../core/bank';
import { createTrapdoorPost, formatWeekdayForDemo } from '../core/post';
import type { ServerPlatform } from '../platform';

export const createMenuRouter = (platform: ServerPlatform): Hono => {
  const menu = new Hono();

  menu.post('/post-create', async (c) => {
    try {
      await ensureBankLoaded(platform);
      const created = await createTrapdoorPost(platform);
      const postUrl = platform.context.subredditName
        ? `https://reddit.com/r/${platform.context.subredditName}/comments/${created.postId}`
        : undefined;

      if (postUrl) {
        return c.json<UiResponse>({ navigateTo: postUrl }, 200);
      }
      return c.json<UiResponse>(
        { showToast: `Created TRAPDOOR #${created.dayNumber}` },
        200
      );
    } catch (err) {
      console.error('menu/post-create failed:', err);
      return c.json<UiResponse>(
        { showToast: 'Failed to create TRAPDOOR post' },
        400
      );
    }
  });

  menu.post('/post-pick', async (c) => {
    const bank = getBundledBank();
    return c.json<UiResponse>(
      {
        showForm: {
          name: 'pickPuzzleForm',
          form: {
            title: 'Create TRAPDOOR Post',
            fields: [
              {
                name: 'puzzleId',
                label: 'Select Puzzle',
                type: 'select',
                required: true,
                options: bank.slice(0, 30).map((p, idx) => ({
                  label: `#${String(idx + 1).padStart(3, '0')} · Tier ${p.tier} · ${p.trapKind}`,
                  value: p.id,
                })),
              },
            ],
          },
        },
      },
      200
    );
  });

  menu.post('/seed-demo', async (c) => {
    try {
      await ensureBankLoaded(platform);
      const bank = getBundledBank();
      const targets = [
        bank.find((p) => p.tier === 1 && p.trapKind === 'coincidence'),
        bank.find((p) => p.tier === 2 && p.trapKind === 'overfit'),
        bank.find((p) => p.tier === 3 && p.trapKind === 'underfit'),
        bank.find((p) => p.tier === 5 && p.trapKind === 'double'),
      ].filter((p): p is NonNullable<typeof p> => Boolean(p));

      const createdIds: string[] = [];
      for (const p of targets) {
        const idx = bank.findIndex((b) => b.id === p.id);
        const dayNumber = idx >= 0 ? idx + 1 : 1;
        const post = await createTrapdoorPost(platform, {
          puzzleId: p.id,
          dayNumber,
          weekday: formatWeekdayForDemo(idx >= 0 ? idx : 0),
          addStickyComment: true,
        });
        createdIds.push(post.postId);
      }

      return c.json<UiResponse>(
        { showToast: `Created ${createdIds.length} demo TRAPDOOR posts.` },
        200
      );
    } catch (err) {
      console.error('menu/seed-demo failed:', err);
      return c.json<UiResponse>(
        { showToast: 'Failed to create demo posts' },
        400
      );
    }
  });

  return menu;
};
