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
            onClick={onInspectCard ? () => onInspectCard(exp.cardId) : undefined}
          />
        ))}
      </div>

      <button
        type="button"
        className="brass-btn ghost sm"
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
