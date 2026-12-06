import { useEffect, useMemo, useRef, useState } from 'react';
import {
  atomFromId,
  atomToHypothesisLabel,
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
  lockedGuess,
  experiments,
  tokensLeft,
  reducedMotion = false,
  onRunExperiment,
  onProceedToTheory,
  onAnnounce,
}: {
  starterIds: readonly [CardId, CardId, CardId];
  lockedGuess?: string | null | undefined;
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
  const guessText = (() => {
    if (!lockedGuess || lockedGuess === 'none') return t('guess.none');
    if (lockedGuess === 'else') return t('guess.else');
    const atom = atomFromId(lockedGuess);
    return atom ? atomToHypothesisLabel(atom) : lockedGuess;
  })();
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
      setStamp({
        cardId: targetCard,
        verdict: res.verdict,
        counterexample: res.counterexample,
      });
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
        showTempPlaque('warm', `${t('test.broke')} (+15 breakthrough bonus earned)`, 3200);
      } else if (res.surprise) {
        showTempPlaque('default', t('test.surprise'), 1800);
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
        verdicts={experiments.map((e) => e.verdict)}
      />

      <EvidenceStrip
        starterIds={starterIds}
        experiments={experiments}
        onInspectCard={(id) => {
          const found = experiments.find((e) => e.cardId === id);
          setStamp({
            cardId: id,
            verdict: found?.verdict ?? testedMap.get(id) ?? 'accept',
            counterexample: found?.counterexample,
          });
        }}
        onOpenMap={() => setMapOpen(true)}
      />

      {lockedGuess && (
        <div
          className="mono-label"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '4px 10px',
            borderRadius: '999px',
            background: hasCounterexample
              ? 'rgba(52, 211, 153, 0.12)'
              : 'rgba(12, 19, 36, 0.85)',
            border: `1px solid ${
              hasCounterexample
                ? 'rgba(52, 211, 153, 0.4)'
                : 'rgba(233, 206, 143, 0.18)'
            }`,
            color: hasCounterexample ? 'var(--accept-fg)' : 'var(--paper-200)',
            fontSize: '0.6875rem',
            flexShrink: 0,
          }}
        >
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            Instinct:{' '}
            <span
              style={{
                textDecoration: hasCounterexample ? 'line-through' : 'none',
                color: hasCounterexample ? 'var(--muted)' : 'var(--brass-300)',
              }}
            >
              {guessText}
            </span>
          </span>
          <span style={{ flexShrink: 0 }}>
            {hasCounterexample ? 'BROKEN (+15)' : 'TEST TO BREAK IT'}
          </span>
        </div>
      )}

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

      {!plaque && !showNudge && hasCounterexample && (
        <div
          className="mono-label"
          style={{
            color: 'var(--lamp-200)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '0.6875rem',
          }}
        >
          <span>First hypothesis disproved · +15 breakthrough unlocked</span>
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
              className="brass-btn secondary predict-accept"
              style={{ minHeight: '50px' }}
              disabled={selectedId === null || thinking}
              onClick={() => {
                void handlePredict('accept');
              }}
            >
              <CheckGlyph size={16} color="#34D399" />
              <span>{t('test.pass')}</span>
            </button>
            <button
              type="button"
              className="brass-btn secondary predict-reject"
              style={{ minHeight: '50px' }}
              disabled={selectedId === null || thinking}
              onClick={() => {
                void handlePredict('reject');
              }}
            >
              <CrossGlyph size={16} color="#E58A8A" />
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
