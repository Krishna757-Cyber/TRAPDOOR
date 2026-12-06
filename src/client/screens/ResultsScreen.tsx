import { useEffect, useState } from 'react';
import { atomFromId, type ExperimentRecord } from '../../shared';
import type { ResultsData, Reveal } from '../../shared/api';
import { t } from '../i18n/en';
import { useCountdown } from '../hooks/useGameHooks';
import { KeyIcon } from '../components/Icons';

const BADGE_NAMES: Record<string, { title: string; desc: string }> = {
  counter_hunter: {
    title: 'Counter Hunter',
    desc: 'Broke your first guess',
  },
  sharp_mind: {
    title: 'Sharp Mind',
    desc: 'Solved in ≤ 4 experiments',
  },
  trap_master: {
    title: 'Trap Master',
    desc: '7 daily solves',
  },
  unshakable: {
    title: 'Unshakable',
    desc: '30-day streak',
  },
};

function buildShareText(opts: {
  dayNumber: number;
  reveal: Reveal;
  experiments: readonly ExperimentRecord[];
}): string {
  const num = String(opts.dayNumber).padStart(3, '0');
  const line2 =
    opts.reveal.status === 'solved'
      ? `Solved in ${opts.experiments.length}/8${
          opts.reveal.firstGuessBroken ? ' · broke my first guess' : ''
        }`
      : `Machine jammed (${opts.experiments.length}/8)`;
  const emojis =
    opts.experiments.length > 0
      ? opts.experiments
          .map((e) => (e.verdict === 'accept' ? '🟨' : '⬛'))
          .join('')
      : '⬛';
  return `TRAPDOOR #${num}\n${line2}\n${emojis}\nNo rule, no spoilers.`;
}

function useCountUp(target: number, disabled: boolean): number {
  const [val, setVal] = useState(() => (disabled ? target : 0));

  useEffect(() => {
    if (disabled) {
      return;
    }
    const start = performance.now();
    const duration = 600;
    let rafId = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, disabled]);

  return disabled ? target : val;
}

