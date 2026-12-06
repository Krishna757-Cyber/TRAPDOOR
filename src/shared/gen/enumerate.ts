import { ALL_ATOMS, type Atom } from '../atoms';
import {
  ALL_SINGLE_ATOM_MASKS,
  maskOf,
  popcountMask,
  type Mask,
} from '../mask';
import {
  andRule,
  atomRule,
  notRule,
  orRule,
  type Rule,
  type Tier,
} from '../rule';

export type EnumeratedRule = {
  readonly rule: Rule;
  readonly mask: Mask;
  readonly acceptCount: number;
};

function attrGroup(atom: Atom): 'shape' | 'colour' | 'qty' {
  return atom.kind;
}

function isAcceptedCountValid(count: number): boolean {
  return count >= 8 && count <= 28;
}

function addIfUnique(
  map: Map<Mask, EnumeratedRule>,
  rule: Rule,
  tier: Tier,
  excludedMasks?: ReadonlySet<Mask>
): void {
  const mask = maskOf(rule);
  const acceptCount = popcountMask(mask);
  if (!isAcceptedCountValid(acceptCount)) return;
  if (tier > 1 && ALL_SINGLE_ATOM_MASKS.has(mask)) return;
  if (excludedMasks?.has(mask)) return;
  if (!map.has(mask)) {
    map.set(mask, { rule, mask, acceptCount });
  }
}

export function enumerateRules(
  tier: Tier,
  options?: { readonly excludeSimplerTiers?: boolean }
): EnumeratedRule[] {
  const excludeSimpler = options?.excludeSimplerTiers ?? true;

  if (tier === 1) {
    const map = new Map<Mask, EnumeratedRule>();
    for (const atom of ALL_ATOMS) {
      addIfUnique(map, atomRule(atom), 1);
    }
    return [...map.values()];
  }

  const simplerMasks = new Set<Mask>();
  if (excludeSimpler) {
    for (let t = 1 as Tier; t < tier; t = (t + 1) as Tier) {
      for (const entry of enumerateRules(t, { excludeSimplerTiers: false })) {
        simplerMasks.add(entry.mask);
      }
    }
  }

  const map = new Map<Mask, EnumeratedRule>();

  if (tier === 2) {
    for (let i = 0; i < ALL_ATOMS.length; i++) {
      for (let j = i + 1; j < ALL_ATOMS.length; j++) {
        const a = ALL_ATOMS[i]!;
        const b = ALL_ATOMS[j]!;
        if (attrGroup(a) === attrGroup(b)) continue;
        addIfUnique(map, andRule(atomRule(a), atomRule(b)), 2, simplerMasks);
      }
    }
    return [...map.values()];
  }

  if (tier === 3) {
    for (let i = 0; i < ALL_ATOMS.length; i++) {
      for (let j = i + 1; j < ALL_ATOMS.length; j++) {
        const a = ALL_ATOMS[i]!;
        const b = ALL_ATOMS[j]!;
        if (attrGroup(a) === attrGroup(b)) continue;
        addIfUnique(map, orRule(atomRule(a), atomRule(b)), 3, simplerMasks);
      }
    }
    return [...map.values()];
  }

  if (tier === 4) {
    // NOT A
    for (const a of ALL_ATOMS) {
      addIfUnique(map, notRule(atomRule(a)), 4, simplerMasks);
    }
    // A AND NOT B, NOT A OR B (over different attribute groups so rules are natural)
    for (const a of ALL_ATOMS) {
      for (const b of ALL_ATOMS) {
        if (attrGroup(a) === attrGroup(b)) continue;
        addIfUnique(
          map,
          andRule(atomRule(a), notRule(atomRule(b))),
          4,
          simplerMasks
        );
        addIfUnique(
          map,
          orRule(notRule(atomRule(a)), atomRule(b)),
          4,
          simplerMasks
        );
      }
    }
    return [...map.values()];
  }

  // Tier 5: A AND (B OR C) and (A AND B) OR C across three distinct attributes
  for (const a of ALL_ATOMS) {
    for (const b of ALL_ATOMS) {
      if (attrGroup(a) === attrGroup(b)) continue;
      for (const c of ALL_ATOMS) {
        if (attrGroup(c) === attrGroup(a) || attrGroup(c) === attrGroup(b)) {
          continue;
        }
        addIfUnique(
          map,
          andRule(atomRule(a), orRule(atomRule(b), atomRule(c))),
          5,
          simplerMasks
        );
        addIfUnique(
          map,
          orRule(andRule(atomRule(a), atomRule(b)), atomRule(c)),
          5,
          simplerMasks
        );
      }
    }
  }

  return [...map.values()];
}

export function enumerateCandidateMasksUpToTier(tier: Tier): Mask[] {
  const masks = new Set<Mask>();
  for (let t = 1 as Tier; t <= tier; t = (t + 1) as Tier) {
    for (const entry of enumerateRules(t, { excludeSimplerTiers: false })) {
      masks.add(entry.mask);
    }
  }
  return [...masks];
}
