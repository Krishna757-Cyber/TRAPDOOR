import { useMemo, useState } from 'react';
import {
  ALL_CARDS,
  cardName,
  type CardId,
  type ExperimentRecord,
} from '../../shared';
import type { AtlasData, Reveal } from '../../shared/api';
import { CardTile } from '../components/CardTile';
import type { LatticeNodeState } from '../components/LatticeMini2D';
import { LatticeView } from '../lattice3d/LatticeView';
import { Sheet } from '../components/Sheet';
import { t } from '../i18n/en';

export const AtlasScreen = ({
  atlas,
  loading,
  error,
  reveal,
  experiments,
  reducedMotion,
  onRetry,
  onClose,
}: {
  atlas: AtlasData | null;
  loading: boolean;
  error: string | null;
  reveal: Reveal;
  experiments: readonly ExperimentRecord[];
  reducedMotion: boolean;
  onRetry: () => void;
  onClose: () => void;
}) => {
  const [compareCrowd, setCompareCrowd] = useState(true);
  const [selectedNode, setSelectedNode] = useState<CardId | null>(null);

  const acceptedSet = useMemo(
    () => new Set<CardId>(reveal.acceptedIds),
    [reveal.acceptedIds]
  );

  const testedByMe = useMemo(() => {
    const map = new Map<CardId, 'accept' | 'reject'>();
    for (const e of experiments) {
      map.set(e.cardId, e.verdict);
    }
    return map;
  }, [experiments]);

  const states = useMemo(() => {
    const map = new Map<CardId, LatticeNodeState>();
    for (const card of ALL_CARDS) {
      const my = testedByMe.get(card.id);
      if (compareCrowd && my) {
        map.set(card.id, my === 'accept' ? 'accepted' : 'rejected');
      } else if (acceptedSet.has(card.id)) {
        map.set(card.id, 'revealed-accepted');
      } else {
        map.set(card.id, 'revealed-rejected');
      }
    }
    return map;
  }, [acceptedSet, compareCrowd, testedByMe]);

  const beaconsForSelected = useMemo(() => {
    if (!atlas || selectedNode === null) return [];
    return atlas.beacons.filter((b) => b.cardId === selectedNode);
  }, [atlas, selectedNode]);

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
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
          {t('atlas.title')}
        </span>
        <button
          type="button"
          className="brass-btn ghost sm"
          onClick={onClose}
        >
          {t('atlas.close')}
        </button>
      </div>

      {loading && <div className="skeleton-pulse" style={{ height: '240px' }} />}
      {error && (
        <div className="plaque">
          {error}{' '}
          <button
            type="button"
            className="brass-btn ghost sm"
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      )}

      {atlas && (
        <>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <span className="mono-label chip-pill" style={{ padding: '4px 8px' }}>
                Size: Tested count
              </span>
              <span
                className="mono-label chip-pill lit"
                style={{ padding: '4px 8px' }}
              >
                Ring: Counterexample
              </span>
              {compareCrowd && experiments.length > 1 && (
                <span className="mono-label chip-pill" style={{ padding: '4px 8px' }}>
                  Line: Your trail
                </span>
              )}
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.8125rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={compareCrowd}
                onChange={(e) => setCompareCrowd(e.target.checked)}
                style={{ accentColor: '#D9B565' }}
              />
              <span>{t('atlas.compare')}</span>
            </label>
          </div>

          <LatticeView
            mode="atlas"
            states={states}
            revealed
            reducedMotion={reducedMotion}
            heatCounts={atlas.tested}
            firstCounterCounts={atlas.firstCounter}
            beacons={atlas.beacons}
            comparePathIds={
              compareCrowd ? experiments.map((e) => e.cardId) : undefined
            }
            onSelectNode={setSelectedNode}
            height="310px"
          />

          <div className="panel" style={{ padding: '12px' }}>
            <div
              className="mono-label"
              style={{ color: 'var(--brass-300)', marginBottom: '8px' }}
            >
              Beacons ({atlas.beacons.length})
            </div>
            {atlas.beacons.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted)' }}>
                No opted-in beacons yet on this puzzle.
              </p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {atlas.beacons.map((b, i) => {
                  const isActiveNode = selectedNode === b.cardId;
                  return (
                  <button
                    key={`${b.username}-${i}`}
                    type="button"
                    onClick={() => setSelectedNode(b.cardId)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px 4px 4px',
                      borderRadius: '999px',
                      border: isActiveNode
                        ? '1px solid var(--lamp-400)'
                        : '1px solid rgba(233, 206, 143, 0.3)',
                      background: isActiveNode
                        ? 'rgba(217, 181, 101, 0.18)'
                        : 'var(--ink-900)',
                      color: 'var(--paper-50)',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                    }}
                  >
                    {b.avatarUrl ? (
                      <img
                        src={b.avatarUrl}
                        alt=""
                        width={22}
                        height={22}
                        style={{ borderRadius: '50%' }}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        style={{
                          width: '22px',
                          height: '22px',
                          borderRadius: '50%',
                          background: 'var(--brass-500)',
                          color: 'var(--ink-950)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                        }}
                      >
                        {b.username[0]?.toUpperCase() ?? 'I'}
                      </span>
                    )}
                    <span>{b.username}</span>
                  </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <Sheet
        open={selectedNode !== null}
        title={selectedNode !== null ? cardName(selectedNode) : 'Node'}
        onClose={() => setSelectedNode(null)}
      >
        {selectedNode !== null && atlas && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <CardTile
              id={selectedNode}
              size="slot"
              state={acceptedSet.has(selectedNode) ? 'accepted' : 'rejected'}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '0.9375rem' }}>
                {t('atlas.nodeSummary', {
                  tested: atlas.tested[selectedNode] ?? 0,
                  pct: Math.round((atlas.acceptedShare[selectedNode] ?? 0) * 100),
                  counter: atlas.firstCounter[selectedNode] ?? 0,
                })}
              </div>
              {beaconsForSelected.length > 0 && (
                <div style={{ fontSize: '0.8125rem', color: 'var(--brass-300)' }}>
                  Beacons here:{' '}
                  {beaconsForSelected.map((b) => b.username).join(', ')}
                </div>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
};
