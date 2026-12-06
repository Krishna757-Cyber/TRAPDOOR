import { COLOURS, SHAPES, type Card, type Colour, type Shape } from './cards';

export type QtyTest = 'eq1' | 'eq2' | 'eq3' | 'odd' | 'even' | 'gte2' | 'lte2';

export type Atom =
  | { readonly kind: 'shape'; readonly value: Shape }
  | { readonly kind: 'colour'; readonly value: Colour }
  | { readonly kind: 'qty'; readonly test: QtyTest };

export const QTY_TESTS: readonly QtyTest[] = [
  'eq1',
  'eq2',
  'eq3',
  'odd',
  'even',
  'gte2',
  'lte2',
];

export const ALL_ATOMS: readonly Atom[] = [
  ...SHAPES.map((value): Atom => ({ kind: 'shape', value })),
  ...COLOURS.map((value): Atom => ({ kind: 'colour', value })),
  ...QTY_TESTS.map((test): Atom => ({ kind: 'qty', test })),
];

export function atomId(atom: Atom): string {
  switch (atom.kind) {
    case 'shape':
      return `shape:${atom.value}`;
    case 'colour':
      return `colour:${atom.value}`;
    case 'qty':
      return `qty:${atom.test}`;
  }
}

export function atomFromId(id: string): Atom | null {
  for (const atom of ALL_ATOMS) {
    if (atomId(atom) === id) {
      return atom;
    }
  }
  return null;
}

export function evalAtom(atom: Atom, card: Card): boolean {
  switch (atom.kind) {
    case 'shape':
      return card.shape === atom.value;
    case 'colour':
      return card.colour === atom.value;
    case 'qty': {
      switch (atom.test) {
        case 'eq1':
          return card.qty === 1;
        case 'eq2':
          return card.qty === 2;
        case 'eq3':
          return card.qty === 3;
        case 'odd':
          return card.qty === 1 || card.qty === 3;
        case 'even':
          return card.qty === 2;
        case 'gte2':
          return card.qty >= 2;
        case 'lte2':
          return card.qty <= 2;
      }
    }
  }
}

export function sameAtom(a: Atom, b: Atom): boolean {
  return atomId(a) === atomId(b);
}
