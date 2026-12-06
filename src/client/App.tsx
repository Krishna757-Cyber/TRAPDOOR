import { useCallback, useEffect, useState } from 'react';
import type { CardId, ExperimentRecord, HypothesisChoice, Rule, Tier } from '../shared';
import {
  DEFAULT_SETTINGS,
  type AtlasData,
  type InitData,
  type PracticeSummary,
  type ProfileData,
  type ResultsData,
  type Reveal,
  type Settings,
} from '../shared/api';
import { GearIcon, KeyIcon, SpeakerIcon } from './components/Icons';
import { PracticeSheet } from './components/PracticeSheet';
import { ProfileSheet } from './components/ProfileSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { useAnnounce, useReducedMotion, useSound } from './hooks/useGameHooks';
import { t } from './i18n/en';
import { AtlasScreen } from './screens/AtlasScreen';
import { BriefingScreen } from './screens/BriefingScreen';
import { InvestigateScreen } from './screens/InvestigateScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { RevealScreen } from './screens/RevealScreen';
import { TheoryScreen } from './screens/TheoryScreen';
import { TutorialFlow } from './screens/TutorialFlow';
import { apiClient, newRequestId } from './state/apiClient';

type ScreenPhase =
  | 'loading'
  | 'error'
  | 'tutorial'
  | 'briefing'
  | 'investigate'
  | 'theory'
  | 'reveal'
  | 'results'
  | 'atlas';

type ActiveRun = {
  practiceId?: string;
  puzzleId: string;
  dayNumber: number;
  dayKey?: string | undefined;
  weekday: string;
  tier: Tier;
  starters: [CardId, CardId, CardId];
  hypothesisOptions: HypothesisChoice[];
  lockedGuess: string | null;
  experiments: ExperimentRecord[];
  tokensLeft: number;
  attemptsLeft: number;
  reveal: Reveal | null;
};

function deriveInitialPhase(init: InitData): ScreenPhase {
  if (init.state === 'tutorialOnly') return 'tutorial';
  if (init.state === 'finished' && init.reveal) return 'results';
  if (init.state === 'new' && !init.settings.tutorialDone) return 'tutorial';
  if (!init.progress || init.progress.lockedGuess === null) return 'briefing';
  if (init.progress.tokensLeft === 0 || init.progress.attemptsLeft < 3) {
    return 'theory';
  }
  return 'investigate';
}

function buildRunFromInit(init: InitData): ActiveRun | null {
  if (!init.starters || !init.hypothesisOptions) return null;
  return {
    puzzleId: init.puzzleId,
    dayNumber: init.dayNumber,
    dayKey: init.dayKey,
    weekday: init.weekday,
    tier: init.tier,
    starters: init.starters,
    hypothesisOptions: init.hypothesisOptions,
    lockedGuess: init.progress?.lockedGuess ?? null,
    experiments: init.progress?.experiments ?? [],
    tokensLeft: init.progress?.tokensLeft ?? 8,
    attemptsLeft: init.progress?.attemptsLeft ?? 3,
    reveal: init.reveal ?? null,
  };
}

