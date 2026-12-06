import { Component, Suspense, lazy, useCallback, useState } from 'react';
import type { CardId } from '../../shared';
import type { BeaconPoint } from '../../shared/api';
import {
  LatticeMini2D,
  type LatticeNodeState,
} from '../components/LatticeMini2D';
import type { AxisSnap } from './CameraRig';
import { LatticeTable } from './a11y/LatticeTable';
import { isWebGLAvailable } from './guard';

const LazyLatticeCanvas = lazy(() => import('./LatticeCanvas'));

class ChunkErrorBoundary extends Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onError: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  override componentDidCatch(): void {
    this.props.onError();
  }

  override render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export const LatticeView = ({
  mode,
  states,
  revealed,
  reducedMotion,
  heatCounts,
  firstCounterCounts,
  beacons,
  comparePathIds,
  onSelectNode,
  height = '290px',
}: {
  mode: 'reveal' | 'atlas';
  states: ReadonlyMap<CardId, LatticeNodeState>;
  revealed: boolean;
  reducedMotion: boolean;
  heatCounts?: readonly number[] | undefined;
  firstCounterCounts?: readonly number[] | undefined;
  beacons?: readonly BeaconPoint[] | undefined;
  comparePathIds?: readonly CardId[] | undefined;
  onSelectNode?: ((cardId: CardId) => void) | undefined;
  height?: string;
}) => {
  const [fallbackMode, setFallbackMode] = useState<boolean>(
    () => reducedMotion || !isWebGLAvailable()
  );
  const [activeAxis, setActiveAxis] = useState<AxisSnap>('threeQuarter');
  const [snapRequest, setSnapRequest] = useState<{
    axis: AxisSnap;
    seq: number;
  } | null>(null);

  const handleFallback = useCallback(() => {
    setFallbackMode(true);
  }, []);

  const triggerSnap = (axis: AxisSnap) => {
    setActiveAxis(axis);
    setSnapRequest((prev) => ({ axis, seq: (prev?.seq ?? 0) + 1 }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <LatticeTable states={states} revealed={revealed} />

      {fallbackMode ? (
        <LatticeMini2D
          states={states}
          heatmapCounts={heatCounts}
          firstCounterCounts={firstCounterCounts}
          onSelectNode={onSelectNode}
        />
      ) : (
        <>
          <div style={{ height, width: '100%' }}>
            <ChunkErrorBoundary onError={handleFallback}>
              <Suspense
                fallback={
                  <LatticeMini2D
                    states={states}
                    heatmapCounts={heatCounts}
                    firstCounterCounts={firstCounterCounts}
                    onSelectNode={onSelectNode}
                  />
                }
              >
                <LazyLatticeCanvas
                  mode={mode}
                  states={states}
                  heatCounts={heatCounts}
                  firstCounterCounts={firstCounterCounts}
                  beacons={beacons}
                  comparePathIds={comparePathIds}
                  snapRequest={snapRequest}
                  onSelectNode={onSelectNode}
                  onFallback={handleFallback}
                />
              </Suspense>
            </ChunkErrorBoundary>
          </div>

          <div
            className="segmented"
            role="group"
            aria-label="Lattice camera axis views"
          >
            {(
              [
                { axis: 'shape', label: 'Shape' },
                { axis: 'colour', label: 'Colour' },
                { axis: 'qty', label: 'Quantity' },
                { axis: 'threeQuarter', label: '3D' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.axis}
                type="button"
                className={activeAxis === btn.axis ? 'active' : undefined}
                onClick={() => triggerSnap(btn.axis)}
              >
                {btn.label}
              </button>
            ))}
          </div>
          <div
            className="mono-label"
            style={{
              textAlign: 'center',
              fontSize: '0.625rem',
              color: 'var(--muted)',
            }}
          >
            Drag to orbit · Scroll or pinch to zoom · Tap any node
          </div>
        </>
      )}
    </div>
  );
};
