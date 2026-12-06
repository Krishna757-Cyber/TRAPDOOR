import type { Atom } from './atoms';
import { evalRuleById } from './eval';
import { andRule, atomRule, notRule, orRule, type Rule } from './rule';
import type { CardId } from './cards';

export type BuilderClause = {
  readonly atom: Atom | null;
  readonly negated: boolean;
};

export type BuilderTemplate =
  | 'standard'
  | 't5_and_or'
  | 't5_or_and';

export type BuilderState = {
  readonly template: BuilderTemplate;
  readonly clauses: readonly [BuilderClause, BuilderClause, BuilderClause];
  readonly connector: 'and' | 'or';
  readonly useSecondClause: boolean;
};

export function createEmptyBuilderState(
  template: BuilderTemplate = 'standard'
): BuilderState {
  return {
    template,
    clauses: [
      { atom: null, negated: false },
      { atom: null, negated: false },
      { atom: null, negated: false },
    ],
    connector: 'and',
    useSecondClause: false,
  };
}

function clauseToRule(clause: BuilderClause): Rule | null {
  if (!clause.atom) return null;
  const base = atomRule(clause.atom);
  return clause.negated ? notRule(base) : base;
}

export function builderToRule(state: BuilderState): Rule | null {
  if (state.template === 'standard') {
    const first = clauseToRule(state.clauses[0]);
    if (!first) return null;
    if (!state.useSecondClause) return first;
    const second = clauseToRule(state.clauses[1]);
    if (!second) return null;
    return state.connector === 'and'
      ? andRule(first, second)
      : orRule(first, second);
  }

  const a = clauseToRule(state.clauses[0]);
  const b = clauseToRule(state.clauses[1]);
  const c = clauseToRule(state.clauses[2]);
  if (!a || !b || !c) return null;

  if (state.template === 't5_and_or') {
    return andRule(a, orRule(b, c));
  }
  return orRule(andRule(a, b), c);
}

export type LocalObservation = {
  readonly cardId: CardId;
  readonly verdict: 'accept' | 'reject';
};

export type ConsistencyReport = {
  readonly matches: number;
  readonly total: number;
  readonly contradictions: readonly LocalObservation[];
};

export function checkLocalConsistency(
  rule: Rule,
  observations: readonly LocalObservation[]
): ConsistencyReport {
  const contradictions: LocalObservation[] = [];
  for (const obs of observations) {
    const actual = evalRuleById(rule, obs.cardId) ? 'accept' : 'reject';
    if (actual !== obs.verdict) {
      contradictions.push(obs);
    }
  }
  return {
    matches: observations.length - contradictions.length,
    total: observations.length,
    contradictions,
  };
}
