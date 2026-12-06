import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type Shape = 'circle' | 'triangle' | 'square' | 'star';
type Colour = 'red' | 'blue' | 'yellow' | 'green';
type Qty = 1 | 2 | 3;

type Atom =
  | { readonly kind: 'shape'; readonly value: Shape }
  | { readonly kind: 'colour'; readonly value: Colour }
  | {
      readonly kind: 'qty';
      readonly test: 'eq1' | 'eq2' | 'eq3' | 'odd' | 'even' | 'gte2' | 'lte2';
    };

type Rule =
  | { readonly op: 'atom'; readonly atom: Atom }
  | { readonly op: 'not'; readonly arg: Rule }
  | { readonly op: 'and'; readonly left: Rule; readonly right: Rule }
  | { readonly op: 'or'; readonly left: Rule; readonly right: Rule };

type BankPuzzle = {
  readonly id: string;
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly trapKind: 'coincidence' | 'overfit' | 'underfit' | 'double';
  readonly rule: Rule;
  readonly decoys: readonly Rule[];
  readonly starterIds: readonly number[];
  readonly hypothesisOptions: readonly Atom[];
  readonly parSteps: number;
  readonly editorial: string;
};

type Card = {
  readonly id: number;
  readonly shape: Shape;
  readonly colour: Colour;
  readonly qty: Qty;
};

const SHAPES: readonly Shape[] = ['circle', 'triangle', 'square', 'star'];
const COLOURS: readonly Colour[] = ['red', 'blue', 'yellow', 'green'];
const QTYS: readonly Qty[] = [1, 2, 3];

const DECK: readonly Card[] = (() => {
  const out: Card[] = [];
  for (let s = 0; s < SHAPES.length; s++) {
    for (let c = 0; c < COLOURS.length; c++) {
      for (let q = 0; q < QTYS.length; q++) {
        out.push({
          id: s * 12 + c * 3 + q,
          shape: SHAPES[s]!,
          colour: COLOURS[c]!,
          qty: QTYS[q]!,
        });
      }
    }
  }
  return out;
})();

const EXPECTED_MON_TO_SUN: readonly {
  readonly shortDay: string;
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly trapKind: 'coincidence' | 'overfit' | 'underfit' | 'double';
}[] = [
  { shortDay: 'Mon', tier: 1, trapKind: 'coincidence' },
  { shortDay: 'Tue', tier: 2, trapKind: 'overfit' },
  { shortDay: 'Wed', tier: 3, trapKind: 'underfit' },
  { shortDay: 'Thu', tier: 4, trapKind: 'overfit' },
  { shortDay: 'Fri', tier: 3, trapKind: 'underfit' },
  { shortDay: 'Sat', tier: 5, trapKind: 'underfit' },
  { shortDay: 'Sun', tier: 5, trapKind: 'double' },
];

function evalAtomIndependent(atom: Atom, card: Card): boolean {
  if (atom.kind === 'shape') return card.shape === atom.value;
  if (atom.kind === 'colour') return card.colour === atom.value;
  switch (atom.test) {
    case 'eq1':
      return card.qty === 1;
    case 'eq2':
      return card.qty === 2;
    case 'eq3':
      return card.qty === 3;
    case 'odd':
      return card.qty % 2 === 1;
    case 'even':
      return card.qty % 2 === 0;
    case 'gte2':
      return card.qty >= 2;
    case 'lte2':
      return card.qty <= 2;
  }
}

function evalRuleIndependent(rule: Rule, card: Card): boolean {
  switch (rule.op) {
    case 'atom':
      return evalAtomIndependent(rule.atom, card);
    case 'not':
      return !evalRuleIndependent(rule.arg, card);
    case 'and':
      return (
        evalRuleIndependent(rule.left, card) &&
        evalRuleIndependent(rule.right, card)
      );
    case 'or':
      return (
        evalRuleIndependent(rule.left, card) ||
        evalRuleIndependent(rule.right, card)
      );
  }
}

function maskOfRuleIndependent(rule: Rule): bigint {
  let mask = 0n;
  for (const card of DECK) {
    if (evalRuleIndependent(rule, card)) {
      mask |= 1n << BigInt(card.id);
    }
  }
  return mask;
}

function popcount(mask: bigint): number {
  let n = 0;
  let cur = mask;
  while (cur !== 0n) {
    cur &= cur - 1n;
    n++;
  }
  return n;
}

function parCapFor(
  tier: BankPuzzle['tier'],
  trapKind: BankPuzzle['trapKind']
): number {
  switch (tier) {
    case 1:
      return 2;
    case 2:
      return 3;
    case 3:
      return 4;
    case 4:
      return 4;
    case 5:
      return trapKind === 'double' ? 5 : 4;
  }
}

const bankPath = resolve(process.cwd(), 'bank/bank.json');
const puzzles = JSON.parse(readFileSync(bankPath, 'utf8')) as BankPuzzle[];

const errors: string[] = [];
const seenRuleMasks = new Set<bigint>();

