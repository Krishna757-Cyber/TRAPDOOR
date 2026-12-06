import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_CARDS,
  atomToHypothesisLabel,
  createEmptyBuilderState,
  doesExperimentBreakGuess,
  evalRule,
  idOf,
  maskOf,
  sameRule,
  type CardId,
  type ExperimentRecord,
  type Rule,
  type Shape,
} from '../../shared';
import { CardGrid } from '../components/CardGrid';
import { CardTile } from '../components/CardTile';
import { ChipRule } from '../components/ChipRule';
import { EvidenceStrip } from '../components/EvidenceStrip';
import { CheckGlyph, CrossGlyph } from '../components/Icons';
import { LatticeMapSheet } from '../components/LatticeMapSheet';
import type { LatticeNodeState } from '../components/LatticeMini2D';
import { MachineWindow, type StampFeedback } from '../components/MachineWindow';
import { t } from '../i18n/en';
import { soundEngine } from '../audio/sound';

const TUTORIAL_STARTERS: readonly [CardId, CardId, CardId] = [
  idOf('circle', 'red', 1),
  idOf('triangle', 'red', 2),
  idOf('square', 'red', 1),
];

const TUTORIAL_RULE: Rule = {
  op: 'atom',
  atom: { kind: 'colour', value: 'red' },
};

