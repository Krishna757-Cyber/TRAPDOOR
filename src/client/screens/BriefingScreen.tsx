import { useEffect, useRef, useState } from 'react';
import type { CardId, HypothesisChoice } from '../../shared';
import { CardTile } from '../components/CardTile';
import { t } from '../i18n/en';
import { soundEngine } from '../audio/sound';

const TILTS = [-1.5, 0.8, -0.6] as const;

export const BriefingScreen = ({
  dayNumber,
  dayKey,
  tier,
  starters,
  options,
  locking,
  onLockGuess,
}: {
  dayNumber?: number | undefined;
  dayKey?: string | undefined;
  tier?: number | undefined;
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
        className="machine-window compactable briefing-machine-window"
        style={{
          flex: '0 0 43%',
          justifyContent: 'space-between',
        }}
      >
        <span className="rivet" style={{ top: '8px', left: '8px' }} aria-hidden="true" />
        <span className="rivet" style={{ top: '8px', right: '8px' }} aria-hidden="true" />
        <span className="rivet" style={{ bottom: '8px', left: '8px' }} aria-hidden="true" />
        <span className="rivet" style={{ bottom: '8px', right: '8px' }} aria-hidden="true" />

        <svg className="machine-reticle" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <circle cx="60" cy="60" r="54" stroke="#E9CE8F" strokeWidth="0.7" strokeDasharray="3 5" />
          <circle cx="60" cy="60" r="42" stroke="#C39A45" strokeWidth="0.8" strokeOpacity="0.6" />
        </svg>

        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
            {dayNumber ? `NO. ${String(dayNumber).padStart(3, '0')}` : 'BRIEFING'}
            {dayKey ? ` · ${dayKey} UTC` : ''}
          </span>
          {tier && (
            <span className="mono-label chip-pill lit">Tier {tier}</span>
          )}
        </div>
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '8px 0',
          }}
        >
          {starters.map((id, i) => (
            <div
              key={id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <CardTile
                id={id}
                size="slot"
                state="accepted"
                starterDot
                tiltDeg={TILTS[i] ?? 0}
              />
              <span
                className="mono-label"
                aria-hidden="true"
                style={{ fontSize: '0.625rem', color: 'var(--brass-400)' }}
              >
                {i === 0 ? 'I' : i === 1 ? 'II' : 'III'}
              </span>
            </div>
          ))}
        </div>
        <span
          className="mono-label"
          style={{
            position: 'relative',
            zIndex: 1,
            color: 'var(--paper-200)',
            fontSize: '0.6875rem',
            letterSpacing: '0.05em',
          }}
        >
          3 accepted · 8 experiments to solve
        </span>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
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

        <div
          className="plaque warm"
          style={{ padding: '8px 12px', fontSize: '0.8125rem', color: 'var(--paper-200)' }}
        >
          <strong style={{ color: 'var(--lamp-200)' }}>Investigator tip:</strong>{' '}
          Confirming tests prove little. Pick cards that could{' '}
          <strong style={{ color: 'var(--paper-50)' }}>break</strong> your hunch (+15 pts).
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
            margin: 'auto 0 0',
            fontSize: '0.75rem',
            lineHeight: 1.35,
            color: selectedId ? 'var(--brass-300)' : 'var(--muted)',
          }}
        >
          {selectedId ? 'Locking opening hypothesis…' : t('brief.fine')}
        </p>
      </div>
    </div>
  );
};
