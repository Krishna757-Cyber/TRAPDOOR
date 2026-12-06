import type { PracticeSummary } from '../../shared/api';
import { t } from '../i18n/en';
import { Sheet } from './Sheet';

export const PracticeSheet = ({
  open,
  onClose,
  puzzles,
  lockedPuzzleId,
  loading,
  error,
  onSelectPuzzle,
}: {
  open: boolean;
  onClose: () => void;
  puzzles: readonly PracticeSummary[];
  lockedPuzzleId?: string | undefined;
  loading: boolean;
  error?: string | null | undefined;
  onSelectPuzzle: (puzzleId: string) => void;
}) => {
  return (
    <Sheet open={open} title={t('practice.pickTitle')} onClose={onClose}>
      <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)' }}>
        Practice machines are unscored and never affect your streak or the
        community report.
      </p>
      {error && <div className="plaque danger">{error}</div>}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="skeleton-pulse"
              style={{ height: '52px' }}
            />
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {puzzles.map((p) => {
            const isLockedToday = lockedPuzzleId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className="panel"
                disabled={isLockedToday}
                onClick={() => onSelectPuzzle(p.id)}
                style={{
                  padding: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  color: isLockedToday ? 'var(--muted)' : 'var(--paper-50)',
                  opacity: isLockedToday ? 0.55 : 1,
                  cursor: isLockedToday ? 'not-allowed' : 'pointer',
                  minHeight: '48px',
                }}
              >
                <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
                  #{String(p.dayNumber).padStart(3, '0')} · Tier {p.tier}
                </span>
                <span style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>
                  {isLockedToday
                    ? 'Finish today’s official puzzle first'
                    : `${p.trapKind} trap →`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
};
