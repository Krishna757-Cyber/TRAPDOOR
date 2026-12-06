import { useEffect, useMemo, useRef, useState } from 'react';
import {
  cardName,
  type CardId,
  type ExperimentRecord,
  type Shape,
} from '../../shared';
import { CardGrid } from '../components/CardGrid';
import { EvidenceStrip } from '../components/EvidenceStrip';
import { CheckGlyph, CrossGlyph } from '../components/Icons';
import { LatticeMapSheet } from '../components/LatticeMapSheet';
import type { LatticeNodeState } from '../components/LatticeMini2D';
import { MachineWindow, type StampFeedback } from '../components/MachineWindow';
import { t } from '../i18n/en';
import { soundEngine } from '../audio/sound';

export const InvestigateScreen = ({
  starterIds,
  experiments,
  tokensLeft,
  reducedMotion = false,
  onRunExperiment,
  onProceedToTheory,
  onAnnounce,
}: {
  starterIds: readonly [CardId, CardId, CardId];
  experiments: readonly ExperimentRecord[];
  tokensLeft: number;
  reducedMotion?: boolean | undefined;
  onRunExperiment: (
    cardId: CardId,
    prediction: 'accept' | 'reject'
  ) => Promise<{
    verdict: 'accept' | 'reject';
    surprise: boolean;
    counterexample: boolean;
  }>;
  onProceedToTheory: () => void;
  onAnnounce: (msg: string) => void;
}) => {
  const [activeShape, setActiveShape] = useState<Shape>('circle');
  const [selectedId, setSelectedId] = useState<CardId | null>(null);
  const [thinking, setThinking] = useState(false);
  const [stamp, setStamp] = useState<StampFeedback | null>(null);
  const [plaque, setPlaque] = useState<{
    tone: 'warm' | 'default';
    text: string;
  } | null>(null);
  const [shownBroke, setShownBroke] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const plaqueTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (plaqueTimerRef.current !== null) {
        window.clearTimeout(plaqueTimerRef.current);
      }
    };
  }, []);

  const showTempPlaque = (tone: 'warm' | 'default', text: string, ms: number) => {
    if (plaqueTimerRef.current !== null) {
      window.clearTimeout(plaqueTimerRef.current);
    }
    setPlaque({ tone, text });
    plaqueTimerRef.current = window.setTimeout(() => {
      plaqueTimerRef.current = null;
      setPlaque(null);
    }, ms);
  };

  const testedMap = useMemo(() => {
    const map = new Map<CardId, 'accept' | 'reject'>();
    for (const e of experiments) {
      map.set(e.cardId, e.verdict);
    }
    return map;
  }, [experiments]);

  const latticeStates = useMemo(() => {
    const map = new Map<CardId, LatticeNodeState>();
    for (const id of starterIds) map.set(id, 'accepted');
    for (const e of experiments) {
      map.set(e.cardId, e.verdict === 'accept' ? 'accepted' : 'rejected');
    }
    return map;
  }, [starterIds, experiments]);

  const hasCounterexample = experiments.some((e) => e.counterexample);
  const showNudge =
    experiments.length >= 4 && !hasCounterexample && plaque === null;

  const handlePredict = async (prediction: 'accept' | 'reject') => {
    if (selectedId === null || thinking || tokensLeft <= 0) return;
    const targetCard = selectedId;
    soundEngine.unlock();
    soundEngine.playClick();
    setThinking(true);
    setStamp(null);

    try {
      const res = await onRunExperiment(targetCard, prediction);
      setThinking(false);
      setStamp({ cardId: targetCard, verdict: res.verdict });
      setSelectedId(null);

      soundEngine.playStamp();
      soundEngine.playTokenClink();
      if (res.verdict === 'accept') {
        soundEngine.playAccept();
      } else {
        soundEngine.playReject();
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(12);
        } catch {
          // Ignore unsupported haptics
        }
      }

      onAnnounce(
        `Card: ${cardName(targetCard)}. Machine says: ${
          res.verdict === 'accept' ? 'accepted' : 'rejected'
        }.`
      );

      if (res.counterexample && !shownBroke) {
        setShownBroke(true);
        showTempPlaque('warm', t('test.broke'), 2200);
      } else if (res.surprise) {
        showTempPlaque('default', t('test.surprise'), 1600);
      }
    } catch (err) {
      setThinking(false);
      setPlaque({
        tone: 'default',
        text: err instanceof Error ? err.message : t('error.retry'),
      });
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        flex: 1,
        minHeight: 0,
      }}
    >
      <MachineWindow
        experimentIndex={experiments.length}
        tokensLeft={tokensLeft}
        selectedId={selectedId}
        thinking={thinking}
        stampFeedback={stamp}
      />

      <EvidenceStrip
        starterIds={starterIds}
        experiments={experiments}
        onInspectCard={(id) => {
          setStamp({
            cardId: id,
            verdict: testedMap.get(id) ?? 'accept',
          });
        }}
        onOpenMap={() => setMapOpen(true)}
      />

      {plaque && (
        <div
          className={`plaque${plaque.tone === 'warm' ? ' warm' : ''}`}
          role="status"
        >
          {plaque.text}
        </div>
      )}

      {!plaque && showNudge && (
        <div className="plaque" role="status">
          {t('test.nudge')}
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <CardGrid
          activeShape={activeShape}
          onChangeShape={(s) => {
            soundEngine.unlock();
            soundEngine.playClick();
            setActiveShape(s);
          }}
          starterIds={starterIds}
          testedVerdicts={testedMap}
          selectedId={selectedId}
          disabled={thinking || tokensLeft <= 0}
          onSelect={(id) => {
            setStamp(null);
            setSelectedId(id);
          }}
        />
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        {(experiments.length >= 2 || tokensLeft === 0) && (
          <button
            type="button"
            className={`brass-btn ${tokensLeft === 0 ? 'brass' : 'ghost sm'}`}
            onClick={onProceedToTheory}
          >
            {t('test.build')}
          </button>
        )}

        {tokensLeft > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
            }}
          >
            <button
              type="button"
              className="brass-btn secondary"
              style={{ minHeight: '52px' }}
              disabled={selectedId === null || thinking}
              onClick={() => {
                void handlePredict('accept');
              }}
            >
              <CheckGlyph size={16} color="#FFC857" />
              <span>{t('test.pass')}</span>
            </button>
            <button
              type="button"
              className="brass-btn secondary"
              style={{ minHeight: '52px' }}
              disabled={selectedId === null || thinking}
              onClick={() => {
                void handlePredict('reject');
              }}
            >
              <CrossGlyph size={16} color="#A9B1C6" />
              <span>{t('test.fail')}</span>
            </button>
          </div>
        )}
      </div>

      <LatticeMapSheet
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        states={latticeStates}
        reducedMotion={reducedMotion}
      />
    </div>
  );
};
