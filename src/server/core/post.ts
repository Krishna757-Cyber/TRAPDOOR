import type { ServerPlatform } from '../platform';
import { keys, PLAYER_TTL_SECONDS } from '../redis/keys';
import { resolveDayInfo, loadPuzzleById, weekdayNameUtc, utcDateKey } from './bank';

const STICKY_COMMENT =
  'What was your first guess before you tested anything? Share your spoiler-free trace or reply below. Please put rule spoilers in >!spoiler tags!<.';

export function formatDayNumber(dayNumber: number): string {
  return String(dayNumber).padStart(3, '0');
}

export function buildRedditPostUrl(
  subredditName: string | undefined,
  postId: string,
  permalink?: string
): string | undefined {
  if (permalink) {
    return permalink.startsWith('http')
      ? permalink
      : `https://reddit.com${permalink.startsWith('/') ? '' : '/'}${permalink}`;
  }
  if (!subredditName || !postId) return undefined;
  const cleanId = postId.replace(/^t3_/, '');
  return `https://reddit.com/r/${subredditName}/comments/${cleanId}`;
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
): Promise<{
  readonly postId: string;
  readonly permalink?: string;
  readonly stickyCommentId?: string;
  readonly puzzleId: string;
  readonly dayNumber: number;
}> {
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

  let stickyCommentId: string | undefined;
  if (opts?.addStickyComment !== false) {
    try {
      const comment = await platform.reddit.submitComment({
        id: post.id,
        text: STICKY_COMMENT,
        runAs: 'APP',
      });
      stickyCommentId = comment.id;
      await platform.redis.set(keys.stickyComment(post.id), comment.id);
      await platform.redis.expire(
        keys.stickyComment(post.id),
        PLAYER_TTL_SECONDS
      );
      if (typeof comment.distinguish === 'function') {
        await comment.distinguish(true);
      }
    } catch (err) {
      console.warn('Sticky comment skipped or failed:', err);
    }
  }

  return {
    postId: post.id,
    ...(post.permalink ? { permalink: post.permalink } : {}),
    ...(stickyCommentId ? { stickyCommentId } : {}),
    puzzleId: puzzle.id,
    dayNumber,
  };
}

export async function createIdempotentDailyPost(
  platform: ServerPlatform,
  now: Date = new Date()
): Promise<{ readonly created: boolean; readonly postId: string; readonly puzzleId: string }> {
  const dayInfo = await resolveDayInfo(platform, now);
  const dayKey = utcDateKey(now);
  const existingPostId = await platform.redis.hGet(keys.day(dayKey), 'postId');
  if (existingPostId) {
    return {
      created: false,
      postId: existingPostId,
      puzzleId: dayInfo.puzzle.id,
    };
  }

  const lockKey = keys.postLock(dayKey);
  const lockToken = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const acquired = await platform.redis.set(lockKey, lockToken, {
    nx: true,
    expiration: new Date(Date.now() + 60_000),
  });
  if (acquired !== 'OK') {
    const fallbackPostId =
      (await platform.redis.hGet(keys.day(dayKey), 'postId')) ?? '';
    return {
      created: false,
      postId: fallbackPostId,
      puzzleId: dayInfo.puzzle.id,
    };
  }

  try {
    const doubleCheck = await platform.redis.hGet(keys.day(dayKey), 'postId');
    if (doubleCheck) {
      return {
        created: false,
        postId: doubleCheck,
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
      ...(created.stickyCommentId
        ? { stickyCommentId: created.stickyCommentId }
        : {}),
      puzzleId: created.puzzleId,
      dayNumber: String(created.dayNumber),
      weekday: dayInfo.weekday,
    });

    return {
      created: true,
      postId: created.postId,
      puzzleId: created.puzzleId,
    };
  } finally {
    const held = await platform.redis.get(lockKey);
    if (held === lockToken) {
      await platform.redis.del(lockKey);
    }
  }
}

export function formatWeekdayForDemo(index: number): string {
  const base = new Date(Date.UTC(2026, 10, 30 + index)); // Mon Nov 30 onward
  return weekdayNameUtc(base);
}
