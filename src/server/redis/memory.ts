import type { PlatformRedis, PlatformTx } from '../platform';

type StoredEntry =
  | { kind: 'string'; value: string }
  | { kind: 'hash'; value: Map<string, string> }
  | { kind: 'zset'; value: Map<string, number> };

export class InMemoryRedis implements PlatformRedis {
  private readonly store = new Map<string, StoredEntry>();
  private readonly versions = new Map<string, number>();
  private readonly expiresAt = new Map<string, number>();

  clear(): void {
    this.store.clear();
    this.versions.clear();
    this.expiresAt.clear();
  }

  private bump(key: string): void {
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
  }

  private purgeIfExpired(key: string): void {
    const exp = this.expiresAt.get(key);
    if (exp !== undefined && Date.now() >= exp) {
      this.store.delete(key);
      this.expiresAt.delete(key);
      this.bump(key);
    }
  }

  private versionOf(key: string): number {
    this.purgeIfExpired(key);
    return this.versions.get(key) ?? 0;
  }

  async get(key: string): Promise<string | undefined> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.kind !== 'string') {
      throw new Error(`WRONGTYPE for string get on ${key}`);
    }
    return entry.value;
  }

  async set(
    key: string,
    value: string,
    opts?: { expiration?: Date; nx?: boolean }
  ): Promise<string | undefined> {
    this.purgeIfExpired(key);
    if (opts?.nx && this.store.has(key)) {
      return undefined;
    }
    this.store.set(key, { kind: 'string', value });
    if (opts?.expiration) {
      this.expiresAt.set(key, opts.expiration.getTime());
    } else {
      this.expiresAt.delete(key);
    }
    this.bump(key);
    return 'OK';
  }

  async del(...keys: string[]): Promise<void> {
    for (const k of keys) {
      this.expiresAt.delete(k);
      if (this.store.delete(k)) {
        this.bump(k);
      }
    }
  }

  async incrBy(key: string, delta: number): Promise<number> {
    this.purgeIfExpired(key);
    const cur = await this.get(key);
    const next = (cur ? Number.parseInt(cur, 10) || 0 : 0) + delta;
    const existingExp = this.expiresAt.get(key);
    this.store.set(key, { kind: 'string', value: String(next) });
    if (existingExp !== undefined) {
      this.expiresAt.set(key, existingExp);
    }
    this.bump(key);
    return next;
  }

  async expire(key: string, seconds: number): Promise<void> {
    this.purgeIfExpired(key);
    if (!this.store.has(key)) return;
    if (seconds <= 0) {
      this.store.delete(key);
      this.expiresAt.delete(key);
      this.bump(key);
      return;
    }
    this.expiresAt.set(key, Date.now() + seconds * 1000);
  }

  private ensureHash(key: string): Map<string, string> {
    this.purgeIfExpired(key);
    const existing = this.store.get(key);
    if (!existing) {
      const m = new Map<string, string>();
      this.store.set(key, { kind: 'hash', value: m });
      return m;
    }
    if (existing.kind !== 'hash') {
      throw new Error(`WRONGTYPE for hash on ${key}`);
    }
    return existing.value;
  }

  async hSet(key: string, fieldValues: Record<string, string>): Promise<number> {
    const hash = this.ensureHash(key);
    let added = 0;
    for (const [k, v] of Object.entries(fieldValues)) {
      if (!hash.has(k)) added++;
      hash.set(k, v);
    }
    this.bump(key);
    return added;
  }

  async hSetNX(key: string, field: string, value: string): Promise<number> {
    const hash = this.ensureHash(key);
    if (hash.has(field)) return 0;
    hash.set(field, value);
    this.bump(key);
    return 1;
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.kind !== 'hash') {
      throw new Error(`WRONGTYPE for hash on ${key}`);
    }
    return entry.value.get(field);
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return {};
    if (entry.kind !== 'hash') {
      throw new Error(`WRONGTYPE for hash on ${key}`);
    }
    return Object.fromEntries(entry.value.entries());
  }

  async hDel(key: string, fields: string[]): Promise<number> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return 0;
    if (entry.kind !== 'hash') {
      throw new Error(`WRONGTYPE for hash on ${key}`);
    }
    let deleted = 0;
    for (const f of fields) {
      if (entry.value.delete(f)) deleted++;
    }
    if (deleted > 0) this.bump(key);
    return deleted;
  }

  async hKeys(key: string): Promise<string[]> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return [];
    if (entry.kind !== 'hash') {
      throw new Error(`WRONGTYPE for hash on ${key}`);
    }
    return [...entry.value.keys()];
  }

  async hIncrBy(key: string, field: string, value: number): Promise<number> {
    const hash = this.ensureHash(key);
    const cur = hash.get(field);
    const next = (cur ? Number.parseInt(cur, 10) || 0 : 0) + value;
    hash.set(field, String(next));
    this.bump(key);
    return next;
  }

  private ensureZSet(key: string): Map<string, number> {
    this.purgeIfExpired(key);
    const existing = this.store.get(key);
    if (!existing) {
      const m = new Map<string, number>();
      this.store.set(key, { kind: 'zset', value: m });
      return m;
    }
    if (existing.kind !== 'zset') {
      throw new Error(`WRONGTYPE for zset on ${key}`);
    }
    return existing.value;
  }

  async zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<number> {
    const zset = this.ensureZSet(key);
    let added = 0;
    for (const { member, score } of members) {
      if (!zset.has(member)) added++;
      zset.set(member, score);
    }
    this.bump(key);
    return added;
  }

  async zScore(key: string, member: string): Promise<number | undefined> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.kind !== 'zset') throw new Error(`WRONGTYPE for zset on ${key}`);
    return entry.value.get(member);
  }

  private sortedZSet(key: string): { member: string; score: number }[] {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return [];
    if (entry.kind !== 'zset') throw new Error(`WRONGTYPE for zset on ${key}`);
    return [...entry.value.entries()]
      .map(([member, score]) => ({ member, score }))
      .sort((a, b) => a.score - b.score || a.member.localeCompare(b.member));
  }

  async zRank(key: string, member: string): Promise<number | undefined> {
    const sorted = this.sortedZSet(key);
    const idx = sorted.findIndex((item) => item.member === member);
    return idx >= 0 ? idx : undefined;
  }

  async zCard(key: string): Promise<number> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return 0;
    if (entry.kind !== 'zset') throw new Error(`WRONGTYPE for zset on ${key}`);
    return entry.value.size;
  }

  async zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: {
      reverse?: boolean;
      by: 'score' | 'lex' | 'rank';
      limit?: { offset: number; count: number };
    }
  ): Promise<{ member: string; score: number }[]> {
    const sorted = this.sortedZSet(key);
    if (options?.reverse) sorted.reverse();

    if (options?.by === 'score') {
      const min = Number(start);
      const max = Number(stop);
      let filtered = sorted.filter((x) => x.score >= min && x.score <= max);
      if (options.limit) {
        filtered = filtered.slice(
          options.limit.offset,
          options.limit.offset + options.limit.count
        );
      }
      return filtered;
    }

    const sIdx = Number(start);
    const eIdx = Number(stop);
    const len = sorted.length;
    const normStart = sIdx < 0 ? Math.max(0, len + sIdx) : sIdx;
    const normStop = eIdx < 0 ? len + eIdx : Math.min(len - 1, eIdx);
    if (normStop < normStart || len === 0) return [];
    return sorted.slice(normStart, normStop + 1);
  }

  async zRem(key: string, members: string[]): Promise<number> {
    this.purgeIfExpired(key);
    const entry = this.store.get(key);
    if (!entry) return 0;
    if (entry.kind !== 'zset') throw new Error(`WRONGTYPE for zset on ${key}`);
    let removed = 0;
    for (const m of members) {
      if (entry.value.delete(m)) removed++;
    }
    if (removed > 0) this.bump(key);
    return removed;
  }

  async watch(...watchedKeys: string[]): Promise<PlatformTx> {
    const snapshot = new Map<string, number>();
    for (const k of watchedKeys) {
      snapshot.set(k, this.versionOf(k));
    }
    let inMulti = false;
    const ops: Array<() => Promise<unknown>> = [];

    const tx: PlatformTx = {
      multi: async () => {
        inMulti = true;
      },
      discard: async () => {
        inMulti = false;
        ops.length = 0;
        snapshot.clear();
      },
      watch: async (...moreKeys: string[]) => {
        for (const k of moreKeys) {
          snapshot.set(k, this.versionOf(k));
        }
        return tx;
      },
      exec: async () => {
        for (const [k, ver] of snapshot.entries()) {
          if (this.versionOf(k) !== ver) {
            throw new Error(`WATCH conflict on key ${k}`);
          }
        }
        const results: unknown[] = [];
        for (const fn of ops) {
          results.push(await fn());
        }
        inMulti = false;
        ops.length = 0;
        snapshot.clear();
        return results;
      },
      set: async (key, value, opts) => {
        const fn = () => this.set(key, value, opts);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
      hSet: async (key, fieldValues) => {
        const fn = () => this.hSet(key, fieldValues);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
      hIncrBy: async (key, field, value) => {
        const fn = () => this.hIncrBy(key, field, value);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
      incrBy: async (key, value) => {
        const fn = () => this.incrBy(key, value);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
      zAdd: async (key, ...members) => {
        const fn = () => this.zAdd(key, ...members);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
      zRem: async (key, members) => {
        const fn = () => this.zRem(key, members);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
      expire: async (key, seconds) => {
        const fn = () => this.expire(key, seconds);
        if (inMulti) {
          ops.push(fn);
          return tx;
        }
        return fn();
      },
    };

    return tx;
  }
}
