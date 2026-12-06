import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { ensureBankLoaded, getBundledBank } from '../core/bank';
import { buildRedditPostUrl, createTrapdoorPost, formatWeekdayForDemo } from '../core/post';
import type { ServerPlatform } from '../platform';
import type { Puzzle } from '../../shared';

export const createMenuRouter = (platform: ServerPlatform): Hono => {
  const menu = new Hono();

  menu.post('/post-create', async (c) => {
    try {
      await ensureBankLoaded(platform);
      const created = await createTrapdoorPost(platform);
      const postUrl = buildRedditPostUrl(
        platform.context.subredditName,
        created.postId,
        created.permalink
      );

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
      const pickLowestPar = (pred: (p: Puzzle) => boolean): Puzzle | undefined => {
        const matches = bank
          .filter(pred)
          .sort((a, b) =>
            a.parSteps !== b.parSteps
              ? a.parSteps - b.parSteps
              : a.id.localeCompare(b.id)
          );
        return matches[0];
      };
      const targets = [
        pickLowestPar((p) => p.tier === 1),
        pickLowestPar((p) => p.tier === 2),
        pickLowestPar((p) => p.tier === 3 && p.parSteps <= 4),
        pickLowestPar((p) => p.tier === 5 && p.parSteps <= 4),
      ].filter((p): p is Puzzle => Boolean(p));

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