export const TutorialFlow = ({
  signedIn,
  onDone,
}: {
  signedIn: boolean;
  onDone: () => void;
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [activeShape, setActiveShape] = useState<Shape>('circle');
  const [selectedGuess, setSelectedGuess] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<CardId | null>(null);
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [stamp, setStamp] = useState<StampFeedback | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [builderState, setBuilderState] = useState(() =>
    createEmptyBuilderState('standard')
  );
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const testedMap = useMemo(() => {
    const m = new Map<CardId, 'accept' | 'reject'>();
    for (const e of experiments) {
      m.set(e.cardId, e.verdict);
    }
    return m;
  }, [experiments]);

  const latticeStates = useMemo(() => {
    const map = new Map<CardId, LatticeNodeState>();
    for (const id of TUTORIAL_STARTERS) map.set(id, 'accepted');
    for (const e of experiments) {
      map.set(e.cardId, e.verdict === 'accept' ? 'accepted' : 'rejected');
    }
    return map;
  }, [experiments]);

  const observations = useMemo(
    () => [
      ...TUTORIAL_STARTERS.map((cardId) => ({
        cardId,
        verdict: 'accept' as const,
      })),
      ...experiments.map((e) => ({ cardId: e.cardId, verdict: e.verdict })),
    ],
    [experiments]
  );

  const runTest = (prediction: 'accept' | 'reject') => {
    if (selectedCard === null) return;
    soundEngine.unlock();
    soundEngine.playClick();
    const card = ALL_CARDS[selectedCard]!;
    const verdict: 'accept' | 'reject' = evalRule(TUTORIAL_RULE, card)
      ? 'accept'
      : 'reject';
    const nextExp: ExperimentRecord = {
      index: experiments.length,
      cardId: selectedCard,
      prediction,
      verdict,
      surprise: prediction !== verdict,
      counterexample: doesExperimentBreakGuess(selectedGuess, selectedCard, verdict),
    };
    soundEngine.playStamp();
    if (verdict === 'accept') soundEngine.playAccept();
    else soundEngine.playReject();

    setExperiments((prev) => [...prev, nextExp]);
    setStamp({
      cardId: selectedCard,
      verdict,
      counterexample: nextExp.counterexample,
    });
    setSelectedCard(null);
    setStep(3);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        flex: 1,
        minHeight: 0,
      }}
    >
      <div
        className="plaque warm"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span>{t(`tutorial.${step}` as const)}</span>
        {signedIn && step < 5 && (
          <button
            type="button"
            className="brass-btn ghost sm"
            style={{ minHeight: '32px', padding: '0 8px', fontSize: '0.75rem', flexShrink: 0 }}
            onClick={onDone}
          >
            {t('tutorial.skip')}
          </button>
        )}
      </div>

      {step === 1 && (
        <>
          <div className="machine-window" style={{ minHeight: '190px' }}>
            <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
              WARM-UP MACHINE #000
            </span>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '10px',
                padding: '10px 0',
              }}
            >
              {TUTORIAL_STARTERS.map((id, i) => (
                <CardTile
                  key={id}
                  id={id}
                  size="grid"
                  state="accepted"
                  starterDot
                  tiltDeg={[-1.4, 0.8, -0.6][i] ?? 0}
                />
              ))}
            </div>
            <span className="mono-label" style={{ color: 'var(--muted)' }}>
              3 accepted cards
            </span>
          </div>

          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontSize: '1.25rem',
            }}
          >
            {t('brief.title')}
          </h2>
          <div className="chip-grid">
            {[
              {
                id: 'colour:red',
                label: atomToHypothesisLabel({ kind: 'colour', value: 'red' }),
              },
              {
                id: 'qty:lte2',
                label: atomToHypothesisLabel({ kind: 'qty', test: 'lte2' }),
              },
              { id: 'else', label: t('guess.else') },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`hyp-chip${selectedGuess === opt.id ? ' selected' : ''}`}
                disabled={selectedGuess !== null}
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playClick();
                  setSelectedGuess(opt.id);
                  timerRef.current = window.setTimeout(() => {
                    timerRef.current = null;
                    setStep(2);
                  }, 260);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </>
      )}

      {(step === 2 || step === 3) && (
        <>
          <MachineWindow
            experimentIndex={experiments.length}
            tokensLeft={Math.max(0, 8 - experiments.length)}
            selectedId={selectedCard}
            thinking={false}
            stampFeedback={stamp}
            verdicts={experiments.map((e) => e.verdict)}
          />
          <EvidenceStrip
            starterIds={TUTORIAL_STARTERS}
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
          {step === 3 && (
            <button
              type="button"
              className="brass-btn brass"
              onClick={() => setStep(4)}
            >
              {t('test.build')}
            </button>
          )}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            <CardGrid
              activeShape={activeShape}
              onChangeShape={(s) => {
                soundEngine.unlock();
                soundEngine.playClick();
                setActiveShape(s);
              }}
              starterIds={TUTORIAL_STARTERS}
              testedVerdicts={testedMap}
              selectedId={selectedCard}
              disabled={experiments.length >= 8}
              onSelect={(id) => {
                setStamp(null);
                setSelectedCard(id);
              }}
            />
          </div>
          {experiments.length < 8 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                className="brass-btn secondary predict-accept"
                disabled={selectedCard === null}
                onClick={() => runTest('accept')}
              >
                <CheckGlyph size={16} color="#34D399" />
                <span>{t('test.pass')}</span>
              </button>
              <button
                type="button"
                className="brass-btn secondary predict-reject"
                disabled={selectedCard === null}
                onClick={() => runTest('reject')}
              >
                <CrossGlyph size={16} color="#E58A8A" />
                <span>{t('test.fail')}</span>
              </button>
            </div>
          )}
        </>
      )}

      {step === 4 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            flex: 1,
            minHeight: 0,
          }}
        >
          {experiments.length < 8 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="brass-btn ghost sm"
                style={{ minHeight: '34px', padding: '0 10px', fontSize: '0.8125rem' }}
                onClick={() => {
                  setWrongMsg(null);
                  setStep(3);
                }}
              >
                ← Back to cards ({8 - experiments.length} left)
              </button>
            </div>
          )}
          <ChipRule
            tier={1}
            state={builderState}
            observations={observations}
            onChange={setBuilderState}
            attemptsLeft={Math.max(0, 3 - wrongAttempts)}
            submitting={false}
            wrongMessage={wrongMsg}
            shake={false}
            onSubmit={(rule) => {
              if (sameRule(rule, TUTORIAL_RULE)) {
                soundEngine.playRevealSwell();
                setWrongMsg(null);
                setStep(5);
              } else {
                const nextWrong = wrongAttempts + 1;
                setWrongAttempts(nextWrong);
                soundEngine.playJam();
                if (nextWrong >= 3) {
                  setWrongMsg(null);
                  setStep(5);
                  return;
                }
                const diff = Number(
                  (maskOf(rule) ^ maskOf(TUTORIAL_RULE))
                    .toString(2)
                    .replace(/0/g, '').length
                );
                setWrongMsg(
                  `${diff} of 48 cards disagree (${3 - nextWrong} left). Hint: select Colour → Red!`
                );
              }
            }}
          />
        </div>
      )}

      {step === 5 && (
        <div
          className="panel"
          style={{
            padding: '20px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.75rem',
              color: 'var(--lamp-200)',
            }}
          >
            {wrongAttempts >= 3 ? 'Warm-up complete.' : t('reveal.solved')}
          </div>
          <div className="engraved-plate mono-label" style={{ color: 'var(--lamp-200)' }}>
            RED CARDS
          </div>
          <p style={{ margin: 0, color: 'var(--paper-200)', fontSize: '0.9375rem' }}>
            {signedIn
              ? t('tutorial.5')
              : 'Log in to Reddit anytime to unlock today’s live machine and track your streak.'}
          </p>
          <button type="button" className="brass-btn brass" onClick={onDone}>
            {signedIn ? 'Open today’s machine' : 'Play warm-up again'}
          </button>
        </div>
      )}

      <LatticeMapSheet
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        states={latticeStates}
        reducedMotion={false}
      />
    </div>
  );
};
