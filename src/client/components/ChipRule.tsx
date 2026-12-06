import { useState } from 'react';
import {
  ALL_ATOMS,
  COLOURS,
  QTY_TESTS,
  SHAPES,
  atomId,
  builderToRule,
  cardName,
  checkLocalConsistency,
  createEmptyBuilderState,
  ruleToText,
  type Atom,
  type BuilderClause,
  type BuilderState,
  type BuilderTemplate,
  type LocalObservation,
  type Rule,
  type Tier,
} from '../../shared';
import { t } from '../i18n/en';
import { CardTile } from './CardTile';
import { CheckGlyph, CrossGlyph, ShapeGlyph } from './Icons';

const COLOUR_DOTS: Record<string, string> = {
  red: '#E0533F',
  blue: '#3F7FE6',
  yellow: '#F2C14E',
  green: '#43A878',
};

type AttrTab = 'shape' | 'colour' | 'qty';

const VALUE_LABELS: Record<string, string> = {
  circle: 'Circle',
  triangle: 'Triangle',
  square: 'Square',
  star: 'Star',
  red: 'Red',
  blue: 'Blue',
  yellow: 'Yellow',
  green: 'Green',
  eq1: '= 1',
  eq2: '= 2',
  eq3: '= 3',
  odd: 'Odd',
  even: 'Even',
  gte2: '≥ 2',
  lte2: '≤ 2',
};

function atomsForAttr(attr: AttrTab): Atom[] {
  if (attr === 'shape') {
    return SHAPES.map((value) => ({ kind: 'shape', value }));
  }
  if (attr === 'colour') {
    return COLOURS.map((value) => ({ kind: 'colour', value }));
  }
  return QTY_TESTS.map((test) => ({ kind: 'qty', test }));
}

