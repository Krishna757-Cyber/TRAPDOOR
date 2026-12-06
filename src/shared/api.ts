import { z } from 'zod';
import { COLOURS, SHAPES, type CardId } from './cards';
import type { Rule, Tier, TrapKind } from './rule';
import type {
  ExperimentRecord,
  HypothesisChoice,
  ReasoningProfile,
  ScoreBreakdown,
} from './types';

export const AtomSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('shape'), value: z.enum(SHAPES) }),
  z.object({ kind: z.literal('colour'), value: z.enum(COLOURS) }),
  z.object({
    kind: z.literal('qty'),
    test: z.enum(['eq1', 'eq2', 'eq3', 'odd', 'even', 'gte2', 'lte2']),
  }),
]);

export const RuleSchema: z.ZodType<Rule> = z.lazy(() =>
  z.discriminatedUnion('op', [
    z.object({ op: z.literal('atom'), atom: AtomSchema }),
    z.object({ op: z.literal('not'), arg: RuleSchema }),
    z.object({
      op: z.literal('and'),
      left: RuleSchema,
      right: RuleSchema,
    }),
    z.object({
      op: z.literal('or'),
      left: RuleSchema,
      right: RuleSchema,
    }),
  ])
);

export const PredictionSchema = z.enum(['accept', 'reject']);
export type Prediction = z.infer<typeof PredictionSchema>;

export const SettingsSchema = z.object({
  sound: z.boolean(),
  reducedMotion: z.boolean(),
  highContrast: z.boolean(),
  beacon: z.boolean(),
  hideMe: z.boolean(),
  tutorialDone: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  reducedMotion: false,
  highContrast: false,
  beacon: false,
  hideMe: false,
  tutorialDone: false,
};

export const RequestIdSchema = z.string().min(1).max(128);

export const HypothesisRequestSchema = z.object({
  requestId: RequestIdSchema,
  optionId: z.string().min(1).max(64),
  practiceId: z.string().min(1).max(128).optional(),
});

export const ExperimentRequestSchema = z.object({
  requestId: RequestIdSchema,
  index: z.number().int().min(0).max(7),
  cardId: z.number().int().min(0).max(47),
  prediction: PredictionSchema,
  practiceId: z.string().min(1).max(128).optional(),
});

export const TheoryRequestSchema = z.object({
  requestId: RequestIdSchema,
  rule: RuleSchema,
  practiceId: z.string().min(1).max(128).optional(),
});

export const SettingsRequestSchema = z.object({
  requestId: RequestIdSchema,
  sound: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  highContrast: z.boolean().optional(),
  beacon: z.boolean().optional(),
  hideMe: z.boolean().optional(),
  tutorialDone: z.boolean().optional(),
});

export const ResetRequestSchema = z.object({
  requestId: RequestIdSchema,
});

export const PracticeStartRequestSchema = z.object({
  requestId: RequestIdSchema,
  puzzleId: z.string().min(1).max(64),
});

export const SubscribeRequestSchema = z.object({
  requestId: RequestIdSchema,
});

export const ShareCommentRequestSchema = z.object({
  requestId: RequestIdSchema,
});

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'NOT_FOUND'
  | 'BAD_REQUEST'
  | 'ALREADY_FINISHED'
  | 'NO_TOKENS'
  | 'DUPLICATE_CARD'
  | 'NOT_FINISHED'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ApiErrorCode; message: string } };

export type Progress = {
  lockedGuess: string | null;
  experiments: ExperimentRecord[];
  tokensLeft: number;
  attemptsLeft: number;
};

export type Reveal = {
  status: 'solved' | 'jammed';
  ruleText: string;
  acceptedIds: CardId[];
  editorial: string;
  firstGuessBroken: boolean;
  brokenAtExperiment: number | null;
  score: ScoreBreakdown;
  profile: ReasoningProfile;
};

export type InitData = {
  puzzleId: string;
  dayNumber: number;
  dayKey?: string;
  weekday: string;
  tier: Tier;
  endsAtUtc: string;
  investigatorsToday: number | null;
  subredditName: string | null;
  me: {
    signedIn: boolean;
    username?: string;
    streak: number;
    bestStreak: number;
  };
  state: 'new' | 'inProgress' | 'finished' | 'tutorialOnly';
  starters?: [CardId, CardId, CardId];
  hypothesisOptions?: HypothesisChoice[];
  progress?: Progress;
  reveal?: Reveal;
  settings: Settings;
};

export type HypothesisData = {
  lockedGuess: string;
};

export type ExperimentData = {
  verdict: 'accept' | 'reject';
  tokensLeft: number;
  surprise: boolean;
  counterexample: boolean;
};

export type TheoryData =
  | { status: 'wrong'; disagree: number; attemptsLeft: number }
  | { status: 'solved' | 'jammed'; reveal: Reveal };

export type CommunityReport = {
  finishers: number;
  solvedRate: number;
  counterexampleRate: number;
  avgExperimentsToSolve: number | null;
  mostPopularExperiment: { cardId: CardId; count: number } | null;
  firstGuess: { optionId: string; label: string; share: number }[];
  topWrong: { label: string; share: number } | null;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  score: number;
  experiments: number;
  solved: boolean;
};

export type EarlyTally = {
  finishers: number;
  solvedCount: number;
  brokeCount: number;
};

export type ResultsData = {
  community: CommunityReport | null;
  earlyTally?: EarlyTally;
  leaderboard: LeaderboardEntry[];
  me: {
    rank: number | null;
    streak: number;
    bestStreak: number;
    badges: string[];
  };
};

export type BeaconPoint = {
  cardId: CardId;
  username: string;
  avatarUrl: string | null;
};

export type AtlasData = {
  tested: number[];
  acceptedShare: number[];
  firstCounter: number[];
  beacons: BeaconPoint[];
};

export type PracticeSummary = {
  id: string;
  dayNumber: number;
  tier: Tier;
  trapKind: TrapKind;
};

export type PracticeStartData = {
  practiceId: string;
  puzzleId: string;
  tier: Tier;
  starters: [CardId, CardId, CardId];
  hypothesisOptions: HypothesisChoice[];
};

export type SubscribeData = {
  subscribed: boolean;
  message: string;
};

export type ShareCommentData = {
  posted: boolean;
  message: string;
};

export type ProfileData = {
  streak: number;
  bestStreak: number;
  solves: number;
  badges: string[];
  dayNumber: number;
  weekday: string;
  tier: Tier;
};