if (puzzles.length !== 30) {
  errors.push(`Expected 30 puzzles in bank/bank.json, found ${puzzles.length}.`);
}

console.log(`\nIndependent Bank Audit (${puzzles.length} puzzles)\n${'='.repeat(64)}`);

for (let i = 0; i < puzzles.length; i++) {
  const p = puzzles[i]!;
  const slot = EXPECTED_MON_TO_SUN[i % 7]!;
  const prefix = `${p.id} (${slot.shortDay} T${p.tier} ${p.trapKind})`;

  if (p.tier !== slot.tier || p.trapKind !== slot.trapKind) {
    errors.push(
      `${prefix}: calendar mismatch, expected T${slot.tier} ${slot.trapKind}.`
    );
  }

  const targetMask = maskOfRuleIndependent(p.rule);
  const count = popcount(targetMask);
  if (count < 8 || count > 28) {
    errors.push(`${prefix}: accept count ${count} outside [8, 28].`);
  }

  if (seenRuleMasks.has(targetMask)) {
    errors.push(`${prefix}: duplicate rule mask in bank.`);
  }
  seenRuleMasks.add(targetMask);

  const starterSet = new Set(p.starterIds);
  if (p.starterIds.length !== 3 || starterSet.size !== 3) {
    errors.push(`${prefix}: must have 3 distinct starters.`);
  }
  for (const id of p.starterIds) {
    if (id < 0 || id >= 48 || (targetMask & (1n << BigInt(id))) === 0n) {
      errors.push(`${prefix}: starter ${id} rejected by target rule.`);
    }
  }

  if (p.decoys.length === 0) {
    errors.push(`${prefix}: missing decoys.`);
  }
  if (p.trapKind === 'double' && p.decoys.length < 2) {
    errors.push(`${prefix}: double trap must have at least 2 decoys.`);
  }

  for (const decoy of p.decoys) {
    const decoyMask = maskOfRuleIndependent(decoy);
    if (decoyMask === targetMask) {
      errors.push(`${prefix}: decoy matches target mask.`);
    }
    for (const id of p.starterIds) {
      if ((decoyMask & (1n << BigInt(id))) === 0n) {
        errors.push(`${prefix}: decoy rejects starter ${id}.`);
      }
    }
  }

  const primary = p.decoys[0];
  if (primary) {
    const dMask = maskOfRuleIndependent(primary);
    const dSubsetT = (dMask & targetMask) === dMask && dMask !== targetMask;
    const tSubsetD = (targetMask & dMask) === targetMask && dMask !== targetMask;
    if (p.trapKind === 'underfit' || p.trapKind === 'double') {
      if (!dSubsetT) {
        errors.push(`${prefix}: primary decoy is not a strict subset of target.`);
      }
    } else if (p.trapKind === 'overfit') {
      if (!tSubsetD) {
        errors.push(`${prefix}: target is not a strict subset of primary decoy.`);
      }
    } else if (p.trapKind === 'coincidence') {
      if (dSubsetT || tSubsetD || popcount(dMask & targetMask) < 3) {
        errors.push(`${prefix}: coincidence decoy failed non-subset >=3 overlap.`);
      }
    }
  }

  if (p.hypothesisOptions.length < 1 || p.hypothesisOptions.length > 4) {
    errors.push(
      `${prefix}: chip count ${p.hypothesisOptions.length} outside 1..4.`
    );
  }
  const chipMasks = new Set<bigint>();
  for (const atom of p.hypothesisOptions) {
    const m = maskOfRuleIndependent({ op: 'atom', atom });
    if (chipMasks.has(m)) {
      errors.push(`${prefix}: duplicate chip mask.`);
    }
    chipMasks.add(m);
    for (const id of p.starterIds) {
      if ((m & (1n << BigInt(id))) === 0n) {
        errors.push(`${prefix}: hypothesis chip rejects starter ${id}.`);
      }
    }
    if (p.tier > 1 && m === targetMask) {
      errors.push(`${prefix}: Tier ${p.tier} chip equals true rule.`);
    }
  }
  if (p.tier === 1 && !chipMasks.has(targetMask)) {
    errors.push(`${prefix}: Tier 1 chips missing true rule.`);
  }

  const cap = parCapFor(p.tier, p.trapKind);
  const parStatus = p.parSteps <= cap ? 'ok' : `EXCEEDS(${cap})`;
  console.log(
    `  #${String(i + 1).padStart(3, '0')} ${p.id} · ${slot.shortDay} T${p.tier} ${p.trapKind.padEnd(11)} accept=${String(count).padStart(2)} par=${p.parSteps}/${cap} ${parStatus}`
  );
  if (p.parSteps > cap) {
    errors.push(`${prefix}: parSteps ${p.parSteps} exceeds cap ${cap}.`);
  }
}

if (errors.length > 0) {
  console.error(`\nBank audit failed with ${errors.length} error(s):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`\nBank audit passed cleanly (${puzzles.length} puzzles, 0 invariant violations).`);
