import { useMemo, useState } from 'react';
import {
  atomFromId,
  atomToHypothesisLabel,
  createEmptyBuilderState,
  type BuilderState,
  type CardId,
  type ExperimentRecord,
  type Rule,
  type Tier,
} from '../../shared';
import { ChipRule } from '../components/ChipRule';
import { EvidenceStrip } from '../components/EvidenceStrip';
import { LatticeMapSheet } from '../components/LatticeMapSheet';
import type { LatticeNodeState } from '../components/LatticeMini2D';
import { t } from '../i18n/en';
import { soundEngine } from '../audio/sound';

export const TheoryScreen = ({
  tier,
  starterIds,
  lockedGuess,
  experiments,
  attemptsLeft,
  tokensLeft,
  reducedMotion = false,
  onSubmitTheory,
  onBackToInvestigate,
}: {
  tier: Tier;
  starterIds: readonly [CardId, CardId, CardId];
  lockedGuess?: string | null | undefined;
  experiments: readonly ExperimentRecord[];
  attemptsLeft: number;
  tokensLeft: number;
  reducedMotion?: boolean | undefined;
  onSubmitTheory: (
    rule: Rule
  ) => Promise<{ status: 'wrong'; disagree: number; attemptsLeft: number } | { status: 'solved' | 'jammed' }>;
  onBackToInvestigate: () => void;
}) => {
  const [builderState, setBuilderState] = useState<BuilderState>(() =>
    createEmptyBuilderState(tier === 5 ? 't5_and_or' : 'standard')
  );
  const [submitting, setSubmitting] = useState(false);
  const [wrongMessage, setWrongMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);

  const observations = useMemo(
    () => [
      ...starterIds.map((cardId) => ({ cardId, verdict: 'accept' as const })),
      ...experiments.map((e) => ({ cardId: e.cardId, verdict: e.verdict })),
    ],
    [starterIds, experiments]
  );

  const latticeStates = useMemo(() => {
    const map = new Map<CardId, LatticeNodeState>();
    for (const id of starterIds) map.set(id, 'accepted');
    for (const e of experiments) {
      map.set(e.cardId, e.verdict === 'accept' ? 'accepted' : 'rejected');
    }
    return map;
  }, [starterIds, experiments]);

  const handleSubmit = async (rule: Rule) => {
    if (submitting) return;
    soundEngine.unlock();
    soundEngine.playClick();
    setSubmitting(true);
    setWrongMessage(null);

    try {
      const res = await onSubmitTheory(rule);
      if (res.status === 'wrong') {
        soundEngine.playReject();
        setShake(true);
        window.setTimeout(() => setShake(false), 180);
        setWrongMessage(
          t('theory.wrong', { n: res.disagree, k: res.attemptsLeft })
        );
      } else if (res.status === 'solved') {
        soundEngine.playRevealSwell();
      } else {
        soundEngine.playJam();
      }
    } catch (err) {
      setWrongMessage(err instanceof Error ? err.message : t('error.retry'));
    } finally {
      setSubmitting(false);
    }
  };

  const guessLabelText = (() => {
    if (!lockedGuess || lockedGuess === 'none') return null;
    if (lockedGuess === 'else') return t('guess.else');
    const atom = atomFromId(lockedGuess);
    return atom ? atomToHypothesisLabel(atom) : lockedGuess;
  })();
  const brokeGuess = experiments.some((e) => e.counterexample);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        flex: 1,
        minHeight: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '8px',
          flexShrink: 0,
          paddingBottom: '2px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '4px',
            minWidth: 0,
          }}
        >
          <span
            className="mono-label chip-pill lit"
            style={{ whiteSpace: 'nowrap' }}
          >
            Patchboard · Tier {tier}
          </span>
          {guessLabelText && (
            <span
              className="mono-label"
              style={{
                fontSize: '0.6875rem',
                color: brokeGuess ? 'var(--accept-fg)' : 'var(--muted)',
                whiteSpace: 'nowrap',
              }}
            >
              Guess: {guessLabelText}
              {brokeGuess ? ' (broken)' : ''}
            </span>
          )}
        </div>
        {tokensLeft > 0 && (
          <button
            type="button"
            className="brass-btn ghost sm"
            style={{
              minHeight: '34px',
              padding: '0 10px',
              fontSize: '0.8125rem',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
            onClick={onBackToInvestigate}
          >
            ← Back to cards ({tokensLeft} left)
          </button>
        )}
      </div>

      <EvidenceStrip
        starterIds={starterIds}
        experiments={experiments}
        onOpenMap={() => setMapOpen(true)}
      />

      <ChipRule
        tier={tier}
        state={builderState}
        observations={observations}
        onChange={setBuilderState}
        onSubmit={(rule) => {
          void handleSubmit(rule);
        }}
        attemptsLeft={attemptsLeft}
        submitting={submitting}
        wrongMessage={wrongMessage}
        shake={shake}
      />

      <LatticeMapSheet
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        states={latticeStates}
        reducedMotion={reducedMotion}
      />
    </div>
  );
};
