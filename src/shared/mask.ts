import { ALL_ATOMS, evalAtom, type Atom } from './atoms';
import { ALL_CARDS, type CardId } from './cards';
import type { Rule } from './rule';

export type Mask = bigint;

export const FULL_MASK: Mask = (1n << 48n) - 1n;

const ATOM_MASK_CACHE = new Map<Atom, Mask>();

function computeAtomMask(atom: Atom): Mask {
  let mask = 0n;
  for (const card of ALL_CARDS) {
    if (evalAtom(atom, card)) {
      mask |= 1n << BigInt(card.id);
    }
  }
  return mask;
}

export function maskOfAtom(atom: Atom): Mask {
  const cached = ATOM_MASK_CACHE.get(atom);
  if (cached !== undefined) {
    return cached;
  }
  const mask = computeAtomMask(atom);
  ATOM_MASK_CACHE.set(atom, mask);
  return mask;
}

export const ALL_SINGLE_ATOM_MASKS: ReadonlySet<Mask> = new Set(
  ALL_ATOMS.map((atom) => maskOfAtom(atom))
);

export function maskOf(rule: Rule): Mask {
  switch (rule.op) {
    case 'atom':
      return maskOfAtom(rule.atom);
    case 'not':
      return FULL_MASK ^ maskOf(rule.arg);
    case 'and':
      return maskOf(rule.left) & maskOf(rule.right);
    case 'or':
      return maskOf(rule.left) | maskOf(rule.right);
  }
}

export function acceptsCard(mask: Mask, cardId: CardId): boolean {
  if (!Number.isInteger(cardId) || cardId < 0 || cardId > 47) {
    throw new RangeError(`CardId must be 0..47, received ${cardId}`);
  }
  return (mask & (1n << BigInt(cardId))) !== 0n;
}

export function popcountMask(mask: Mask): number {
  let m = mask & FULL_MASK;
  let count = 0;
  while (m !== 0n) {
    m &= m - 1n;
    count++;
  }
  return count;
}

export function sameRule(a: Rule, b: Rule): boolean {
  return maskOf(a) === maskOf(b);
}

export function disagreeCount(a: Rule, b: Rule): number {
  return popcountMask(maskOf(a) ^ maskOf(b));
}

export function acceptedIdsOfMask(mask: Mask): CardId[] {
  const ids: CardId[] = [];
  for (let id = 0; id < 48; id++) {
    if (acceptsCard(mask, id)) {
      ids.push(id);
    }
  }
  return ids;
}
