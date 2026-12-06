import type { ServerPlatform } from '../platform';
import { IDEMPOTENCY_TTL_SECONDS, keys } from '../redis/keys';

export type Identity =
  | { readonly kind: 'user'; readonly userId: string; readonly username: string }
  | { readonly kind: 'guest' };

export async function resolveIdentity(
  platform: ServerPlatform
): Promise<Identity> {
  const userId = platform.context.userId;
  if (!userId) {
    return { kind: 'guest' };
  }

  let username = platform.context.username;
  if (!username) {
    try {
      username = await platform.reddit.getCurrentUsername();
    } catch {
      username = undefined;
    }
  }
  const effectiveUsername = username ?? `investigator_${userId.slice(-4)}`;
  await platform.redis.set(keys.username(userId), effectiveUsername);

  return {
    kind: 'user',
    userId,
    username: effectiveUsername,
  };
}

export async function enforceRateLimit(
  platform: ServerPlatform,
  userId: string,
  maxPerMinute = 30
): Promise<boolean> {
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const rlKey = keys.rateLimit(userId, minuteBucket);
  const count = await platform.redis.incrBy(rlKey, 1);
  if (count === 1) {
    await platform.redis.expire(rlKey, 120);
  }
  return count <= maxPerMinute;
}

export async function readIdempotentResponse(
  platform: ServerPlatform,
  userId: string,
  requestId: string
): Promise<string | undefined> {
  return platform.redis.get(keys.idempotency(userId, requestId));
}

export async function storeIdempotentResponse(
  platform: ServerPlatform,
  userId: string,
  requestId: string,
  serializedJson: string
): Promise<void> {
  const k = keys.idempotency(userId, requestId);
  await platform.redis.set(k, serializedJson);
  await platform.redis.expire(k, IDEMPOTENCY_TTL_SECONDS);
}