export const App = () => {
  const [phase, setPhase] = useState<ScreenPhase>('loading');
  const [initData, setInitData] = useState<InitData | null>(null);
  const [run, setRun] = useState<ActiveRun | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockingGuess, setLockingGuess] = useState(false);

  const [results, setResults] = useState<ResultsData | null>(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);

  const [atlas, setAtlas] = useState<AtlasData | null>(null);
  const [loadingAtlas, setLoadingAtlas] = useState(false);
  const [atlasError, setAtlasError] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [practiceList, setPracticeList] = useState<PracticeSummary[]>([]);
  const [loadingPractice, setLoadingPractice] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const reducedMotion = useReducedMotion(settings.reducedMotion);
  const sound = useSound(settings.sound);
  const { announcement, announce } = useAnnounce();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('hc', settings.highContrast);
    root.classList.toggle('reduced-motion', reducedMotion);
  }, [settings.highContrast, reducedMotion]);

  const loadInit = useCallback(async (signal?: AbortSignal) => {
    setErrorMsg(null);
    try {
      const data = await apiClient.getInit(signal);
      setInitData(data);
      setSettings(data.settings);
      setRun(buildRunFromInit(data));
      setPhase(deriveInitialPhase(data));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg(err instanceof Error ? err.message : t('error.retry'));
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void apiClient
      .getInit(ac.signal)
      .then((data) => {
        setErrorMsg(null);
        setInitData(data);
        setSettings(data.settings);
        setRun(buildRunFromInit(data));
        setPhase(deriveInitialPhase(data));
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : t('error.retry'));
        setPhase('error');
      });
    return () => ac.abort();
  }, []);

  const loadResults = useCallback(async () => {
    if (run?.practiceId || !initData?.me.signedIn) return;
    setLoadingResults(true);
    setResultsError(null);
    try {
      const data = await apiClient.getResults();
      setResults(data);
    } catch (err) {
      setResultsError(err instanceof Error ? err.message : t('error.retry'));
    } finally {
      setLoadingResults(false);
    }
  }, [initData?.me.signedIn, run?.practiceId]);

  const loadAtlas = useCallback(async () => {
    setLoadingAtlas(true);
    setAtlasError(null);
    try {
      const data = await apiClient.getAtlas();
      setAtlas(data);
    } catch (err) {
      setAtlasError(err instanceof Error ? err.message : t('error.retry'));
    } finally {
      setLoadingAtlas(false);
    }
  }, []);

  useEffect(() => {
    if (phase !== 'results' || run?.practiceId || !initData?.me.signedIn) {
      return;
    }
    let cancelled = false;
    void apiClient
      .getResults()
      .then((data) => {
        if (cancelled) return;
        setResultsError(null);
        setResults(data);
        setLoadingResults(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setResultsError(err instanceof Error ? err.message : t('error.retry'));
        setLoadingResults(false);
      });
    return () => {
      cancelled = true;
    };
  }, [phase, run?.practiceId, initData?.me.signedIn]);

  useEffect(() => {
    if (phase !== 'atlas' || atlas !== null) return;
    let cancelled = false;
    void apiClient
      .getAtlas()
      .then((data) => {
        if (cancelled) return;
        setAtlasError(null);
        setAtlas(data);
        setLoadingAtlas(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setAtlasError(err instanceof Error ? err.message : t('error.retry'));
        setLoadingAtlas(false);
      });
    return () => {
      cancelled = true;
    };
  }, [phase, atlas]);

  const handleUpdateSettings = async (patch: Partial<Settings>) => {
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    if (!initData?.me.signedIn) return;
    try {
      const saved = await apiClient.updateSettings(patch);
      setSettings(saved);
      if (phase === 'results') {
        void loadResults();
      }
      if (atlas !== null) {
        setAtlas(null);
      }
    } catch {
      // Keep local override on transient error
    }
  };

  const handleLockGuess = async (optionId: string) => {
    if (!run) return;
    setLockingGuess(true);
    try {
      const res = await apiClient.lockHypothesis(optionId, run.practiceId);
      setRun({ ...run, lockedGuess: res.lockedGuess });
      setPhase('investigate');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('error.retry'));
      setPhase('error');
    } finally {
      setLockingGuess(false);
    }
  };

  const handleRunExperiment = async (
    cardId: CardId,
    prediction: 'accept' | 'reject'
  ) => {
    if (!run) throw new Error('No active machine.');
    const index = run.experiments.length;
    const reqId = newRequestId();
    const res = await apiClient.runExperiment({
      requestId: reqId,
      index,
      cardId,
      prediction,
      ...(run.practiceId ? { practiceId: run.practiceId } : {}),
    });

    const record: ExperimentRecord = {
      index,
      cardId,
      prediction,
      verdict: res.verdict,
      surprise: res.surprise,
      counterexample: res.counterexample,
    };

    setRun((prev) =>
      prev
        ? {
          ...prev,
          experiments: [...prev.experiments, record],
          tokensLeft: res.tokensLeft,
        }
        : prev
    );
    return res;
  };

  const handleSubmitTheory = async (rule: Rule) => {
    if (!run) throw new Error('No active machine.');
    const reqId = newRequestId();
    const res = await apiClient.submitTheory({
      requestId: reqId,
      rule,
      ...(run.practiceId ? { practiceId: run.practiceId } : {}),
    });

    if (res.status === 'wrong') {
      setRun((prev) =>
        prev ? { ...prev, attemptsLeft: res.attemptsLeft } : prev
      );
      return res;
    }

    setRun((prev) => (prev ? { ...prev, reveal: res.reveal } : prev));
    if (!run.practiceId) {
      setInitData((prev) =>
        prev ? { ...prev, state: 'finished', reveal: res.reveal } : prev
      );
    }
    setPhase('reveal');
    return { status: res.status };
  };

  const handleOpenProfile = useCallback(async () => {
    if (!initData?.me.signedIn) return;
    setProfileOpen(true);
    setLoadingProfile(true);
    setProfileError(null);
    try {
      const data = await apiClient.getProfile();
      setProfile(data);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t('error.retry'));
    } finally {
      setLoadingProfile(false);
    }
  }, [initData?.me.signedIn]);

  const handleOpenPractice = async () => {
    setPracticeOpen(true);
    if (practiceList.length > 0) return;
    setLoadingPractice(true);
    setPracticeError(null);
    try {
      const list = await apiClient.listPractice();
      setPracticeList(list);
    } catch (err) {
      setPracticeError(err instanceof Error ? err.message : t('error.retry'));
    } finally {
      setLoadingPractice(false);
    }
  };

  const handleStartPractice = async (puzzleId: string) => {
    setPracticeOpen(false);
    setResults(null);
    setAtlas(null);
    setPhase('loading');
    try {
      const started = await apiClient.startPractice(puzzleId);
      setRun({
        practiceId: started.practiceId,
        puzzleId: started.puzzleId,
        dayNumber:
          practiceList.find((p) => p.id === puzzleId)?.dayNumber ?? 0,
        weekday: 'Practice',
        tier: started.tier,
        starters: started.starters,
        hypothesisOptions: started.hypothesisOptions,
        lockedGuess: null,
        experiments: [],
        tokensLeft: 8,
        attemptsLeft: 3,
        reveal: null,
      });
      setPhase('briefing');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('error.retry'));
      setPhase('error');
    }
  };

  const handleResetProgress = async () => {
    await apiClient.resetProgress();
    setSettingsOpen(false);
    setResults(null);
    setAtlas(null);
    setPhase('loading');
    await loadInit();
  };

  const dayStr = run
    ? `#${String(run.dayNumber).padStart(3, '0')}`
    : initData
      ? `#${String(initData.dayNumber).padStart(3, '0')}`
      : '';

  const isScrollable =
    phase === 'results' || phase === 'atlas' || phase === 'reveal';

  return (
    <div className={`app-shell${isScrollable ? ' scrollable' : ''}`}>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <header className="header-bar">
        <div className="brand-group">
          <span className="brand-seal" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="8" cy="8" r="2" fill="currentColor" />
            </svg>
          </span>
          <span className="brand-wordmark">{t('app.name')}</span>
          {run?.practiceId ? (
            <span
              className="mono-label"
              style={{
                padding: '2px 7px',
                borderRadius: '999px',
                background: 'rgba(217, 181, 101, 0.2)',
                border: '1px solid rgba(233, 206, 143, 0.45)',
                color: 'var(--brass-300)',
              }}
            >
              {t('practice.badge')} {dayStr}
            </span>
          ) : (
            <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
              {dayStr}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {initData?.me.signedIn && (
            <button
              type="button"
              className="icon-btn mono-label"
              aria-label="Open Field Dossier and Badges"
              onClick={() => {
                void handleOpenProfile();
              }}
              style={{
                width: 'auto',
                padding: '0 10px',
                gap: '5px',
                color: 'var(--brass-300)',
              }}
            >
              <KeyIcon size={14} />
              <span>{initData.me.streak}</span>
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={settings.sound ? 'Mute sound' : 'Unmute sound'}
            onClick={() => {
              sound.unlock();
              void handleUpdateSettings({ sound: !settings.sound });
            }}
          >
            <SpeakerIcon muted={!settings.sound} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('settings.title')}
            onClick={() => setSettingsOpen(true)}
          >
            <GearIcon />
          </button>
        </div>
      </header>

      {phase === 'loading' && (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div
            className="machine-window"
            style={{ height: '240px', justifyContent: 'center', alignItems: 'center' }}
          >
            <div
              className="skeleton-pulse"
              style={{ width: '96px', height: '132px' }}
            />
          </div>
          <div className="skeleton-pulse" style={{ height: '56px' }} />
          <div className="skeleton-pulse" style={{ height: '56px' }} />
        </div>
      )}

      {phase === 'error' && (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '12px',
          }}
        >
          <div className="plaque danger">
            {errorMsg ?? t('error.retry')}
          </div>
          <button
            type="button"
            className="brass-btn brass"
            onClick={() => {
              setPhase('loading');
              void loadInit();
            }}
          >
            Tap to retry
          </button>
        </div>
      )}

      {phase === 'tutorial' && initData && (
        <TutorialFlow
          signedIn={initData.me.signedIn}
          onDone={() => {
            if (initData.me.signedIn) {
              void handleUpdateSettings({ tutorialDone: true });
              setPhase(
                !run?.lockedGuess ? 'briefing' : 'investigate'
              );
            } else {
              // Guests can replay warm-up from the start
              setPhase('loading');
              void loadInit();
            }
          }}
        />
      )}

      {phase === 'briefing' && run && (
        <BriefingScreen
          dayNumber={run.dayNumber}
          dayKey={run.dayKey}
          tier={run.tier}
          starters={run.starters}
          options={run.hypothesisOptions}
          locking={lockingGuess}
          onLockGuess={(optionId) => {
            void handleLockGuess(optionId);
          }}
        />
      )}

      {phase === 'investigate' && run && (
        <InvestigateScreen
          starterIds={run.starters}
          lockedGuess={run.lockedGuess}
          experiments={run.experiments}
          tokensLeft={run.tokensLeft}
          reducedMotion={reducedMotion}
          onRunExperiment={handleRunExperiment}
          onProceedToTheory={() => setPhase('theory')}
          onAnnounce={announce}
        />
      )}

      {phase === 'theory' && run && (
        <TheoryScreen
          tier={run.tier}
          starterIds={run.starters}
          lockedGuess={run.lockedGuess}
          experiments={run.experiments}
          attemptsLeft={run.attemptsLeft}
          tokensLeft={run.tokensLeft}
          reducedMotion={reducedMotion}
          onSubmitTheory={handleSubmitTheory}
          onBackToInvestigate={() => setPhase('investigate')}
        />
      )}

      {phase === 'reveal' && run?.reveal && (
        <RevealScreen
          reveal={run.reveal}
          lockedGuess={run.lockedGuess}
          starterIds={run.starters}
          experiments={run.experiments}
          reducedMotion={reducedMotion}
          onDone={() => setPhase('results')}
        />
      )}

      {phase === 'results' && run?.reveal && initData && (
        <ResultsScreen
          dayNumber={run.dayNumber}
          weekday={run.weekday}
          endsAtUtc={initData.endsAtUtc}
          subredditName={initData.subredditName}
          username={initData.me.username}
          lockedGuess={run.lockedGuess}
          reveal={run.reveal}
          experiments={run.experiments}
          results={results}
          loadingResults={
            loadingResults ||
            (!run.practiceId &&
              initData.me.signedIn &&
              !results &&
              !resultsError)
          }
          resultsError={resultsError}
          beaconEnabled={settings.beacon}
          isPractice={Boolean(run.practiceId)}
          reducedMotion={reducedMotion}
          onToggleBeacon={(beacon) => {
            void handleUpdateSettings({ beacon });
          }}
          onOpenAtlas={() => setPhase('atlas')}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenPractice={() => {
            void handleOpenPractice();
          }}
          onBackToToday={() => {
            setResults(null);
            setAtlas(null);
            setPhase('loading');
            void loadInit();
          }}
          onRetryResults={() => {
            void loadResults();
          }}
          onSubscribe={async () => {
            const res = await apiClient.subscribe();
            return res.message;
          }}
          onShareComment={async () => {
            const res = await apiClient.shareComment();
            return res.message;
          }}
        />
      )}

      {phase === 'atlas' && run?.reveal && (
        <AtlasScreen
          atlas={atlas}
          loading={loadingAtlas}
          error={atlasError}
          reveal={run.reveal}
          experiments={run.experiments}
          reducedMotion={reducedMotion}
          onRetry={() => {
            void loadAtlas();
          }}
          onClose={() => setPhase('results')}
        />
      )}

      <ProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        loading={loadingProfile}
        error={profileError}
        onRetry={() => {
          void handleOpenProfile();
        }}
        onOpenPractice={() => {
          void handleOpenPractice();
        }}
      />

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        signedIn={Boolean(initData?.me.signedIn)}
        onUpdate={(patch) => {
          void handleUpdateSettings(patch);
        }}
        onReset={handleResetProgress}
        onOpenPractice={() => {
          void handleOpenPractice();
        }}
      />

      <PracticeSheet
        open={practiceOpen}
        onClose={() => setPracticeOpen(false)}
        puzzles={practiceList}
        lockedPuzzleId={
          initData && initData.state !== 'finished' ? initData.puzzleId : undefined
        }
        loading={loadingPractice}
        error={practiceError}
        onSelectPuzzle={(pid) => {
          void handleStartPractice(pid);
        }}
      />
    </div>
  );
};