export const ResultsScreen = ({
  dayNumber,
  weekday,
  endsAtUtc,
  subredditName,
  lockedGuess,
  reveal,
  experiments,
  results,
  loadingResults,
  resultsError,
  beaconEnabled,
  isPractice,
  reducedMotion,
  onToggleBeacon,
  onOpenAtlas,
  onOpenSettings,
  onOpenPractice,
  onBackToToday,
  onRetryResults,
  onSubscribe,
  onShareComment,
}: {
  dayNumber: number;
  weekday: string;
  endsAtUtc: string;
  subredditName: string | null;
  lockedGuess: string | null;
  reveal: Reveal;
  experiments: readonly ExperimentRecord[];
  results: ResultsData | null;
  loadingResults: boolean;
  resultsError: string | null;
  beaconEnabled: boolean;
  isPractice: boolean;
  reducedMotion: boolean;
  onToggleBeacon: (next: boolean) => void;
  onOpenAtlas: () => void;
  onOpenSettings: () => void;
  onOpenPractice: () => void;
  onBackToToday: () => void;
  onRetryResults: () => void;
  onSubscribe: () => Promise<string>;
  onShareComment?: (() => Promise<string>) | undefined;
}) => {
  const countdown = useCountdown(endsAtUtc);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [subNote, setSubNote] = useState<string | null>(null);

  const animatedScore = useCountUp(reveal.score.total, reducedMotion);
  const streakNum = results?.me.streak ?? 0;
  const shareText = buildShareText({ dayNumber, reveal, experiments });

  const hasSpecificGuess =
    Boolean(lockedGuess) && atomFromId(lockedGuess!) !== null;
  const acceptTests = Math.round(
    reveal.profile.positiveTestRatio * experiments.length
  );
  const failTests = Math.max(0, experiments.length - acceptTests);

  const handleShare = async () => {
    setShareOpen(true);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        setShareNotice(t('result.copied'));
      } else {
        setShareNotice('Select and copy the text below.');
      }
    } catch {
      setShareNotice('Select and copy the text below.');
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        paddingBottom: '12px',
      }}
    >
      <div className="panel" style={{ padding: '16px' }}>
        <div
          className="mono-label"
          style={{ color: 'var(--brass-300)', marginBottom: '4px' }}
        >
          TRAPDOOR NO. {String(dayNumber).padStart(3, '0')} · {weekday}
        </div>
        <h1
          style={{
            margin: '0 0 12px',
            fontFamily: 'var(--font-display)',
            fontSize: '1.75rem',
            lineHeight: 1.15,
            color:
              reveal.status === 'solved'
                ? 'var(--lamp-200)'
                : 'var(--paper-50)',
          }}
        >
          {reveal.status === 'solved'
            ? t('reveal.solved')
            : t('reveal.jammed')}
        </h1>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '8px',
            textAlign: 'center',
          }}
        >
          <div className="panel" style={{ padding: '10px 6px', background: 'var(--ink-900)' }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '2rem',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {experiments.length}/8
            </div>
            <div className="mono-label" style={{ color: 'var(--muted)' }}>
              Tests
            </div>
          </div>
          <div className="panel" style={{ padding: '10px 6px', background: 'var(--ink-900)' }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '2rem',
                fontWeight: 700,
                color: 'var(--brass-300)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {animatedScore}
            </div>
            <div className="mono-label" style={{ color: 'var(--muted)' }}>
              Score
            </div>
          </div>
          <div className="panel" style={{ padding: '10px 6px', background: 'var(--ink-900)' }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '2rem',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <KeyIcon size={18} />
              {streakNum}
            </div>
            <div className="mono-label" style={{ color: 'var(--muted)' }}>
              Streak
            </div>
          </div>
        </div>
      </div>

      <div
        className="panel"
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div className="mono-label" style={{ color: 'var(--brass-300)' }}>
          Reasoning Profile
        </div>
        <div style={{ fontSize: '0.875rem', lineHeight: 1.45, color: 'var(--paper-200)' }}>
          <div>
            {hasSpecificGuess
              ? `• You tested ${acceptTests} card${acceptTests === 1 ? '' : 's'} your guess said would pass, and ${failTests} it said would fail.`
              : '• Your opening guess was open-ended, so no positive-test filter applied.'}
          </div>
          <div>
            •{' '}
            {reveal.profile.counterexampleFound
              ? 'You found a counterexample.'
              : 'No counterexample recorded against your first guess.'}
          </div>
          <div>
            • Informative tests: {reveal.profile.informativeTests} of{' '}
            {experiments.length}.
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {reveal.score.solve > 0 && (
            <span className="mono-label chip-pill lit">+{reveal.score.solve} Solve</span>
          )}
          {reveal.score.brokeGuess > 0 && (
            <span className="mono-label chip-pill lit">+{reveal.score.brokeGuess} Broke guess</span>
          )}
          {reveal.score.unused > 0 && (
            <span className="mono-label chip-pill">+{reveal.score.unused} Unused tokens</span>
          )}
          {reveal.score.firstTry > 0 && (
            <span className="mono-label chip-pill">+{reveal.score.firstTry} First try</span>
          )}
          <span className="mono-label chip-pill">+{reveal.score.completion} Completion</span>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
          {t('result.edu')}
        </div>
      </div>

      {!isPractice && (
        <>
          <div
            className="panel"
            style={{
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className="mono-label" style={{ color: 'var(--brass-300)' }}>
              {t('result.report')}
            </div>

            {loadingResults && (
              <div className="skeleton-pulse" style={{ height: '72px' }} />
            )}

            {resultsError && (
              <div className="plaque">
                {resultsError}{' '}
                <button
                  type="button"
                  className="brass-btn ghost sm"
                  onClick={onRetryResults}
                >
                  Retry
                </button>
              </div>
            )}

            {!loadingResults && !resultsError && results && !results.community && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.875rem',
                    color: 'var(--paper-200)',
                  }}
                >
                  {results.earlyTally && results.earlyTally.finishers > 0
                    ? `Early tally: ${results.earlyTally.finishers} of 10 finishers so far (${results.earlyTally.solvedCount} solved · ${results.earlyTally.brokeCount} broke their first guess). Full chart unlocks at 10.`
                    : t('result.empty')}
                </p>
                <div
                  style={{
                    height: '8px',
                    borderRadius: '999px',
                    background: 'var(--ink-900)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          10,
                          (results.earlyTally?.finishers ?? results.leaderboard.length) * 10
                        )
                      )}%`,
                      height: '100%',
                      background: 'var(--brass-400)',
                    }}
                  />
                </div>
              </div>
            )}

            {results?.community && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {results.community.firstGuess.map((bar) => (
                  <div
                    key={bar.optionId}
                    style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.8125rem',
                      }}
                    >
                      <span>{bar.label}</span>
                      <span className="mono-label">
                        {Math.round(bar.share * 100)}%
                      </span>
                    </div>
                    <div
                      style={{
                        height: '8px',
                        borderRadius: '999px',
                        background: 'var(--ink-900)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.round(bar.share * 100)}%`,
                          height: '100%',
                          background: 'var(--brass-400)',
                        }}
                      />
                    </div>
                  </div>
                ))}

                <div style={{ fontSize: '0.8125rem', color: 'var(--paper-200)', paddingTop: '4px' }}>
                  Solved by {Math.round(results.community.solvedRate * 100)}% ·
                  Broke their first guess:{' '}
                  {Math.round(results.community.counterexampleRate * 100)}%
                </div>
                {results.community.topWrong && (
                  <div style={{ fontSize: '0.8125rem', color: 'var(--brass-300)' }}>
                    Today’s most popular wrong assumption:{' '}
                    {results.community.topWrong.label}
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            className="panel"
            style={{
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
                {t('result.leaderboard')}
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--muted)',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                {t('result.hideLink')}
              </button>
            </div>

            {results && results.leaderboard.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {results.leaderboard.map((row) => (
                  <div
                    key={`${row.rank}-${row.username}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.875rem',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      background: 'var(--ink-900)',
                    }}
                  >
                    <span>
                      <strong className="mono-label" style={{ color: 'var(--brass-300)', marginRight: '8px' }}>
                        #{row.rank}
                      </strong>
                      {row.username}
                    </span>
                    <span className="mono-label">
                      {row.score} pts · {row.experiments}/8
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>
                No public entries yet.
              </div>
            )}
          </div>

          {results && results.me.badges.length > 0 && (
            <div
              className="panel"
              style={{
                padding: '14px 16px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              {results.me.badges.map((id) => {
                const badge = BADGE_NAMES[id];
                if (!badge) return null;
                return (
                  <span
                    key={id}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '999px',
                      border: '1px solid rgba(233, 206, 143, 0.35)',
                      background: 'var(--ink-900)',
                      fontSize: '0.75rem',
                      color: 'var(--lamp-200)',
                    }}
                    title={badge.desc}
                  >
                    ★ {badge.title}
                  </span>
                );
              })}
            </div>
          )}

          <label
            className="panel"
            style={{
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>
                {t('result.beacon')}
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                {t('result.beaconHelp')}
              </span>
            </span>
            <input
              type="checkbox"
              checked={beaconEnabled}
              onChange={(e) => onToggleBeacon(e.target.checked)}
              style={{ width: '20px', height: '20px', accentColor: '#D9B565' }}
            />
          </label>
        </>
      )}

      {shareOpen && (
        <div
          className="panel"
          style={{
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {shareNotice && (
            <div style={{ fontSize: '0.8125rem', color: 'var(--lamp-200)' }}>
              {shareNotice}
            </div>
          )}
          <textarea
            readOnly
            rows={4}
            value={shareText}
            aria-label="Shareable result text"
            style={{
              width: '100%',
              background: 'var(--ink-950)',
              color: 'var(--paper-50)',
              border: '1px solid var(--ink-600)',
              borderRadius: '8px',
              padding: '8px',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              resize: 'none',
            }}
          />
          {!isPractice && onShareComment && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <button
                type="button"
                className="brass-btn secondary sm"
                disabled={postingComment}
                onClick={() => {
                  setPostingComment(true);
                  setCommentNotice(null);
                  void onShareComment()
                    .then((msg) => setCommentNotice(msg))
                    .catch((err: unknown) =>
                      setCommentNotice(
                        err instanceof Error ? err.message : t('error.retry')
                      )
                    )
                    .finally(() => setPostingComment(false));
                }}
              >
                {postingComment ? 'Posting…' : 'Post trace to Reddit comments'}
              </button>
              {commentNotice && (
                <div style={{ fontSize: '0.75rem', color: 'var(--lamp-200)' }}>
                  {commentNotice}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          className="brass-btn ghost sm"
          style={{ width: '100%' }}
          onClick={isPractice ? onBackToToday : onOpenPractice}
        >
          {isPractice ? t('practice.back') : t('result.practice')}
        </button>
        {subredditName && !isPractice && (
          <button
            type="button"
            className="brass-btn ghost sm"
            style={{ width: '100%' }}
            onClick={() => {
              void onSubscribe()
                .then((msg) => setSubNote(msg))
                .catch((err: unknown) =>
                  setSubNote(err instanceof Error ? err.message : t('error.retry'))
                );
            }}
          >
            {t('result.join', { sub: subredditName })}
          </button>
        )}
        {subNote && (
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
            {subNote}
          </div>
        )}
        <div className="mono-label" style={{ color: 'var(--muted)' }}>
          {t('result.next', { time: countdown })}
        </div>
      </div>

      <div className="sticky-bar">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isPractice ? '1fr' : '1fr 1fr',
            gap: '10px',
          }}
        >
          <button
            type="button"
            className="brass-btn brass"
            onClick={() => {
              void handleShare();
            }}
          >
            {t('result.share')}
          </button>
          {!isPractice && (
            <button
              type="button"
              className="brass-btn secondary"
              onClick={onOpenAtlas}
            >
              {t('result.atlas')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
