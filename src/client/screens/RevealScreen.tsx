import { useEffect, useMemo, useState } from 'react';
import {
  ALL_CARDS,
  atomFromId,
  atomToHypothesisLabel,
  cardName,
  evalAtom,
  type CardId,
  type ExperimentRecord,
} from '../../shared';
import type { Reveal } from '../../shared/api';
import { CardTile } from '../components/CardTile';
import { LockSealIcon } from '../components/Icons';
import type { LatticeNodeState } from '../components/LatticeMini2D';
import { LatticeView } from '../lattice3d/LatticeView';
import { computeFloodOrder, floodStaggerMs } from '../lattice3d/flood';
import { t } from '../i18n/en';

function guessLabel(lockedGuess: string | null): string {
  if (!lockedGuess || lockedGuess === 'none') return t('guess.none');
  if (lockedGuess === 'else') return t('guess.else');
  const atom = atomFromId(lockedGuess);
  return atom ? atomToHypothesisLabel(atom) : lockedGuess;
}

export const RevealScreen = ({
  reveal,
  lockedGuess,
  starterIds,
  experiments,
  reducedMotion,
  onDone,
}: {
  reveal: Reveal;
  lockedGuess: string | null;
  starterIds: readonly [CardId, CardId, CardId];
  experiments: readonly ExperimentRecord[];
  reducedMotion: boolean;
  onDone: () => void;
}) => {
  const [phase, setPhase] = useState<'flood' | 'plate' | 'lesson'>(
    reducedMotion ? 'plate' : 'flood'
  );
  const [canSkip, setCanSkip] = useState(reducedMotion);
  const [litCount, setLitCount] = useState<number>(
    reducedMotion ? reveal.acceptedIds.length : 0
  );

  const acceptedSet = useMemo(
    () => new Set<CardId>(reveal.acceptedIds),
    [reveal.acceptedIds]
  );

  const floodOrder = useMemo(() => {
    const lastTested =
      experiments.length > 0
        ? experiments[experiments.length - 1]!.cardId
        : null;
    return computeFloodOrder({
      acceptedIds: reveal.acceptedIds,
      startId: lastTested,
    });
  }, [experiments, reveal.acceptedIds]);

  useEffect(() => {
    if (reducedMotion) return;

    const skipTimer = window.setTimeout(() => setCanSkip(true), 300);
    const stepMs = Math.max(12, floodStaggerMs(floodOrder.length));
    const floodInterval = window.setInterval(() => {
      setLitCount((prev) => {
        if (prev >= floodOrder.length) {
          window.clearInterval(floodInterval);
          return prev;
        }
        return prev + 1;
      });
    }, stepMs);

    const plateTimer = window.setTimeout(() => {
      setLitCount(floodOrder.length);
      setPhase('plate');
    }, 1450);

    return () => {
      window.clearTimeout(skipTimer);
      window.clearInterval(floodInterval);
      window.clearTimeout(plateTimer);
    };
  }, [reducedMotion, floodOrder.length]);

  const latticeStates = useMemo(() => {
    const map = new Map<CardId, LatticeNodeState>();
    const testedAccept = new Set<CardId>(starterIds);
    const testedReject = new Set<CardId>();
    for (const e of experiments) {
      if (e.verdict === 'accept') testedAccept.add(e.cardId);
      else testedReject.add(e.cardId);
    }

    const revealedLit = new Set<CardId>(floodOrder.slice(0, litCount));

    for (const card of ALL_CARDS) {
      if (testedAccept.has(card.id)) {
        map.set(card.id, 'accepted');
      } else if (testedReject.has(card.id)) {
        map.set(card.id, 'rejected');
      } else if (revealedLit.has(card.id)) {
        map.set(card.id, 'revealed-accepted');
      } else if (phase !== 'flood' && !acceptedSet.has(card.id)) {
        map.set(card.id, 'revealed-rejected');
      } else {
        map.set(card.id, 'unknown');
      }
    }
    return map;
  }, [
    starterIds,
    experiments,
    floodOrder,
    litCount,
    phase,
    acceptedSet,
  ]);

  const brokenExp =
    reveal.brokenAtExperiment !== null
      ? experiments[reveal.brokenAtExperiment - 1]
      : undefined;

  const counterSpotlight = useMemo(() => {
    if (brokenExp) {
      return {
        cardId: brokenExp.cardId,
        accepted: brokenExp.verdict === 'accept',
        caption: t('lesson.broken', {
          i: brokenExp.index + 1,
          card: cardName(brokenExp.cardId),
          verdict: brokenExp.verdict === 'accept' ? 'accepted' : 'rejected',
        }),
        warm: true,
      };
    }
    const atom = lockedGuess ? atomFromId(lockedGuess) : null;
    if (atom) {
      const killer = ALL_CARDS.find(
        (c) =>
          !starterIds.includes(c.id) &&
          evalAtom(atom, c) !== acceptedSet.has(c.id)
      );
      if (killer) {
        const actuallyAccepted = acceptedSet.has(killer.id);
        return {
          cardId: killer.id,
          accepted: actuallyAccepted,
          caption: `Key counterexample: ${cardName(killer.id)} would be ${
            actuallyAccepted ? 'accepted' : 'rejected'
          } (against ${atomToHypothesisLabel(atom)}).`,
          warm: false,
        };
      }
    }
    const sampleId = reveal.acceptedIds[0] ?? starterIds[0];
    return {
      cardId: sampleId,
      accepted: acceptedSet.has(sampleId),
      caption: t('lesson.survived'),
      warm: false,
    };
  }, [brokenExp, lockedGuess, starterIds, acceptedSet, reveal.acceptedIds]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        flex: 1,
        justifyContent: 'space-between',
        minHeight: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span
          className="mono-label"
          style={{
            color:
              reveal.status === 'solved'
                ? 'var(--accept-fg)'
                : 'var(--reject-fg)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
          }}
        >
          <span
            className={
              reveal.status === 'solved' && phase !== 'flood'
                ? 'lock-seal-unlocked'
                : undefined
            }
            style={{ display: 'inline-flex' }}
          >
            <LockSealIcon unlocked={reveal.status === 'solved'} size={16} />
          </span>
          {reveal.status === 'solved'
            ? t('reveal.solved')
            : t('reveal.jammed')}
        </span>
        {phase === 'flood' && canSkip && (
          <button
            type="button"
            className="brass-btn ghost sm"
            style={{ minHeight: '34px', padding: '0 10px' }}
            onClick={() => {
              setLitCount(reveal.acceptedIds.length);
              setPhase('plate');
            }}
          >
            {t('reveal.skip')}
          </button>
        )}
      </div>

      {phase !== 'lesson' ? (
        <>
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: '12px',
            }}
          >
            <LatticeView
              mode="reveal"
              states={latticeStates}
              revealed
              reducedMotion={reducedMotion}
              height="290px"
            />
            {phase === 'flood' ? (
              <div
                className="panel"
                style={{
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div
                  className="mono-label"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    color: 'var(--brass-300)',
                  }}
                >
                  <span>Illuminating accepted universe</span>
                  <span>
                    {Math.min(litCount, reveal.acceptedIds.length)} /{' '}
                    {reveal.acceptedIds.length}
                  </span>
                </div>
                <div
                  style={{
                    height: '6px',
                    borderRadius: '999px',
                    background: 'var(--ink-950)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${
                        reveal.acceptedIds.length > 0
                          ? Math.round(
                              (Math.min(litCount, reveal.acceptedIds.length) /
                                reveal.acceptedIds.length) *
                                100
                            )
                          : 100
                      }%`,
                      height: '100%',
                      background:
                        reveal.status === 'solved'
                          ? 'var(--accept-fg)'
                          : 'var(--lamp-400)',
                      transition: 'width 80ms linear',
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="engraved-plate">
                <span className="rivet" style={{ top: '6px', left: '6px' }} aria-hidden="true" />
                <span className="rivet" style={{ top: '6px', right: '6px' }} aria-hidden="true" />
                <span className="rivet" style={{ bottom: '6px', left: '6px' }} aria-hidden="true" />
                <span className="rivet" style={{ bottom: '6px', right: '6px' }} aria-hidden="true" />
                {reveal.status === 'jammed' && (
                  <div
                    className="mono-label"
                    style={{ color: 'var(--reject-fg)', marginBottom: '4px' }}
                  >
                    {t('reveal.jammedPlate')}
                  </div>
                )}
                <div
                  className="mono-label"
                  style={{
                    fontSize: '0.9375rem',
                    color: 'var(--lamp-200)',
                  }}
                >
                  {reveal.ruleText.toUpperCase()}
                </div>
                <div
                  className="mono-label"
                  style={{ color: 'var(--muted)', marginTop: '4px' }}
                >
                  {reveal.acceptedIds.length} of 48 cards match this law
                </div>
              </div>
            )}
          </div>

          {phase === 'plate' && (
            <button
              type="button"
              className="brass-btn brass"
              onClick={() => setPhase('lesson')}
            >
              {t('reveal.continue')}
            </button>
          )}
        </>
      ) : (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '12px',
          }}
        >
          <div
            className="dossier-hero"
            style={{
              padding: '18px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div className="engraved-plate">
              <div
                className="mono-label"
                style={{ fontSize: '0.875rem', color: 'var(--lamp-200)' }}
              >
                {reveal.ruleText.toUpperCase()}
              </div>
            </div>

            <div style={{ fontSize: '0.9375rem', color: 'var(--paper-50)' }}>
              <strong>{t('lesson.guess', { label: guessLabel(lockedGuess) })}</strong>
            </div>

            <div
              className={`plaque${counterSpotlight.warm ? ' warm' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: '0.875rem',
              }}
            >
              <CardTile
                id={counterSpotlight.cardId}
                size="mini"
                state={counterSpotlight.accepted ? 'accepted' : 'rejected'}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>{counterSpotlight.caption}</span>
                <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
                  Score: {reveal.score.total} pts
                </span>
              </div>
            </div>

            <p
              style={{
                margin: 0,
                fontSize: '0.875rem',
                lineHeight: 1.5,
                color: 'var(--paper-200)',
              }}
            >
              {reveal.editorial}
            </p>
          </div>

          <button type="button" className="brass-btn brass" onClick={onDone}>
            {t('reveal.seeResults')}
          </button>
        </div>
      )}
    </div>
  );
};
