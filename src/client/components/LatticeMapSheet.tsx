import { useState } from 'react';
import { cardName, type CardId } from '../../shared';
import { LatticeView } from '../lattice3d/LatticeView';
import { isWebGLAvailable } from '../lattice3d/guard';
import { LatticeMini2D, type LatticeNodeState } from './LatticeMini2D';
import { Sheet } from './Sheet';

export const LatticeMapSheet = ({
  open,
  onClose,
  states,
  reducedMotion,
}: {
  open: boolean;
  onClose: () => void;
  states: ReadonlyMap<CardId, LatticeNodeState>;
  reducedMotion: boolean;
}) => {
  const can3D = !reducedMotion && isWebGLAvailable();
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(() =>
    can3D ? '3d' : '2d'
  );
  const [selectedId, setSelectedId] = useState<CardId | null>(null);

  const selectedState = selectedId !== null ? states.get(selectedId) : null;

  return (
    <Sheet open={open} title="Observed Lattice" onClose={onClose}>
      <div className="segmented" role="tablist" aria-label="Lattice view mode">
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === '2d'}
          className={viewMode === '2d' ? 'active' : undefined}
          onClick={() => setViewMode('2d')}
        >
          2D Matrix
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === '3d'}
          className={viewMode === '3d' ? 'active' : undefined}
          onClick={() => setViewMode('3d')}
          disabled={!can3D}
        >
          3D Cube
        </button>
      </div>

      {viewMode === '3d' && can3D ? (
        <LatticeView
          mode="reveal"
          states={states}
          revealed={false}
          reducedMotion={reducedMotion}
          onSelectNode={setSelectedId}
          height="260px"
        />
      ) : (
        <LatticeMini2D states={states} onSelectNode={setSelectedId} />
      )}

      <div
        className="mono-label"
        style={{
          color: selectedId !== null ? 'var(--lamp-200)' : 'var(--muted)',
          textAlign: 'center',
        }}
      >
        {selectedId !== null
          ? `${cardName(selectedId)} · ${
              selectedState === 'accepted'
                ? 'ACCEPTED'
                : selectedState === 'rejected'
                  ? 'REJECTED'
                  : 'UNTESTED'
            }`
          : 'Tap any node to inspect · Drag to orbit 3D cube'}
      </div>
      <div
        aria-hidden="true"
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          fontSize: '0.6875rem',
          fontFamily: 'var(--font-mono)',
          color: 'var(--muted)',
        }}
      >
        <span>● Emerald: Accepted</span>
        <span>● Crimson: Rejected</span>
        <span>○ Dark: Untested</span>
      </div>
    </Sheet>
  );
};
