// The game's cards and card sets (docs/game-data/cards.md).

import { cardImageOf, cardNameOf } from "./card-names";
import { CARD_ROWS, CARD_SET_ROWS } from "./catalogue-rows";

export type CardInfo = {
  /** The game's own id for the monster; the Save counts cards by it. */
  readonly id: string;
  /** As shown: `Mister Brightside`. */
  readonly title: string;
  /** As presets name it: `mister-brightside-card`. */
  readonly name: string;
  readonly image: string;
  /** The category it is listed in, from the top; also its card set. */
  readonly page: number;
  /** The x of its picture in the list, 8 to a row. */
  readonly listX: number;
  /** How rare it is: its levels take so many times more cards. */
  readonly base: number;
  /** The game's text of its bonus: `+{%_Total_Drop_Rate`. */
  readonly bonus: string;
  readonly perLevel: number;
  /** Works without being equipped. */
  readonly isPassive: boolean;
};

export type CardSetInfo = {
  readonly page: number;
  readonly bonus: string;
  readonly perLevel: number;
};

const FIRST_X = 418;
const COLUMN_PX = 31;

const fieldsOf = (rows: string): string[][] =>
  rows.split("\n").map((row) => row.split("|"));

export const CARDS: readonly CardInfo[] = fieldsOf(CARD_ROWS).map(
  ([page, place, id, title, base, bonus, perLevel]) => ({
    id: id!,
    title: title!,
    name: cardNameOf(title!),
    image: cardImageOf(title!),
    page: Number(page),
    listX: FIRST_X + (Number(place) % 8) * COLUMN_PX,
    base: Number(base),
    bonus: bonus!,
    perLevel: Number(perLevel),
    isPassive: bonus!.includes("(Passive)"),
  })
);

export const CARD_SETS: readonly CardSetInfo[] = fieldsOf(CARD_SET_ROWS).map(
  ([page, bonus, perLevel]) => ({
    page: Number(page),
    bonus: bonus!,
    perLevel: Number(perLevel),
  })
);

const BY_NAME = new Map(CARDS.map((card) => [card.name, card]));

export const cardNamed = (name: string): CardInfo => {
  const card = BY_NAME.get(name);
  if (!card) {
    throw new Error(`Card "${name}" is not in the catalogue`);
  }
  return card;
};
