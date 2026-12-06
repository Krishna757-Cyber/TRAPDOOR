import { useCallback, useRef } from 'react';
import {
  COLOURS,
  QTYS,
  SHAPES,
  idOf,
  type CardId,
  type Shape,
} from '../../shared';
import { CardTile, type CardTileState } from './CardTile';
import { ShapeGlyph } from './Icons';

export type TestedVerdictMap = ReadonlyMap<CardId, 'accept' | 'reject'>;

export type CardGridProps = {
  activeShape: Shape;
  onChangeShape: (shape: Shape) => void;
  starterIds: readonly CardId[];
  testedVerdicts: TestedVerdictMap;
  selectedId: CardId | null;
  onSelect: (id: CardId | null) => void;
  disabled?: boolean;
};

const SHAPE_LABELS: Record<Shape, string> = {
  circle: 'Circle',
  triangle: 'Triangle',
  square: 'Square',
  star: 'Star',
};

const COLOUR_SWATCH: Record<(typeof COLOURS)[number], { hex: string; label: string }> = {
  red: { hex: '#E0533F', label: 'Red' },
  blue: { hex: '#3F7FE6', label: 'Blue' },
  yellow: { hex: '#F2C14E', label: 'Yellow' },
  green: { hex: '#43A878', label: 'Green' },
};

export const CardGrid = ({
  activeShape,
  onChangeShape,
  starterIds,
  testedVerdicts,
  selectedId,
  onSelect,
  disabled = false,
}: CardGridProps) => {
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleShapeTabKeyDown = useCallback(
    (idx: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
      let nextIdx: number | null = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % SHAPES.length;
      else if (e.key === 'ArrowLeft')
        nextIdx = (idx - 1 + SHAPES.length) % SHAPES.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = SHAPES.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      const nextShape = SHAPES[nextIdx]!;
      onChangeShape(nextShape);
      tabRefs.current[nextIdx]?.focus();
    },
    [onChangeShape]
  );

  const focusCell = useCallback((row: number, col: number) => {
    const idx = row * 4 + col;
    cellRefs.current[idx]?.focus();
  }, []);

  const handleCellKeyDown = useCallback(
    (row: number, col: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        focusCell(row, (col + 1) % 4);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        focusCell(row, (col + 3) % 4);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusCell((row + 1) % 3, col);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusCell((row + 2) % 3, col);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onSelect(null);
      }
    },
    [focusCell, onSelect]
  );

  const firstSelectable = idOf(activeShape, COLOURS[0], QTYS[0]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="segmented" role="tablist" aria-label="Card shape filter">
        {SHAPES.map((shape, idx) => {
          const active = shape === activeShape;
          return (
            <button
              key={shape}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              aria-label={SHAPE_LABELS[shape]}
              className={active ? 'active' : undefined}
              onKeyDown={(e) => handleShapeTabKeyDown(idx, e)}
              onClick={() => onChangeShape(shape)}
              style={{
                minHeight: '44px',
                padding: '0 4px',
                fontSize: '0.75rem',
                gap: '4px',
              }}
            >
              <ShapeGlyph shape={shape} size={15} />
              <span>{SHAPE_LABELS[shape]}</span>
            </button>
          );
        })}
      </div>

      <div className="specimen-tray">
        <div
          aria-hidden="true"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '6px',
            marginBottom: '6px',
          }}
        >
          {COLOURS.map((colour) => (
            <div
              key={colour}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.625rem',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--muted)',
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: COLOUR_SWATCH[colour].hex,
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                }}
              />
              <span>{COLOUR_SWATCH[colour].label}</span>
            </div>
          ))}
        </div>

        <div
          role="grid"
          aria-label={`${SHAPE_LABELS[activeShape]} cards`}
          className="card-grid"
        >
          {QTYS.map((qty, rowIdx) =>
            COLOURS.map((colour, colIdx) => {
              const id = idOf(activeShape, colour, qty);
              const isStarter = starterIds.includes(id);
              const tested = testedVerdicts.get(id);
              const isSelected = selectedId === id;

              let tileState: CardTileState = 'default';
              if (isStarter || tested === 'accept') {
                tileState = 'accepted';
              } else if (tested === 'reject') {
                tileState = 'rejected';
              } else if (isSelected) {
                tileState = 'selected';
              } else if (disabled) {
                tileState = 'disabled';
              }

              const locked = isStarter || tested !== undefined || disabled;
              const isTabTarget =
                selectedId === id ||
                (selectedId === null && id === firstSelectable);

              return (
                <CardTile
                  key={id}
                  id={id}
                  size="grid"
                  state={tileState}
                  starterDot={isStarter}
                  role="gridcell"
                  ariaSelected={isSelected}
                  tabIndex={isTabTarget ? 0 : -1}
                  buttonRef={(el) => {
                    cellRefs.current[rowIdx * 4 + colIdx] = el;
                  }}
                  onKeyDown={(e) => handleCellKeyDown(rowIdx, colIdx, e)}
                  onClick={() => {
                    if (locked) return;
                    onSelect(isSelected ? null : id);
                  }}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
