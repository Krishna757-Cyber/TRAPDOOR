import type { CardId } from '../../shared';
import type {
  ApiErrorCode,
  ApiResult,
  AtlasData,
  ExperimentData,
  HypothesisData,
  InitData,
  PracticeStartData,
  PracticeSummary,
  ProfileData,
  ResultsData,
  Settings,
  ShareCommentData,
  SubscribeData,
  TheoryData,
} from '../../shared/api';
import type { Rule } from '../../shared';

export class ApiRequestError extends Error {
  readonly code: ApiErrorCode | 'NETWORK';
  readonly status: number;

  constructor(code: ApiErrorCode | 'NETWORK', message: string, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const BACKOFF_MS = [500, 1000, 2000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function requestJson<T>(
  url: string,
  options?: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    signal?: AbortSignal;
    retryTransient?: boolean;
  }
): Promise<T> {
  const method = options?.method ?? 'GET';
  const maxAttempts = options?.retryTransient !== false ? 4 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        ...(options?.body
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(options.body),
            }
          : {}),
        ...(options?.signal ? { signal: options.signal } : {}),
      });

      const raw: unknown = await res.json().catch(() => null);
      if (!raw || typeof raw !== 'object' || !('ok' in raw)) {
        if (res.status >= 500 && attempt < maxAttempts - 1) {
          await sleep(BACKOFF_MS[attempt] ?? 2000);
          continue;
        }
        throw new ApiRequestError(
          'INTERNAL',
          'The machine is warming up. Tap to retry.',
          res.status
        );
      }

      const parsed = raw as ApiResult<T>;
      if (!parsed.ok) {
        if (res.status >= 500 && attempt < maxAttempts - 1) {
          await sleep(BACKOFF_MS[attempt] ?? 2000);
          continue;
        }
        throw new ApiRequestError(
          parsed.error.code,
          parsed.error.message,
          res.status
        );
      }
      return parsed.data;
    } catch (err) {
      if (err instanceof ApiRequestError) {
        throw err;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (attempt < maxAttempts - 1) {
        await sleep(BACKOFF_MS[attempt] ?? 2000);
        continue;
      }
      throw new ApiRequestError(
        'NETWORK',
        'The machine is warming up. Tap to retry.',
        0
      );
    }
  }

  throw new ApiRequestError(
    'NETWORK',
    'The machine is warming up. Tap to retry.',
    0
  );
}

export const apiClient = {
  getInit(signal?: AbortSignal): Promise<InitData> {
    return requestJson<InitData>('/api/init', {
      method: 'GET',
      ...(signal ? { signal } : {}),
    });
  },
  lockHypothesis(
    optionId: string,
    practiceId?: string,
    requestId = newRequestId()
  ): Promise<HypothesisData> {
    return requestJson<HypothesisData>('/api/hypothesis', {
      method: 'POST',
      body: {
        requestId,
        optionId,
        ...(practiceId ? { practiceId } : {}),
      },
    });
  },
  runExperiment(opts: {
    index: number;
    cardId: CardId;
    prediction: 'accept' | 'reject';
    practiceId?: string;
    requestId?: string;
  }): Promise<ExperimentData> {
    return requestJson<ExperimentData>('/api/experiment', {
      method: 'POST',
      body: {
        requestId: opts.requestId ?? newRequestId(),
        index: opts.index,
        cardId: opts.cardId,
        prediction: opts.prediction,
        ...(opts.practiceId ? { practiceId: opts.practiceId } : {}),
      },
    });
  },
  submitTheory(opts: {
    rule: Rule;
    practiceId?: string;
    requestId?: string;
  }): Promise<TheoryData> {
    return requestJson<TheoryData>('/api/theory', {
      method: 'POST',
      body: {
        requestId: opts.requestId ?? newRequestId(),
        rule: opts.rule,
        ...(opts.practiceId ? { practiceId: opts.practiceId } : {}),
      },
    });
  },
  getResults(): Promise<ResultsData> {
    return requestJson<ResultsData>('/api/results', { method: 'GET' });
  },
  getAtlas(): Promise<AtlasData> {
    return requestJson<AtlasData>('/api/atlas', { method: 'GET' });
  },
  updateSettings(patch: Partial<Settings>): Promise<Settings> {
    return requestJson<Settings>('/api/settings', {
      method: 'POST',
      body: { requestId: newRequestId(), ...patch },
    });
  },
  resetProgress(): Promise<{ reset: boolean }> {
    return requestJson<{ reset: boolean }>('/api/reset', {
      method: 'POST',
      body: { requestId: newRequestId() },
    });
  },
  listPractice(): Promise<PracticeSummary[]> {
    return requestJson<PracticeSummary[]>('/api/practice/list', {
      method: 'GET',
    });
  },
  startPractice(puzzleId: string): Promise<PracticeStartData> {
    return requestJson<PracticeStartData>('/api/practice/start', {
      method: 'POST',
      body: { requestId: newRequestId(), puzzleId },
    });
  },
  subscribe(): Promise<SubscribeData> {
    return requestJson<SubscribeData>('/api/subscribe', {
      method: 'POST',
      body: { requestId: newRequestId() },
    });
  },
  getProfile(): Promise<ProfileData> {
    return requestJson<ProfileData>('/api/profile', { method: 'GET' });
  },
  shareComment(): Promise<ShareCommentData> {
    return requestJson<ShareCommentData>('/api/share-comment', {
      method: 'POST',
      body: { requestId: newRequestId() },
    });
  },
};
