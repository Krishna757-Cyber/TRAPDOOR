import { context, reddit, redis, scheduler } from '@devvit/web/server';
import type { JsonObject } from '@devvit/web/shared';

export type PlatformContext = {
  postId?: string | undefined;
  subredditName?: string | undefined;
  userId?: string | undefined;
  username?: string | undefined;
  snoovatar?: string | undefined;
  postData?: Record<string, unknown> | undefined;
};

export type PlatformTx = {
  multi(): Promise<void>;
  exec(): Promise<unknown[]>;
  discard(): Promise<void>;
  watch(...keys: string[]): Promise<unknown>;
  set(key: string, value: string, opts?: { expiration?: Date; nx?: boolean }): Promise<unknown>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<unknown>;
  hIncrBy(key: string, field: string, value: number): Promise<unknown>;
  incrBy(key: string, value: number): Promise<unknown>;
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<unknown>;
  zRem(key: string, members: string[]): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
};

export type PlatformRedis = {
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    opts?: { expiration?: Date; nx?: boolean }
  ): Promise<string | undefined>;
  del(...keys: string[]): Promise<void>;
  incrBy(key: string, delta: number): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hDel(key: string, fields: string[]): Promise<number>;
  hKeys(key: string): Promise<string[]>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<number>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: {
      reverse?: boolean;
      by: 'score' | 'lex' | 'rank';
      limit?: { offset: number; count: number };
    }
  ): Promise<{ member: string; score: number }[]>;
  zRem(key: string, members: string[]): Promise<number>;
  watch(...keys: string[]): Promise<PlatformTx>;
};

export type PlatformReddit = {
  getCurrentUsername(): Promise<string | undefined>;
  getSnoovatarUrl(username: string): Promise<string | undefined>;
  submitCustomPost(opts: {
    subredditName?: string;
    title: string;
    entry?: string;
    postData?: JsonObject;
  }): Promise<{ id: string; permalink?: string }>;
  submitComment(opts: {
    id: string;
    text: string;
    runAs?: 'USER' | 'APP';
  }): Promise<{ id: string; distinguish?(makeSticky?: boolean): Promise<unknown> }>;
  subscribeToCurrentSubreddit(): Promise<void>;
};

export type PlatformScheduler = {
  runJob(job: {
    name: string;
    runAt: Date;
    data?: JsonObject | undefined;
  }): Promise<string>;
};

export type ServerPlatform = {
  readonly context: PlatformContext;
  readonly redis: PlatformRedis;
  readonly reddit: PlatformReddit;
  readonly scheduler: PlatformScheduler;
};

export const devvitPlatform: ServerPlatform = {
  get context() {
    return context as PlatformContext;
  },
  get redis() {
    return redis as unknown as PlatformRedis;
  },
  get reddit() {
    return reddit as unknown as PlatformReddit;
  },
  get scheduler() {
    return scheduler;
  },
};
