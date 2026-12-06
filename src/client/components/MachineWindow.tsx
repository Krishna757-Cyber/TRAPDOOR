import { cardName, type CardId } from '../../shared';
import { t } from '../i18n/en';
import { CardTile } from './CardTile';
import { CheckGlyph, CrossGlyph, GearIcon } from './Icons';

export type StampFeedback = {
  readonly cardId: CardId;
  readonly verdict: 'accept' | 'reject';
};

export type MachineWindowProps = {
  experimentIndex: number;
  tokensLeft: number;
  selectedId: CardId | null;
  thinking: boolean;
  stampFeedback: StampFeedback | null;
  compactable?: boolean;
};

export const TokenRow = ({
  total = 8,
  spent,
}: {
  total?: number;
  spent: number;
}) => (
  <div
    className="token-row"
    role="img"
    aria-label={`${total - spent} of ${total} experiment tokens remaining`}
  >
    {Array.from({ length: total }, (_, idx) => (
      <span
        key={idx}
        className={`token-dot${idx < spent ? ' spent' : ''}`}
      />
    ))}
  </div>
);

export const MachineWindow = ({
  experimentIndex,
  tokensLeft,
  selectedId,
  thinking,
  stampFeedback,
  compactable = true,
}: MachineWindowProps) => {
  const spent = 8 - tokensLeft;
  const activeCardId = stampFeedback?.cardId ?? selectedId;

  return (
    <section
      className={`machine-window${compactable ? ' compactable' : ''}`}
      style={{ minHeight: '220px', flex: '0 0 auto' }}
      aria-label="Verdict Machine"
    >
      <span className="rivet" style={{ top: '8px', left: '8px' }} aria-hidden="true" />
      <span className="rivet" style={{ top: '8px', right: '8px' }} aria-hidden="true" />
      <span className="rivet" style={{ bottom: '8px', left: '8px' }} aria-hidden="true" />
      <span className="rivet" style={{ bottom: '8px', right: '8px' }} aria-hidden="true" />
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
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
          {t('test.counter', { i: Math.min(8, experimentIndex + 1) })}
        </span>
        <span
          className="mono-label"
          style={{
            color: thinking ? 'var(--lamp-400)' : 'var(--muted)',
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
          ) : (
            `${tokensLeft} left`
          )}
        </span>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          padding: '8px 0',
        }}
      >
        {activeCardId !== null ? (
          <div
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CardTile
              id={activeCardId}
              size="slot"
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
                      stampFeedback.verdict === 'accept' ? '#FFC857' : '#6E7CA3'
                    }`,
                    boxShadow:
                      stampFeedback.verdict === 'accept'
                        ? '0 0 22px rgba(255, 200, 87, 0.75)'
                        : 'none',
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
                        ? '#FFC857'
                        : '#6E7CA3'
                    }`,
                    background:
                      stampFeedback.verdict === 'accept'
                        ? 'rgba(7, 11, 22, 0.88)'
                        : 'rgba(12, 19, 36, 0.92)',
                    color:
                      stampFeedback.verdict === 'accept'
                        ? '#FFE9B0'
                        : '#E7DCC2',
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
                        ? 'var(--glow-lamp)'
                        : 'none',
                  }}
                >
                  {stampFeedback.verdict === 'accept' ? (
                    <>
                      <CheckGlyph size={14} color="#FFC857" />
                      {t('test.accepted')}
                    </>
                  ) : (
                    <>
                      <CrossGlyph size={14} color="#A9B1C6" />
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
              width: '94px',
              height: '129px',
              borderRadius: '10px',
              border: '1.5px dashed rgba(233, 206, 143, 0.3)',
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
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <TokenRow spent={spent} />
        <span
          className="mono-label"
          style={{
            color: 'var(--paper-200)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '170px',
          }}
        >
          {activeCardId !== null ? cardName(activeCardId) : 'Slot ready'}
        </span>
      </div>
    </section>
  );
};
