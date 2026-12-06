import type { PracticeSummary } from '../../shared/api';
import { t } from '../i18n/en';
import { Sheet } from './Sheet';

export const PracticeSheet = ({
  open,
  onClose,
  puzzles,
  loading,
  error,
  onSelectPuzzle,
}: {
  open: boolean;
  onClose: () => void;
  puzzles: readonly PracticeSummary[];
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
      ) : puzzles.length === 0 ? (
        <div className="plaque">{t('practice.empty')}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {puzzles.map((p) => (
            <button
              key={p.id}
              type="button"
              className="panel"
              onClick={() => onSelectPuzzle(p.id)}
              style={{
                padding: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: 'var(--paper-50)',
                cursor: 'pointer',
                minHeight: '48px',
              }}
            >
              <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
                #{String(p.dayNumber).padStart(3, '0')} · Tier {p.tier}
              </span>
              <span style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>
                {p.trapKind} trap →
              </span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
};
