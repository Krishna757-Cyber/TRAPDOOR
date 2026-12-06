import { evalAtom } from './atoms';
import { ALL_CARDS, cardOf, type Card, type CardId } from './cards';
import type { Rule } from './rule';

export function evalRule(rule: Rule, card: Card): boolean {
  switch (rule.op) {
    case 'atom':
      return evalAtom(rule.atom, card);
    case 'not':
      return !evalRule(rule.arg, card);
    case 'and':
      return evalRule(rule.left, card) && evalRule(rule.right, card);
    case 'or':
      return evalRule(rule.left, card) || evalRule(rule.right, card);
  }
}

export function evalRuleById(rule: Rule, cardId: CardId): boolean {
  return evalRule(rule, cardOf(cardId));
}

export function evalAllCards(rule: Rule): readonly boolean[] {
  return ALL_CARDS.map((card) => evalRule(rule, card));
}
