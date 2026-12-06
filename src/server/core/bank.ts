import rawBank from '../../../bank/bank.json';
import {
  calendarSlotForDate,
  type Puzzle,
  type Rule,
  type Tier,
  type TrapKind,
  type Atom,
  type CardId,
} from '../../shared';
import type { ServerPlatform } from '../platform';
import { keys } from '../redis/keys';

type RawPuzzleJson = {
  id: string;
  tier: Tier;
  trapKind: TrapKind;
  rule: Rule;
  decoys: Rule[];
  starterIds: [CardId, CardId, CardId];
  hypothesisOptions: Atom[];
  parSteps: number;
  editorial: string;
};

const BANK_PUZZLES: readonly Puzzle[] = (rawBank as RawPuzzleJson[]).map(
  (item) => ({
    id: item.id,
    tier: item.tier,
    trapKind: item.trapKind,
    rule: item.rule,
    decoys: item.decoys,
    starterIds: item.starterIds,
    hypothesisOptions: item.hypothesisOptions,
    parSteps: item.parSteps,
    editorial: item.editorial,
  })
);

const BANK_BY_ID = new Map<string, Puzzle>(
  BANK_PUZZLES.map((p) => [p.id, p])
);

export function getBundledBank(): readonly Puzzle[] {
  return BANK_PUZZLES;
}

export function getBundledPuzzle(puzzleId: string): Puzzle | null {
  return BANK_BY_ID.get(puzzleId) ?? null;
}

