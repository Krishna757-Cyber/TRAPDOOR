import {
  COLOURS,
  QTYS,
  SHAPES,
  cardName,
  idOf,
  type CardId,
  type Colour,
  type Shape,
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

const SHAPE_MARK: Record<Shape, string> = {
  circle: '○',
  triangle: '△',
  square: '□',
  star: '★',
};

const COLOUR_DOT: Record<Colour, string> = {
  red: '#E0533F',
  blue: '#3F7FE6',
  yellow: '#F2C14E',
  green: '#43A878',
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
        gap: '8px',
      }}
    >
      {QTYS.map((qty) => (
        <div
          key={qty}
          className="panel"
          style={{
            padding: '8px 6px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            alignItems: 'center',
            background: 'linear-gradient(180deg, var(--ink-800), var(--graphite-900))',
          }}
        >
          <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
            Qty {qty}
          </span>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '12px repeat(4, 1fr)',
              gap: '4px',
              alignItems: 'center',
              justifyItems: 'center',
            }}
          >
            <span aria-hidden="true" />
            {COLOURS.map((colour) => (
              <span
                key={colour}
                aria-hidden="true"
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: COLOUR_DOT[colour],
                }}
              />
            ))}

            {SHAPES.map((shape) => (
              <div
                key={shape}
                style={{ display: 'contents' }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    fontSize: '0.6875rem',
                    lineHeight: 1,
                    color: 'var(--muted)',
                  }}
                >
                  {SHAPE_MARK[shape]}
                </span>
                {COLOURS.map((colour) => {
                  const id = idOf(shape, colour, qty);
                  const state = states.get(id) ?? 'unknown';
                  const heat = heatmapCounts?.[id] ?? 0;
                  const fc = firstCounterCounts?.[id] ?? 0;

                  const isTestedAccept = state === 'accepted';
                  const isRevealedAccept = state === 'revealed-accepted';
                  const isLit = isTestedAccept || isRevealedAccept;
                  const isRejected =
                    state === 'rejected' || state === 'revealed-rejected';

                  const scale = heatmapCounts
                    ? 0.72 + 0.34 * (heat / maxHeat)
                    : 1;

                  return (
                    <button
                      key={id}
                      type="button"
                      aria-label={cardName(id)}
                      onClick={onSelectNode ? () => onSelectNode(id) : undefined}
                      style={{
                        width: '19px',
                        height: '19px',
                        borderRadius: '50%',
                        padding: 0,
                        cursor: onSelectNode ? 'pointer' : 'default',
                        border:
                          fc > 0
                            ? '2px solid var(--brass-300)'
                            : isTestedAccept
                              ? '1.5px solid #34D399'
                              : isRevealedAccept
                                ? '1px solid var(--lamp-200)'
                                : isRejected
                                  ? '1px solid rgba(184, 82, 82, 0.5)'
                                  : '1px solid rgba(169, 177, 198, 0.24)',
                        background: isTestedAccept
                          ? 'radial-gradient(circle, #34D399, #22B07D)'
                          : isRevealedAccept
                            ? 'var(--lamp-400)'
                            : isRejected
                              ? 'rgba(110, 38, 42, 0.55)'
                              : 'var(--ink-950)',
                        boxShadow: isTestedAccept
                          ? '0 0 8px rgba(52, 211, 153, 0.65)'
                          : isLit
                            ? '0 0 9px rgba(255, 200, 87, 0.65)'
                            : fc > 0
                              ? '0 0 8px rgba(233, 206, 143, 0.55)'
                              : 'none',
                        transform: `scale(${scale.toFixed(2)})`,
                        transition: 'all 220ms var(--ease)',
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
