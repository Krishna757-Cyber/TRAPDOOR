import { useEffect, useRef, useState } from 'react';
import type { CardId, HypothesisChoice } from '../../shared';
import { CardTile } from '../components/CardTile';
import { t } from '../i18n/en';
import { soundEngine } from '../audio/sound';

const TILTS = [-1.5, 0.8, -0.6] as const;

export const BriefingScreen = ({
  starters,
  options,
  locking,
  onLockGuess,
}: {
  starters: readonly [CardId, CardId, CardId];
  options: readonly HypothesisChoice[];
  locking: boolean;
  onLockGuess: (optionId: string) => void;
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleChoose = (optionId: string) => {
    if (locking || selectedId !== null) return;
    soundEngine.unlock();
    soundEngine.playClick();
    setSelectedId(optionId);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onLockGuess(optionId);
    }, 320);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        flex: 1,
        minHeight: 0,
      }}
    >
      <div
        className="machine-window compactable"
        style={{
          flex: '0 0 38%',
          minHeight: '210px',
          justifyContent: 'space-between',
        }}
      >
        <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
          Starter evidence
        </span>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            padding: '6px 0',
          }}
        >
          {starters.map((id, i) => (
            <CardTile
              key={id}
              id={id}
              size="grid"
              state="accepted"
              starterDot
              tiltDeg={TILTS[i] ?? 0}
            />
          ))}
        </div>
        <span className="mono-label" style={{ color: 'var(--muted)' }}>
          All 3 accepted by the machine
        </span>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div>
          <h1
            style={{
              margin: '0 0 4px',
              fontFamily: 'var(--font-display)',
              fontSize: '1.25rem',
              lineHeight: 1.25,
              color: 'var(--paper-50)',
            }}
          >
            {t('brief.title')}
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: '0.9375rem',
              color: 'var(--paper-200)',
            }}
          >
            {t('brief.sub')}
          </p>
        </div>

        <div className="chip-grid" style={{ overflowY: 'auto' }}>
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`hyp-chip${selectedId === opt.id ? ' selected' : ''}`}
              disabled={locking}
              onClick={() => handleChoose(opt.id)}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            className={`hyp-chip full${selectedId === 'else' ? ' selected' : ''}`}
            disabled={locking}
            onClick={() => handleChoose('else')}
          >
            {t('guess.else')}
          </button>
          <button
            type="button"
            className={`hyp-chip full${selectedId === 'none' ? ' selected' : ''}`}
            disabled={locking}
            onClick={() => handleChoose('none')}
          >
            {t('guess.none')}
          </button>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: '0.75rem',
            lineHeight: 1.35,
            color: 'var(--muted)',
          }}
        >
          {t('brief.fine')}
        </p>
      </div>
    </div>
  );
};