export function utcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function previousUtcDateKey(dateKey: string): string {
  const dt = new Date(`${dateKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return utcDateKey(dt);
}

export function nextMidnightUtcIso(date: Date = new Date()): string {
  const next = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + 1,
      0,
      0,
      0,
      0
    )
  );
  return next.toISOString();
}

export function weekdayNameUtc(date: Date = new Date()): string {
  return calendarSlotForDate(date).weekday;
}

export function daysBetweenUtcKeys(startKey: string, endKey: string): number {
  const a = Date.parse(`${startKey}T00:00:00.000Z`);
  const b = Date.parse(`${endKey}T00:00:00.000Z`);
  return Math.floor((b - a) / 86_400_000);
}

function sortByLowestParThenId(puzzles: readonly Puzzle[]): Puzzle[] {
  return [...puzzles].sort((a, b) =>
    a.parSteps !== b.parSteps
      ? a.parSteps - b.parSteps
      : a.id.localeCompare(b.id)
  );
}

export function selectCalendarPuzzle(
  date: Date,
  dayNumber: number
): Puzzle {
  const slot = calendarSlotForDate(date);
  const matching = sortByLowestParThenId(
    BANK_PUZZLES.filter(
      (p) => p.tier === slot.tier && p.trapKind === slot.trapKind
    )
  );
  if (matching.length > 0) {
    const weekIdx = Math.max(0, Math.floor((dayNumber - 1) / 7));
    return matching[weekIdx % matching.length]!;
  }
  const byTier = sortByLowestParThenId(
    BANK_PUZZLES.filter((p) => p.tier === slot.tier)
  );
  if (byTier.length > 0) {
    return byTier[Math.max(0, dayNumber - 1) % byTier.length]!;
  }
  return BANK_PUZZLES[Math.max(0, dayNumber - 1) % BANK_PUZZLES.length]!;
}

export async function ensureBankLoaded(platform: ServerPlatform): Promise<void> {
  const today = utcDateKey();
  await platform.redis.set(keys.launchDate(), today, { nx: true });

  const existingOrder = await platform.redis.get(keys.puzzleOrder());
  if (existingOrder) return;

  for (const puzzle of BANK_PUZZLES) {
    await platform.redis.hSet(keys.puzzle(puzzle.id), {
      id: puzzle.id,
      tier: String(puzzle.tier),
      trapKind: puzzle.trapKind,
      rule: JSON.stringify(puzzle.rule),
      decoys: JSON.stringify(puzzle.decoys),
      starterIds: JSON.stringify(puzzle.starterIds),
      hypothesisOptions: JSON.stringify(puzzle.hypothesisOptions),
      parSteps: String(puzzle.parSteps),
      editorial: puzzle.editorial,
    });
  }
  await platform.redis.set(
    keys.puzzleOrder(),
    JSON.stringify(BANK_PUZZLES.map((p) => p.id))
  );
}

export async function loadPuzzleById(
  platform: ServerPlatform,
  puzzleId: string
): Promise<Puzzle | null> {
  await ensureBankLoaded(platform);
  const stored = await platform.redis.hGetAll(keys.puzzle(puzzleId));
  if (stored.id && stored.rule) {
    return {
      id: stored.id,
      tier: Number(stored.tier) as Tier,
      trapKind: stored.trapKind as TrapKind,
      rule: JSON.parse(stored.rule) as Rule,
      decoys: JSON.parse(stored.decoys ?? '[]') as Rule[],
      starterIds: JSON.parse(stored.starterIds ?? '[]') as [
        CardId,
        CardId,
        CardId,
      ],
      hypothesisOptions: JSON.parse(
        stored.hypothesisOptions ?? '[]'
      ) as Atom[],
      parSteps: Number(stored.parSteps ?? '4'),
      editorial: stored.editorial ?? '',
    };
  }
  return getBundledPuzzle(puzzleId);
}

export type ResolvedPostPuzzle = {
  readonly puzzle: Puzzle;
  readonly dayNumber: number;
  readonly dayKey: string;
  readonly weekday: string;
};

export async function resolveDayInfo(
  platform: ServerPlatform,
  date: Date = new Date()
): Promise<{
  readonly dayKey: string;
  readonly dayNumber: number;
  readonly weekday: string;
  readonly puzzle: Puzzle;
}> {
  await ensureBankLoaded(platform);
  const dayKey = utcDateKey(date);
  const existingDay = await platform.redis.hGetAll(keys.day(dayKey));

  if (existingDay.puzzleId) {
    const pz = await loadPuzzleById(platform, existingDay.puzzleId);
    if (pz) {
      return {
        dayKey,
        dayNumber: Number(existingDay.dayNumber ?? '1') || 1,
        weekday: existingDay.weekday ?? weekdayNameUtc(date),
        puzzle: pz,
      };
    }
  }

  const launchDate = (await platform.redis.get(keys.launchDate())) ?? dayKey;
  const dayNumber = Math.max(1, daysBetweenUtcKeys(launchDate, dayKey) + 1);
  const weekday = weekdayNameUtc(date);
  const selected = selectCalendarPuzzle(date, dayNumber);

  await platform.redis.hSetNX(keys.day(dayKey), 'puzzleId', selected.id);
  await platform.redis.hSetNX(keys.day(dayKey), 'dayNumber', String(dayNumber));
  await platform.redis.hSetNX(keys.day(dayKey), 'weekday', weekday);

  const lockedId =
    (await platform.redis.hGet(keys.day(dayKey), 'puzzleId')) ?? selected.id;
  const lockedDayNum =
    Number(await platform.redis.hGet(keys.day(dayKey), 'dayNumber')) ||
    dayNumber;
  const lockedPuzzle = (await loadPuzzleById(platform, lockedId)) ?? selected;

  return {
    dayKey,
    dayNumber: lockedDayNum,
    weekday,
    puzzle: lockedPuzzle,
  };
}

export async function resolvePostPuzzle(
  platform: ServerPlatform
): Promise<ResolvedPostPuzzle> {
  const postData = platform.context.postData;
  const rawId =
    postData && typeof postData.puzzleId === 'string'
      ? postData.puzzleId
      : null;
  const rawDayNum =
    postData && typeof postData.dayNumber === 'number'
      ? postData.dayNumber
      : null;
  const rawDayKey =
    postData && typeof postData.dayKey === 'string' ? postData.dayKey : null;
  const rawWeekday =
    postData && typeof postData.weekday === 'string' ? postData.weekday : null;

  if (rawId) {
    const puzzle = await loadPuzzleById(platform, rawId);
    if (puzzle) {
      return {
        puzzle,
        dayNumber: rawDayNum && rawDayNum > 0 ? rawDayNum : 1,
        dayKey: rawDayKey ?? utcDateKey(),
        weekday: rawWeekday ?? weekdayNameUtc(),
      };
    }
  }

  return resolveDayInfo(platform);
}