const ClauseEditor = ({
  label,
  clause,
  onChange,
}: {
  label: string;
  clause: BuilderClause;
  onChange: (next: BuilderClause) => void;
}) => {
  const [tab, setTab] = useState<AttrTab>(clause.atom?.kind ?? 'colour');
  const options = atomsForAttr(tab);
  const currentId = clause.atom ? atomId(clause.atom) : '';

  return (
    <div
      className="panel"
      style={{
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span className="mono-label" style={{ color: 'var(--brass-300)' }}>
          {label}
        </span>
        <button
          type="button"
          onClick={() => onChange({ ...clause, negated: !clause.negated })}
          aria-pressed={clause.negated}
          style={{
            minHeight: '34px',
            padding: '0 10px',
            borderRadius: '8px',
            border: `1px solid ${
              clause.negated
                ? 'var(--reject-border)'
                : 'rgba(233, 206, 143, 0.25)'
            }`,
            background: clause.negated
              ? 'rgba(184, 82, 82, 0.22)'
              : 'var(--ink-900)',
            color: clause.negated ? 'var(--reject-fg)' : 'var(--muted)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: clause.negated ? '#E58A8A' : 'var(--iron-500)',
            }}
          />
          NOT {clause.negated ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="segmented" role="group" aria-label={`${label} attribute`}>
        {(['shape', 'colour', 'qty'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            className={tab === kind ? 'active' : undefined}
            onClick={() => setTab(kind)}
          >
            {kind === 'shape' ? 'Shape' : kind === 'colour' ? 'Colour' : 'Qty'}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {options.map((atom) => {
          const id = atomId(atom);
          const selected = currentId === id;
          const shortKey =
            atom.kind === 'qty' ? atom.test : atom.value;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange({ ...clause, atom })}
              aria-pressed={selected}
              style={{
                minHeight: '42px',
                padding: '0 12px',
                borderRadius: '10px',
                border: selected
                  ? '1px solid var(--lamp-400)'
                  : '1px solid rgba(233, 206, 143, 0.2)',
                background: selected
                  ? 'linear-gradient(160deg, var(--brass-300), var(--brass-500))'
                  : 'var(--ink-900)',
                color: selected ? 'var(--ink-950)' : 'var(--paper-50)',
                fontFamily: 'var(--font-ui)',
                fontSize: '0.875rem',
                fontWeight: selected ? 600 : 500,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: selected
                  ? 'inset 0 1px 0 rgba(255, 236, 190, 0.55), 0 2px 8px rgba(0, 0, 0, 0.4)'
                  : 'inset 0 1px 0 rgba(255, 236, 190, 0.05)',
              }}
            >
              {atom.kind === 'shape' && (
                <ShapeGlyph shape={atom.value} size={13} />
              )}
              {atom.kind === 'colour' && (
                <span
                  aria-hidden="true"
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: COLOUR_DOTS[atom.value] ?? '#E9CE8F',
                    border: '1px solid rgba(7, 11, 22, 0.55)',
                  }}
                />
              )}
              {VALUE_LABELS[shortKey] ?? shortKey}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export type ChipRuleProps = {
  tier: Tier;
  state: BuilderState;
  observations: readonly LocalObservation[];
  onChange: (next: BuilderState) => void;
  onSubmit: (rule: Rule) => void;
  attemptsLeft: number;
  submitting: boolean;
  wrongMessage: string | null;
  shake: boolean;
};

export const ChipRule = ({
  tier,
  state,
  observations,
  onChange,
  onSubmit,
  attemptsLeft,
  submitting,
  wrongMessage,
  shake,
}: ChipRuleProps) => {
  const [showContradictions, setShowContradictions] = useState(false);
  const [history, setHistory] = useState<BuilderState[]>([]);

  const applyChange = (next: BuilderState) => {
    setHistory((prev) => [...prev.slice(-14), state]);
    onChange(next);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1]!;
    setHistory((h) => h.slice(0, -1));
    onChange(prev);
  };

  const handleReset = () => {
    setHistory((prev) => [...prev.slice(-14), state]);
    onChange(createEmptyBuilderState(state.template));
    setShowContradictions(false);
  };

  const builtRule = builderToRule(state);
  const consistency = builtRule
    ? checkLocalConsistency(builtRule, observations)
    : null;
  const hasContradictions =
    consistency !== null && consistency.contradictions.length > 0;
  const hasAnyAtom = state.clauses.some((c) => c.atom !== null);
  const previewText = builtRule
    ? ruleToText(builtRule).toUpperCase()
    : t('theory.empty').toUpperCase();

  const updateClause = (index: 0 | 1 | 2, nextClause: BuilderClause) => {
    const nextClauses: [BuilderClause, BuilderClause, BuilderClause] = [
      state.clauses[0],
      state.clauses[1],
      state.clauses[2],
    ];
    nextClauses[index] = nextClause;
    applyChange({ ...state, clauses: nextClauses });
  };

  const setTemplate = (template: BuilderTemplate) => {
    applyChange({
      ...state,
      template,
      useSecondClause: template === 'standard' ? state.useSecondClause : true,
    });
  };

  // Ensure ALL_ATOMS stays referenced cleanly if needed
  void ALL_ATOMS;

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
        className="engraved-plate"
        style={{
          minHeight: '76px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '5px',
          transform: shake ? 'translateX(2px)' : undefined,
          transition: 'transform 90ms ease',
        }}
      >
        <span className="rivet" style={{ top: '6px', left: '6px' }} aria-hidden="true" />
        <span className="rivet" style={{ top: '6px', right: '6px' }} aria-hidden="true" />
        <div
          className="mono-label"
          style={{
            color: builtRule ? 'var(--lamp-200)' : 'var(--muted)',
            fontSize: '0.875rem',
            letterSpacing: '0.08em',
          }}
        >
          {previewText}
        </div>
        {consistency && (
          <>
            <div
              aria-hidden="true"
              style={{
                width: '100%',
                height: '4px',
                borderRadius: '999px',
                background: 'rgba(7, 11, 22, 0.85)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${
                    consistency.total > 0
                      ? Math.round((consistency.matches / consistency.total) * 100)
                      : 0
                  }%`,
                  height: '100%',
                  background: hasContradictions
                    ? 'var(--reject-border)'
                    : 'var(--accept-fg)',
                  transition: 'width 180ms var(--ease)',
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (hasContradictions) {
                  setShowContradictions((v) => !v);
                }
              }}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: hasContradictions ? '#E58A8A' : '#34D399',
                fontSize: '0.8125rem',
                cursor: hasContradictions ? 'pointer' : 'default',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
              }}
            >
              {hasContradictions ? (
                <>
                  <CrossGlyph size={13} color="#E58A8A" />
                  {t('theory.explains', {
                    n: consistency.matches,
                    m: consistency.total,
                  })}{' '}
                  (tap to inspect)
                </>
              ) : (
                <>
                  <CheckGlyph size={13} color="#34D399" />
                  {t('theory.explains', {
                    n: consistency.matches,
                    m: consistency.total,
                  })}
                </>
              )}
            </button>
          </>
        )}
        {!builtRule && hasAnyAtom && (
          <div style={{ fontSize: '0.75rem', color: 'var(--brass-300)' }}>
            Fill every active condition slot to form a valid expression.
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span className="mono-label" style={{ color: 'var(--muted)' }}>
          {observations.length} evidence clues
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            className="brass-btn ghost sm"
            disabled={history.length === 0 || submitting}
            onClick={handleUndo}
            style={{ minHeight: '34px', padding: '0 10px', fontSize: '0.75rem' }}
          >
            Undo
          </button>
          <button
            type="button"
            className="brass-btn ghost sm"
            disabled={!hasAnyAtom || submitting}
            onClick={handleReset}
            style={{ minHeight: '34px', padding: '0 10px', fontSize: '0.75rem' }}
          >
            Reset
          </button>
        </div>
      </div>

      {showContradictions && hasContradictions && consistency && (
        <div
          className="plaque danger"
          style={{
            fontSize: '0.8125rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          {consistency.contradictions.slice(0, 4).map((c) => (
            <div
              key={c.cardId}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <CardTile
                id={c.cardId}
                size="mini"
                state={c.verdict === 'accept' ? 'accepted' : 'rejected'}
              />
              <span>
                {cardName(c.cardId)} was <strong>{c.verdict}ed</strong>
              </span>
            </div>
          ))}
        </div>
      )}

      {wrongMessage && (
        <div className="plaque danger" role="alert">
          {wrongMessage}
        </div>
      )}

      {tier === 5 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span className="mono-label" style={{ color: 'var(--muted)' }}>
            {t('theory.templatePrompt')}
          </span>
          <div className="segmented">
            <button
              type="button"
              className={state.template === 'standard' ? 'active' : undefined}
              onClick={() => setTemplate('standard')}
            >
              1–2 clauses
            </button>
            <button
              type="button"
              className={state.template === 't5_and_or' ? 'active' : undefined}
              onClick={() => setTemplate('t5_and_or')}
            >
              A AND (B OR C)
            </button>
            <button
              type="button"
              className={state.template === 't5_or_and' ? 'active' : undefined}
              onClick={() => setTemplate('t5_or_and')}
            >
              (A AND B) OR C
            </button>
          </div>
        </div>
      )}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          paddingRight: '2px',
        }}
      >
        <ClauseEditor
          label={state.template === 'standard' ? 'Condition 1' : 'Clause A'}
          clause={state.clauses[0]}
          onChange={(c) => updateClause(0, c)}
        />

        {state.template === 'standard' ? (
          state.useSecondClause ? (
            <>
              <div className="segmented" aria-label="Connector">
                {(['and', 'or'] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    className={state.connector === op ? 'active' : undefined}
                    onClick={() => applyChange({ ...state, connector: op })}
                  >
                    {op.toUpperCase()}
                  </button>
                ))}
              </div>
              <ClauseEditor
                label="Condition 2"
                clause={state.clauses[1]}
                onChange={(c) => updateClause(1, c)}
              />
              <button
                type="button"
                className="brass-btn ghost sm"
                onClick={() => applyChange({ ...state, useSecondClause: false })}
              >
                {t('theory.removeClause')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="brass-btn ghost sm"
              onClick={() => applyChange({ ...state, useSecondClause: true })}
            >
              + {t('theory.addClause')}
            </button>
          )
        ) : (
          <>
            <ClauseEditor
              label="Clause B"
              clause={state.clauses[1]}
              onChange={(c) => updateClause(1, c)}
            />
            <ClauseEditor
              label="Clause C"
              clause={state.clauses[2]}
              onChange={(c) => updateClause(2, c)}
            />
          </>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          paddingTop: '4px',
          flexShrink: 0,
        }}
      >
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          aria-label={`${attemptsLeft} theory submissions left`}
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`token-dot${i >= attemptsLeft ? ' spent' : ''}`}
            />
          ))}
        </div>
        <button
          type="button"
          className="brass-btn brass"
          style={{ flex: 1 }}
          disabled={!builtRule || hasContradictions || submitting}
          onClick={() => {
            if (builtRule && !hasContradictions) {
              onSubmit(builtRule);
            }
          }}
        >
          {submitting ? 'Testing…' : t('theory.submit')}
        </button>
      </div>
    </div>
  );
};
