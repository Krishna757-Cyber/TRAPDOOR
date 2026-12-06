import { cardName, type CardId } from '../../shared';
import { t } from '../i18n/en';
import { CardTile } from './CardTile';
import { CheckGlyph, CrossGlyph, GearIcon } from './Icons';

export type StampFeedback = {
  readonly cardId: CardId;
  readonly verdict: 'accept' | 'reject';
  readonly counterexample?: boolean | undefined;
};

export type MachineWindowProps = {
  experimentIndex: number;
  tokensLeft: number;
  selectedId: CardId | null;
  thinking: boolean;
  stampFeedback: StampFeedback | null;
  verdicts?: readonly ('accept' | 'reject')[] | undefined;
  compactable?: boolean;
};

export const TokenRow = ({
  total = 8,
  spent,
  verdicts,
}: {
  total?: number;
  spent: number;
  verdicts?: readonly ('accept' | 'reject')[] | undefined;
}) => (
  <div
    className="token-row"
    role="img"
    aria-label={`${total - spent} of ${total} experiment tokens remaining`}
  >
    {Array.from({ length: total }, (_, idx) => {
      const isSpent = idx < spent;
      const verdictClass =
        isSpent && verdicts?.[idx] ? ` ${verdicts[idx]}` : '';
      const isNext = !isSpent && idx === spent;
      return (
        <span
          key={idx}
          className={`token-dot${isSpent ? ` spent${verdictClass}` : isNext ? ' next-charge' : ''}`}
          title={
            isSpent
              ? verdicts?.[idx] === 'accept'
                ? `Test ${idx + 1}: Accepted`
                : verdicts?.[idx] === 'reject'
                  ? `Test ${idx + 1}: Rejected`
                  : `Test ${idx + 1}: Spent`
              : `Charge ${idx + 1}: Ready`
          }
        />
      );
    })}
  </div>
);

