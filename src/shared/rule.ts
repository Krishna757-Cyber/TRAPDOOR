import type { Atom } from './atoms';

export type Rule =
  | { readonly op: 'atom'; readonly atom: Atom }
  | { readonly op: 'not'; readonly arg: Rule }
  | { readonly op: 'and' | 'or'; readonly left: Rule; readonly right: Rule };

export type Tier = 1 | 2 | 3 | 4 | 5;
export type TrapKind = 'coincidence' | 'overfit' | 'underfit' | 'double';

export function atomRule(atom: Atom): Rule {
  return { op: 'atom', atom };
}

export function notRule(arg: Rule): Rule {
  return { op: 'not', arg };
}

export function andRule(left: Rule, right: Rule): Rule {
  return { op: 'and', left, right };
}

export function orRule(left: Rule, right: Rule): Rule {
  return { op: 'or', left, right };
}
