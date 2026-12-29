// Drop rate as the game works it out (N.js, `TotalStats("Drop_Rarity")`):
//
//   shown = rest * (addedPart + cards' added / 100) * (1 + cards' multi / 100)
//
// `addedPart` is 1 + every other added bonus / 100, and `rest` every other
// factor. Two line-ups that differ in their added bonuses give both. Not so
// under 5x, where a Lab chip can lift the added part up to 5.

/** A shown number stands for every number it is rounded from. */
export type Shown = { readonly low: number; readonly high: number };

/** AFK gains and damage have the same shape, each with its own bonuses. */
export type StatReading = {
  /** The stat, such as the drop rate as a factor. */
  readonly stat: Shown;
  /** What the equipped cards add, in %. */
  readonly added: Shown;
  /** What their multi bonuses add up to, in %. */
  readonly multi: Shown;
};

export type AddedPart = {
  /** The added part without any card; the card set that was on is in it. */
  readonly addedPart: number;
  readonly low: number;
  /** Infinity when the readings are too close to bound it. */
  readonly high: number;
};

const middleOf = ({ low, high }: Shown): number => (low + high) / 2;

/** The drop rate the player's stats show: rounded to 0.01 up to 999, and
 *  rounded down to a whole number above. */
export const shownDropRate = (text: string): Shown | null => {
  const digits = text.match(/^(\d+(?:\.\d\d?)?)x$/)?.[1];
  if (digits === undefined) {
    return null;
  }
  const value = Number(digits);
  return digits.includes(".")
    ? { low: value - 0.005, high: value + 0.005 }
    : { low: value, high: value + 1 };
};

/** A total the Cards screen shows: rounded down, to 0.1 under 100. */
export const shownBonus = (digits: string): Shown => {
  const value = Number(digits);
  return { low: value, high: value + (value < 100 ? 0.1 : 1) };
};

export const NO_BONUS: Shown = { low: 0, high: 0 };

/** Null when a and b make the drop rate grow by nothing the numbers show. */
const partOf = (
  a: { stat: number; added: number; multi: number },
  b: { stat: number; added: number; multi: number }
): number | null => {
  const ratio = b.stat / (1 + b.multi / 100) / (a.stat / (1 + a.multi / 100));
  return ratio > 1
    ? (b.added / 100 - (ratio * a.added) / 100) / (ratio - 1)
    : null;
};

/**
 * The added part from two readings with different cards, in any order; null
 * when they do not tell it. The bounds hold for every number the shown ones
 * can stand for.
 */
export const solveAddedPart = (
  one: StatReading,
  other: StatReading
): AddedPart | null => {
  const [less, more] =
    middleOf(one.added) <= middleOf(other.added) ? [one, other] : [other, one];
  const middle = partOf(
    {
      stat: middleOf(less.stat),
      added: middleOf(less.added),
      multi: middleOf(less.multi),
    },
    {
      stat: middleOf(more.stat),
      added: middleOf(more.added),
      multi: middleOf(more.multi),
    }
  );
  if (middle === null) {
    return null;
  }
  // A larger growth means a smaller part, and so does a smaller difference in
  // what is added.
  const low = partOf(
    {
      stat: less.stat.low,
      added: less.added.high,
      multi: less.multi.high,
    },
    {
      stat: more.stat.high,
      added: more.added.low,
      multi: more.multi.low,
    }
  );
  const high = partOf(
    {
      stat: less.stat.high,
      added: less.added.low,
      multi: less.multi.low,
    },
    {
      stat: more.stat.low,
      added: more.added.high,
      multi: more.multi.high,
    }
  );
  if (low === null || low <= 0) {
    return null;
  }
  return { addedPart: middle, low, high: high ?? Number.POSITIVE_INFINITY };
};

/** Whether the bounds are close enough to choose cards by. */
export const isClose = ({ low, high }: AddedPart): boolean => high <= low * 1.5;
