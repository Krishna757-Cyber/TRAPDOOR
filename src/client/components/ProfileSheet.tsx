import { WEEKLY_CALENDAR } from '../../shared';
import type { ProfileData } from '../../shared/api';
import { t } from '../i18n/en';
import { KeyIcon } from './Icons';
import { Sheet } from './Sheet';

const ORDERED_WEEK_SLOTS = [1, 2, 3, 4, 5, 6, 0].map(
  (idx) => WEEKLY_CALENDAR[idx]!
);

const BADGES = [
  {
    id: 'counter_hunter',
    title: 'Counter Hunter',
    desc: 'Break your own first hypothesis',
  },
  {
    id: 'sharp_mind',
    title: 'Sharp Mind',
    desc: 'Solve in 4 or fewer experiments',
  },
  {
    id: 'trap_master',
    title: 'Trap Master',
    desc: 'Complete 7 solves',
  },
  {
    id: 'unshakable',
    title: 'Unshakable',
    desc: 'Reach a 30-day streak',
  },
] as const;

export const ProfileSheet = ({
  open,
  onClose,
  profile,
  loading,
  error,
  onRetry,
  onOpenPractice,
}: {
  open: boolean;
  onClose: () => void;
  profile: ProfileData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenPractice: () => void;
}) => {
  const earned = new Set(profile?.badges ?? []);

  return (
    <Sheet open={open} title="Field Dossier" onClose={onClose}>
      {loading && (
        <div className="skeleton-pulse" style={{ height: '140px' }} />
      )}
      {error && (
        <div className="plaque danger">
          {error}{' '}
          <button type="button" className="brass-btn ghost sm" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      {profile && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
              textAlign: 'center',
            }}
          >
            <div
              className="panel"
              style={{
                padding: '10px 6px',
                background: 'rgba(7, 11, 22, 0.7)',
                boxShadow: 'var(--shadow-recess)',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  color: 'var(--brass-300)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <KeyIcon size={15} />
                {profile.streak}
              </div>
              <div className="mono-label" style={{ color: 'var(--muted)' }}>
                Streak
              </div>
            </div>
            <div
              className="panel"
              style={{
                padding: '10px 6px',
                background: 'rgba(7, 11, 22, 0.7)',
                boxShadow: 'var(--shadow-recess)',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                }}
              >
                {profile.bestStreak}
              </div>
              <div className="mono-label" style={{ color: 'var(--muted)' }}>
                Best
              </div>
            </div>
            <div
              className="panel"
              style={{
                padding: '10px 6px',
                background: 'rgba(7, 11, 22, 0.7)',
                boxShadow: 'var(--shadow-recess)',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                }}
              >
                {profile.solves}
              </div>
              <div className="mono-label" style={{ color: 'var(--muted)' }}>
                Solves
              </div>
            </div>
          </div>

          <div
            className="panel"
            style={{
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div className="mono-label" style={{ color: 'var(--brass-300)' }}>
              Commendations ({earned.size}/4)
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
              }}
            >
              {BADGES.map((b) => {
                const isLit = earned.has(b.id);
                const progressText =
                  !isLit && b.id === 'trap_master'
                    ? ` (${Math.min(7, profile.solves)}/7)`
                    : !isLit && b.id === 'unshakable'
                      ? ` (${Math.min(30, profile.bestStreak)}/30)`
                      : '';
                return (
                  <div
                    key={b.id}
                    className="panel"
                    style={{
                      padding: '8px 10px',
                      background: isLit
                        ? 'rgba(255, 200, 87, 0.12)'
                        : 'var(--ink-900)',
                      borderColor: isLit
                        ? 'var(--lamp-400)'
                        : 'rgba(233, 206, 143, 0.14)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.8125rem',
                        fontWeight: 600,
                        color: isLit ? 'var(--lamp-200)' : 'var(--paper-200)',
                      }}
                    >
                      {isLit ? '★ ' : '○ '}
                      {b.title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                      {b.desc}
                      {progressText}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="panel"
            style={{
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div className="mono-label" style={{ color: 'var(--brass-300)' }}>
              Weekly Trap Schedule
            </div>
            {ORDERED_WEEK_SLOTS.map((slot) => {
              const isToday = slot.weekday === profile.weekday;
              return (
                <div
                  key={slot.weekday}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '5px 8px',
                    borderRadius: '8px',
                    background: isToday
                      ? 'rgba(217, 181, 101, 0.16)'
                      : 'var(--ink-900)',
                    border: isToday
                      ? '1px solid var(--brass-400)'
                      : '1px solid transparent',
                    fontSize: '0.8125rem',
                  }}
                >
                  <span>
                    {slot.weekday}
                    {isToday ? ' · TODAY' : ''}
                  </span>
                  <span
                    className="mono-label"
                    style={{
                      color: isToday ? 'var(--lamp-200)' : 'var(--muted)',
                    }}
                  >
                    T{slot.tier} · {slot.trapLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      <button
        type="button"
        className="brass-btn secondary sm"
        onClick={() => {
          onClose();
          onOpenPractice();
        }}
      >
        {t('result.practice')}
      </button>
    </Sheet>
  );
};
