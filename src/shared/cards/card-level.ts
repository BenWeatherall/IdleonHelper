// The game's own rules for card levels (docs/game-data/cards.md#card-level).

import type { CardInfo } from "./catalogue";

/** The one card whose levels do not follow the common rule. */
const ODD_CARD = "Boss3B";

/** How many cards a level step is over; `step` 0 leads to level 2. */
const neededFor = ({ id, base }: CardInfo, step: number): number =>
  id === ODD_CARD
    ? 1.5 * (step + 1 + Math.floor(step / 3)) ** 2
    : base *
      (step +
        1 +
        Math.floor(step / 3) +
        16 * Math.floor(step / 4) +
        100 * Math.floor(step / 5)) **
        2;

/** `starSteps` is 4, and one more for each of the 5 and 6 star unlocks. */
export const cardLevel = (
  card: CardInfo,
  count: number,
  starSteps: number
): number => {
  let level = count > 0 ? 1 : 0;
  for (let step = 0; step < starSteps; step++) {
    if (count > neededFor(card, step)) {
      level = step + 2;
    }
  }
  return level;
};
