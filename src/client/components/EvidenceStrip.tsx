import type { CardId, ExperimentRecord } from '../../shared';
import { CardTile } from './CardTile';
import { MapIcon } from './Icons';
import { t } from '../i18n/en';

export type EvidenceStripProps = {
  starterIds: readonly [CardId, CardId, CardId];
  experiments: readonly ExperimentRecord[];
  onInspectCard?: (cardId: CardId) => void;
  onOpenMap: () => void;
};

export const EvidenceStrip = ({
  starterIds,
  experiments,
  onInspectCard,
  onOpenMap,
}: EvidenceStripProps) => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        height: '62px',
        flexShrink: 0,
      }}
    >
      <div
        className="evidence-strip"
        style={{ flex: 1 }}
        aria-label="Evidence log"
      >
        <span
          className="mono-label"
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            fontSize: '0.5625rem',
            letterSpacing: '0.1em',
            color: 'var(--brass-400)',
            padding: '2px',
            flexShrink: 0,
          }}
          aria-hidden="true"
        >
          LOG
        </span>
        {starterIds.map((id) => (
          <CardTile
            key={`s-${id}`}
            id={id}
            size="mini"
            state="accepted"
            starterDot
            onClick={onInspectCard ? () => onInspectCard(id) : undefined}
          />
        ))}
        {experiments.map((exp) => (
          <CardTile
            key={`e-${exp.index}`}
            id={exp.cardId}
            size="mini"
            state={exp.verdict === 'accept' ? 'accepted' : 'rejected'}
            counterexampleDot={exp.counterexample}
            onClick={onInspectCard ? () => onInspectCard(exp.cardId) : undefined}
          />
        ))}
      </div>

      <button
        type="button"
        className="brass-btn secondary sm"
        onClick={onOpenMap}
        style={{ flexShrink: 0, gap: '6px' }}
        aria-label="Open 2D coverage map"
      >
        <MapIcon size={15} />
        <span>{t('test.map')}</span>
      </button>
    </div>
  );
};
