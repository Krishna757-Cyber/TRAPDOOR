import type { Atom } from './atoms';
import type { CardId } from './cards';
import type { Rule, Tier, TrapKind } from './rule';

export type Puzzle = {
  readonly id: string;
  readonly tier: Tier;
  readonly trapKind: TrapKind;
  readonly rule: Rule;
  readonly decoys: readonly Rule[];
  readonly starterIds: readonly [CardId, CardId, CardId];
  readonly hypothesisOptions: readonly Atom[];
  readonly parSteps: number;
  readonly editorial: string;
};

export type HypothesisChoice = {
  readonly id: string;
  readonly label: string;
};

export type ExperimentRecord = {
  readonly index: number;
  readonly cardId: CardId;
  readonly prediction: 'accept' | 'reject';
  readonly verdict: 'accept' | 'reject';
  readonly surprise: boolean;
  readonly counterexample: boolean;
};

export type ScoreBreakdown = {
  readonly total: number;
  readonly solve: number;
  readonly brokeGuess: number;
  readonly unused: number;
  readonly firstTry: number;
  readonly completion: number;
};

export type ReasoningProfile = {
  readonly positiveTestRatio: number;
  readonly counterexampleFound: boolean;
  readonly informativeTests: number;
  readonly surprises: number;
};

export type CalendarSlot = {
  readonly weekdayIndex: number; // 0=Sun..6=Sat
  readonly weekday: string;
  readonly tier: Tier;
  readonly trapKind: TrapKind;
};

export const WEEKLY_CALENDAR: readonly CalendarSlot[] = [
  { weekdayIndex: 0, weekday: 'Sunday', tier: 5, trapKind: 'double' },
  { weekdayIndex: 1, weekday: 'Monday', tier: 1, trapKind: 'coincidence' },
  { weekdayIndex: 2, weekday: 'Tuesday', tier: 2, trapKind: 'overfit' },
  { weekdayIndex: 3, weekday: 'Wednesday', tier: 3, trapKind: 'underfit' },
  { weekdayIndex: 4, weekday: 'Thursday', tier: 4, trapKind: 'underfit' },
  { weekdayIndex: 5, weekday: 'Friday', tier: 4, trapKind: 'underfit' },
  { weekdayIndex: 6, weekday: 'Saturday', tier: 5, trapKind: 'underfit' },
];

export function calendarSlotForDate(date: Date): CalendarSlot {
  const day = date.getUTCDay();
  return WEEKLY_CALENDAR[day] ?? WEEKLY_CALENDAR[1]!;
}
