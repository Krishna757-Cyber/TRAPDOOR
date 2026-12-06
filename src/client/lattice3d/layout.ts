import { ALL_CARDS, cardOf, type CardId } from '../../shared';

export const LATTICE_SPACING = 1.4;

export type Vec3Tuple = readonly [number, number, number];

export function nodePosition(cardId: CardId): Vec3Tuple {
  const card = cardOf(cardId);
  return [
    (card.shapeIndex - 1.5) * LATTICE_SPACING,
    (card.colourIndex - 1.5) * LATTICE_SPACING,
    (card.qty - 2) * LATTICE_SPACING,
  ];
}

export const ALL_NODE_POSITIONS: readonly Vec3Tuple[] = ALL_CARDS.map((c) =>
  nodePosition(c.id)
);

export function areLatticeNeighbors(a: CardId, b: CardId): boolean {
  const ca = cardOf(a);
  const cb = cardOf(b);
  const ds = Math.abs(ca.shapeIndex - cb.shapeIndex);
  const dc = Math.abs(ca.colourIndex - cb.colourIndex);
  const dq = Math.abs(ca.qty - cb.qty);
  return ds + dc + dq === 1;
}

export function latticeNeighbors(cardId: CardId): CardId[] {
  const result: CardId[] = [];
  for (let id = 0; id < 48; id++) {
    if (areLatticeNeighbors(cardId, id)) {
      result.push(id);
    }
  }
  return result;
}

export function buildGridEdgePositions(): Float32Array {
  const coords: number[] = [];
  for (let i = 0; i < 48; i++) {
    for (let j = i + 1; j < 48; j++) {
      if (areLatticeNeighbors(i, j)) {
        const [x1, y1, z1] = ALL_NODE_POSITIONS[i]!;
        const [x2, y2, z2] = ALL_NODE_POSITIONS[j]!;
        coords.push(x1, y1, z1, x2, y2, z2);
      }
    }
  }
  return new Float32Array(coords);
}
