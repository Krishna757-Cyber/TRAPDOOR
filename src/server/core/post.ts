import type { ServerPlatform } from '../platform';
import { keys } from '../redis/keys';
import { resolveDayInfo, loadPuzzleById, weekdayNameUtc, utcDateKey } from './bank';

const STICKY_COMMENT =
  'What was your first guess before you tested anything? Share it below, then see how the crowd guessed. Spoilers in spoiler tags, please.';

export function formatDayNumber(dayNumber: number): string {
  return String(dayNumber).padStart(3, '0');
}

export async function createTrapdoorPost(
  platform: ServerPlatform,
  opts?: {
    readonly puzzleId?: string;
    readonly dayNumber?: number;
    readonly weekday?: string;
    readonly dayKey?: string;
    readonly addStickyComment?: boolean;
  }
): Promise<{ readonly postId: string; readonly puzzleId: string; readonly dayNumber: number }> {
  const dayInfo = await resolveDayInfo(platform);
  const puzzle = opts?.puzzleId
    ? (await loadPuzzleById(platform, opts.puzzleId)) ?? dayInfo.puzzle
    : dayInfo.puzzle;
  const dayNumber = opts?.dayNumber ?? dayInfo.dayNumber;
  const weekday = opts?.weekday ?? dayInfo.weekday;
  const dayKey = opts?.dayKey ?? dayInfo.dayKey;

  const title = `TRAPDOOR #${formatDayNumber(dayNumber)} · ${weekday}`;

  const post = await platform.reddit.submitCustomPost({
    ...(platform.context.subredditName
      ? { subredditName: platform.context.subredditName }
      : {}),
    title,
    entry: 'default',
    postData: {
      puzzleId: puzzle.id,
      dayNumber,
      dayKey,
      weekday,
    },
  });

  if (opts?.addStickyComment !== false) {
    try {
      const comment = await platform.reddit.submitComment({
        id: post.id,
        text: STICKY_COMMENT,
      });
      if (typeof comment.distinguish === 'function') {
        await comment.distinguish(true);
      }
    } catch (err) {
      console.warn('Sticky comment skipped or failed:', err);
    }
  }

  return { postId: post.id, puzzleId: puzzle.id, dayNumber };
}

export async function createIdempotentDailyPost(
  platform: ServerPlatform,
  now: Date = new Date()
): Promise<{ readonly created: boolean; readonly postId: string; readonly puzzleId: string }> {
  const dayInfo = await resolveDayInfo(platform, now);
  const dayKey = utcDateKey(now);
  const lock = await platform.redis.hSetNX(keys.day(dayKey), 'postCreating', '1');
  const existingPostId = await platform.redis.hGet(keys.day(dayKey), 'postId');

  if (existingPostId) {
    return {
      created: false,
      postId: existingPostId,
      puzzleId: dayInfo.puzzle.id,
    };
  }
  if (lock === 0) {
    return {
      created: false,
      postId: '',
      puzzleId: dayInfo.puzzle.id,
    };
  }

  const created = await createTrapdoorPost(platform, {
    puzzleId: dayInfo.puzzle.id,
    dayNumber: dayInfo.dayNumber,
    weekday: dayInfo.weekday,
    dayKey,
    addStickyComment: true,
  });

  await platform.redis.hSet(keys.day(dayKey), {
    postId: created.postId,
    puzzleId: created.puzzleId,
    dayNumber: String(created.dayNumber),
    weekday: dayInfo.weekday,
  });

  return {
    created: true,
    postId: created.postId,
    puzzleId: created.puzzleId,
  };
}

export function formatWeekdayForDemo(index: number): string {
  const base = new Date(Date.UTC(2026, 10, 30 + index)); // Mon Nov 30 onward
  return weekdayNameUtc(base);
}
