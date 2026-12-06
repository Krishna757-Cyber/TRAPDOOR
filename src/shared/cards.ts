export const SHAPES = ['circle', 'triangle', 'square', 'star'] as const;
export const COLOURS = ['red', 'blue', 'yellow', 'green'] as const;
export const QTYS = [1, 2, 3] as const;

export type Shape = (typeof SHAPES)[number];
export type Colour = (typeof COLOURS)[number];
export type Qty = (typeof QTYS)[number];
export type CardId = number;

export type Card = {
  readonly id: CardId;
  readonly shape: Shape;
  readonly colour: Colour;
  readonly qty: Qty;
  readonly shapeIndex: number;
  readonly colourIndex: number;
};

export function idOf(shape: Shape, colour: Colour, qty: Qty): CardId {
  const shapeIndex = SHAPES.indexOf(shape);
  const colourIndex = COLOURS.indexOf(colour);
  if (shapeIndex < 0 || colourIndex < 0) {
    throw new RangeError(`Invalid card attributes: ${shape}, ${colour}, ${qty}`);
  }
  return shapeIndex * 12 + colourIndex * 3 + (qty - 1);
}

export function cardOf(id: CardId): Card {
  if (!Number.isInteger(id) || id < 0 || id > 47) {
    throw new RangeError(`CardId must be an integer in 0..47, received ${id}`);
  }
  const shapeIndex = Math.floor(id / 12);
  const colourIndex = Math.floor((id % 12) / 3);
  const qty = ((id % 3) + 1) as Qty;
  const shape = SHAPES[shapeIndex];
  const colour = COLOURS[colourIndex];
  if (!shape || !colour) {
    throw new RangeError(`Invalid CardId ${id}`);
  }
  return { id, shape, colour, qty, shapeIndex, colourIndex };
}

export const ALL_CARDS: readonly Card[] = Array.from({ length: 48 }, (_, id) =>
  cardOf(id)
);

const QTY_WORDS: Record<Qty, string> = {
  1: 'one',
  2: 'two',
  3: 'three',
};

const SHAPE_PLURALS: Record<Shape, string> = {
  circle: 'circles',
  triangle: 'triangles',
  square: 'squares',
  star: 'stars',
};

export function cardName(id: CardId): string {
  const card = cardOf(id);
  const shapeWord = card.qty === 1 ? card.shape : SHAPE_PLURALS[card.shape];
  return `${QTY_WORDS[card.qty]} ${card.colour} ${shapeWord}`;
}

export function attributeDifferenceCount(a: CardId, b: CardId): number {
  const ca = cardOf(a);
  const cb = cardOf(b);
  let diff = 0;
  if (ca.shape !== cb.shape) diff++;
  if (ca.colour !== cb.colour) diff++;
  if (ca.qty !== cb.qty) diff++;
  return diff;
}
