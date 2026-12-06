import {
  COLOURS,
  QTYS,
  SHAPES,
  cardName,
  idOf,
  type CardId,
} from '../../shared';

export type LatticeNodeState =
  | 'unknown'
  | 'accepted'
  | 'rejected'
  | 'revealed-accepted'
  | 'revealed-rejected';

export type LatticeMini2DProps = {
  states: ReadonlyMap<CardId, LatticeNodeState>;
  heatmapCounts?: readonly number[] | undefined;
  firstCounterCounts?: readonly number[] | undefined;
  onSelectNode?: ((cardId: CardId) => void) | undefined;
};

export const LatticeMini2D = ({
  states,
  heatmapCounts,
  firstCounterCounts,
  onSelectNode,
}: LatticeMini2DProps) => {
  const maxHeat = heatmapCounts ? Math.max(1, ...heatmapCounts) : 1;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gap: '10px',
      }}
    >
      {QTYS.map((qty) => (
        <div
          key={qty}
          className="panel"
          style={{
            padding: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            alignItems: 'center',
          }}
        >
          <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
            Qty {qty}
          </span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '5px',
            }}
          >
            {SHAPES.map((shape) =>
              COLOURS.map((colour) => {
                const id = idOf(shape, colour, qty);
                const state = states.get(id) ?? 'unknown';
                const heat = heatmapCounts?.[id] ?? 0;
                const fc = firstCounterCounts?.[id] ?? 0;

                const isLit =
                  state === 'accepted' || state === 'revealed-accepted';
                const isRejected =
                  state === 'rejected' || state === 'revealed-rejected';

                const scale = heatmapCounts
                  ? 0.72 + 0.35 * (heat / maxHeat)
                  : 1;

                return (
                  <button
                    key={id}
                    type="button"
                    aria-label={cardName(id)}
                    onClick={onSelectNode ? () => onSelectNode(id) : undefined}
                    style={{
                      width: '22px',
                      height: '22px',
                      borderRadius: '50%',
                      padding: 0,
                      cursor: onSelectNode ? 'pointer' : 'default',
                      border:
                        fc > 0
                          ? '2px solid var(--brass-300)'
                          : isLit
                            ? '1px solid var(--lamp-200)'
                            : '1px solid rgba(169, 177, 198, 0.22)',
                      background: isLit
                        ? 'var(--lamp-400)'
                        : isRejected
                          ? 'var(--iron-700)'
                          : 'var(--ink-900)',
                      boxShadow: isLit ? '0 0 10px rgba(255, 200, 87, 0.65)' : 'none',
                      transform: `scale(${scale.toFixed(2)})`,
                      transition: 'all 220ms var(--ease)',
                    }}
                  />
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
