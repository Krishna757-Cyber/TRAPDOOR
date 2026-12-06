import type { Atom } from './atoms';
import type { Rule } from './rule';

export function atomToPhrase(atom: Atom): string {
  switch (atom.kind) {
    case 'shape':
      return atom.value;
    case 'colour':
      return atom.value;
    case 'qty': {
      switch (atom.test) {
        case 'eq1':
          return 'quantity 1';
        case 'eq2':
          return 'quantity 2';
        case 'eq3':
          return 'quantity 3';
        case 'odd':
          return 'odd quantity';
        case 'even':
          return 'even quantity';
        case 'gte2':
          return 'quantity ≥ 2';
        case 'lte2':
          return 'quantity ≤ 2';
      }
    }
  }
}

export function atomToHypothesisLabel(atom: Atom): string {
  switch (atom.kind) {
    case 'shape':
      return `${atom.value.charAt(0).toUpperCase()}${atom.value.slice(1)}s`;
    case 'colour':
      return `${atom.value.charAt(0).toUpperCase()}${atom.value.slice(1)} cards`;
    case 'qty': {
      switch (atom.test) {
        case 'eq1':
          return 'Quantity 1';
        case 'eq2':
          return 'Quantity 2';
        case 'eq3':
          return 'Quantity 3';
        case 'odd':
          return 'Odd quantities';
        case 'even':
          return 'Even quantities';
        case 'gte2':
          return 'Quantity ≥ 2';
        case 'lte2':
          return 'Quantity ≤ 2';
      }
    }
  }
}

function needsParens(rule: Rule, parentOp: 'not' | 'and' | 'or'): boolean {
  if (rule.op === 'atom') return false;
  if (parentOp === 'not') return true;
  if (parentOp === 'and' && rule.op === 'or') return true;
  if (parentOp === 'or' && rule.op === 'and') return true;
  return false;
}

export function ruleToText(rule: Rule): string {
  switch (rule.op) {
    case 'atom':
      return atomToPhrase(rule.atom);
    case 'not': {
      const inner = ruleToText(rule.arg);
      return needsParens(rule.arg, 'not') ? `not (${inner})` : `not ${inner}`;
    }
    case 'and': {
      const left = ruleToText(rule.left);
      const right = ruleToText(rule.right);
      const l = needsParens(rule.left, 'and') ? `(${left})` : left;
      const r = needsParens(rule.right, 'and') ? `(${right})` : right;
      return `${l} and ${r}`;
    }
    case 'or': {
      const left = ruleToText(rule.left);
      const right = ruleToText(rule.right);
      const l = needsParens(rule.left, 'or') ? `(${left})` : left;
      const r = needsParens(rule.right, 'or') ? `(${right})` : right;
      return `${l} or ${r}`;
    }
  }
}