export const MachineWindow = ({
  experimentIndex,
  tokensLeft,
  selectedId,
  thinking,
  stampFeedback,
  verdicts,
  compactable = true,
}: MachineWindowProps) => {
  const spent = 8 - tokensLeft;
  const activeCardId = stampFeedback?.cardId ?? selectedId;

  const lampState = thinking
    ? 'thinking'
    : stampFeedback
      ? stampFeedback.verdict
      : 'idle';

  const machineVerdictClass = stampFeedback
    ? `${
        stampFeedback.verdict === 'accept' ? ' verdict-accept' : ' verdict-reject'
      }${stampFeedback.counterexample ? ' counterexample-hit' : ''}`
    : '';

  return (
    <section
      className={`machine-window${compactable ? ' compactable' : ''}${machineVerdictClass}`}
      style={{ minHeight: '214px', flex: '0 0 auto' }}
      aria-label="Verdict Machine"
    >
      <span className="rivet" style={{ top: '8px', left: '8px' }} aria-hidden="true" />
      <span className="rivet" style={{ top: '8px', right: '8px' }} aria-hidden="true" />
      <span className="rivet" style={{ bottom: '8px', left: '8px' }} aria-hidden="true" />
      <span className="rivet" style={{ bottom: '8px', right: '8px' }} aria-hidden="true" />

      {/* Mechanical calibration dial ring behind specimen chamber */}
      <svg
        className={`machine-reticle${thinking ? ' spinning' : ''}`}
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r="54"
          stroke="#E9CE8F"
          strokeWidth="0.7"
          strokeDasharray="3 5"
        />
        <circle
          cx="60"
          cy="60"
          r="44"
          stroke="#C39A45"
          strokeWidth="0.8"
          strokeOpacity="0.65"
        />
        <path
          d="M60 3V10M60 110V117M3 60H10M110 60H117"
          stroke="#E9CE8F"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>

      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <filter id="ink-stamp-displacement">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.8"
              numOctaves="2"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="1.5"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span
          className="mono-label"
          style={{
            color: 'var(--brass-300)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
          }}
        >
          <span className={`lamp-beacon ${lampState}`} aria-hidden="true" />
          {t('test.counter', { i: Math.min(8, experimentIndex + 1) })}
        </span>
        <span
          className="mono-label"
          style={{
            color: thinking
              ? 'var(--lamp-400)'
              : stampFeedback
                ? stampFeedback.verdict === 'accept'
                  ? 'var(--accept-fg)'
                  : 'var(--reject-fg)'
                : 'var(--muted)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          {thinking ? (
            <>
              <span
                style={{
                  display: 'inline-flex',
                  animation: 'spin 600ms linear infinite',
                }}
              >
                <GearIcon size={14} />
              </span>
              Checking…
            </>
          ) : stampFeedback ? (
            stampFeedback.counterexample
              ? 'COUNTEREXAMPLE · +15'
              : stampFeedback.verdict === 'accept'
                ? 'VERDICT · PASS'
                : 'VERDICT · FAIL'
          ) : (
            `${tokensLeft} left`
          )}
        </span>
      </div>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '6px 0',
        }}
      >
        {activeCardId !== null ? (
          <div
            key={`specimen-${activeCardId}-${stampFeedback ? 'stamped' : 'armed'}`}
            className={`machine-chamber-well${stampFeedback ? '' : ' card-entering'}`}
          >
            <CardTile
              id={activeCardId}
              size="slot"
              counterexampleDot={Boolean(stampFeedback?.counterexample)}
              state={
                stampFeedback
                  ? stampFeedback.verdict === 'accept'
                    ? 'accepted'
                    : 'rejected'
                  : 'selected'
              }
            />
            {stampFeedback && (
              <>
                <span
                  key={`ring-${experimentIndex}-${stampFeedback.cardId}`}
                  className="verdict-ring"
                  aria-hidden="true"
                  style={{
                    border: `2px solid ${
                      stampFeedback.verdict === 'accept' ? '#34D399' : '#B85252'
                    }`,
                    boxShadow:
                      stampFeedback.verdict === 'accept'
                        ? '0 0 22px rgba(52, 211, 153, 0.72)'
                        : '0 0 14px rgba(184, 82, 82, 0.4)',
                  }}
                />
                <div
                  className="stamp-badge"
                  style={{
                    filter: 'url(#ink-stamp-displacement)',
                  }}
                >
                  <span
                    style={{
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: `2.5px solid ${
                        stampFeedback.verdict === 'accept'
                          ? '#34D399'
                          : '#B85252'
                      }`,
                      background:
                        stampFeedback.verdict === 'accept'
                          ? 'rgba(7, 20, 18, 0.94)'
                          : 'rgba(26, 12, 18, 0.94)',
                      color:
                        stampFeedback.verdict === 'accept'
                          ? '#34D399'
                          : '#E58A8A',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      boxShadow:
                        stampFeedback.verdict === 'accept'
                          ? '0 0 18px rgba(52, 211, 153, 0.5)'
                          : '0 4px 12px rgba(0, 0, 0, 0.6)',
                    }}
                  >
                    {stampFeedback.verdict === 'accept' ? (
                      <>
                        <CheckGlyph size={14} color="#34D399" />
                        {t('test.accepted')}
                      </>
                    ) : (
                      <>
                        <CrossGlyph size={14} color="#E58A8A" />
                        {t('test.rejected')}
                      </>
                    )}
                  </span>
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            style={{
              width: '106px',
              height: '132px',
              borderRadius: '14px',
              border: '1.5px dashed rgba(233, 206, 143, 0.34)',
              background: 'rgba(7, 11, 22, 0.58)',
              boxShadow: 'var(--shadow-recess)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '10px',
              textAlign: 'center',
              color: 'var(--muted)',
              fontSize: '0.75rem',
              lineHeight: 1.35,
            }}
          >
            {t('test.selectHint')}
          </div>
        )}
      </div>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <TokenRow spent={spent} verdicts={verdicts} />
        <span
          className="mono-label"
          style={{
            color: activeCardId !== null ? 'var(--lamp-200)' : 'var(--paper-200)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '170px',
          }}
        >
          {activeCardId !== null ? cardName(activeCardId) : 'Chamber ready'}
        </span>
      </div>
    </section>
  );
};
