// The best owned cards for one stat. Cheap enough for any thread: a goal has
// at most a dozen cards, and no line-up is searched for.

import { CARD_SETS, CARDS, type CardInfo, cardNamed } from "./catalogue";
import {
  FARM_GOALS,
  type FarmGoalId,
  type FarmMeasure,
  isFarmGoal,
  pickFarmCards,
} from "./farm-goals";
import type { CardInventory } from "./inventory";

type Goal = {
  readonly label: string;
  /** Bonuses that are added up. */
  readonly added: string;
  /** Bonuses that add up apart and then multiply the stat. */
  readonly multi?: string;
  /** Card sets that give the added bonus, with the image of each set's row. */
  readonly sets: Readonly<Record<string, string>>;
  /**
   * The stat's added part without any card, `1 + sum / 100`. It only weighs
   * `multi` against `added`, and is a guess, for when none was measured.
   */
  readonly addedPart?: number;
};

export const CARD_GOALS = {
  "drop-rate": {
    label: "drop rate",
    added: "+{%_Total_Drop_Rate",
    multi: "+{%_Drop_Rate_Multi",
    sets: {
      "{%_Drop_Rate": "ui/codex/cards/cards_set_events",
      "{%_Dmg,_Drop,_and_EXP": "ui/codex/cards/cards_set_bosses",
    },
    addedPart: 15,
  },
  multikill: {
    label: "multikill per tier",
    added: "+{%_Multikill_per_tier",
    sets: { "{%_Multikill_Per_Tier": "ui/codex/cards/cards_set_spirited" },
  },
  money: {
    label: "money from monsters",
    added: "+{%_Money_from_Monsters",
    sets: {},
  },
  crystals: {
    label: "crystal mob spawn chance",
    added: "+{%_Crystal_Mob_Spawn_Chance",
    sets: {},
  },
} as const satisfies Record<string, Goal>;

type StatGoalId = keyof typeof CARD_GOALS;
export type CardGoalId = StatGoalId | FarmGoalId;

export const goalLabel = (goal: CardGoalId): string =>
  isFarmGoal(goal) ? FARM_GOALS[goal].label : CARD_GOALS[goal].label;

export const ALL_GOALS: readonly CardGoalId[] = [
  ...(Object.keys(CARD_GOALS) as StatGoalId[]),
  ...(Object.keys(FARM_GOALS) as FarmGoalId[]),
];

export const isCardGoal = (value: unknown): value is CardGoalId =>
  (typeof value === "string" && Object.hasOwn(CARD_GOALS, value)) ||
  isFarmGoal(value);

export type PickedCard = {
  readonly card: CardInfo;
  readonly level: number;
  /** What it adds to the goal, in %; null for a card that only fills a slot. */
  readonly gives: {
    readonly percent: number;
    readonly isMulti: boolean;
    /** What it gives, for a goal with several stats. */
    readonly words?: string;
  } | null;
};

export type CardPick = {
  /** In the order they are equipped. */
  readonly cards: readonly PickedCard[];
  readonly set: {
    readonly image: string;
    readonly percent: number;
    readonly words?: string;
  } | null;
  /** What it farms, as a factor of what no cards and no set do. */
  readonly gain?: number;
};

const ALL_SLOTS = 8;

const sumOf = (cards: readonly { percent: number }[]): number =>
  cards.reduce((sum, { percent }) => sum + percent, 0);

const bestSet = (goal: Goal, inventory: CardInventory): CardPick["set"] => {
  let best: CardPick["set"] = null;
  for (const { bonus, page, perLevel } of CARD_SETS) {
    const image = goal.sets[bonus];
    const percent = (inventory.setLevels[page] ?? 0) * perLevel;
    if (image && percent > (best?.percent ?? 0)) {
      best = { image, percent };
    }
  }
  return best;
};

/** The fillers behind the goal's cards, and the order for the Lab chips. */
const lineUp = (
  ranked: readonly PickedCard[],
  slots: number,
  fillers: readonly string[],
  inventory: CardInventory
): PickedCard[] => {
  const taken = new Set(ranked.map(({ card }) => card.name));
  const filling = fillers
    .filter((name) => !taken.has(name))
    .map(cardNamed)
    .filter(({ id }) => inventory.levels[id])
    .slice(0, slots - ranked.length)
    .map((card): PickedCard => ({
      card,
      level: inventory.levels[card.id]!,
      gives: null,
    }));

  // Lab chips double the first and the eighth slot, so with all eight filled
  // the second best goes last. Without the chips the order changes nothing.
  const [first, second, ...rest] = [...ranked, ...filling];
  const isFull = rest.length === ALL_SLOTS - 2;
  const cards = [first, ...(isFull ? [...rest, second] : [second, ...rest])];
  return cards.filter((card) => card !== undefined);
};

/**
 * The best line-up for any goal; null for one that needs a measurement of the
 * farming (card-measure-drop-rate.ts) and has none.
 */
export const pickFor = (
  goal: CardGoalId,
  inventory: CardInventory,
  fillers: readonly string[] = [],
  measure: FarmMeasure | null = null
): CardPick | null => {
  if (!isFarmGoal(goal)) {
    const part = goal === "drop-rate" ? measure?.addedPart : null;
    return pickCards(goal, inventory, fillers, part);
  }
  const slots = inventory.slots ?? ALL_SLOTS;
  const pick = pickFarmCards(goal, inventory, slots, measure);
  if (pick === null) {
    return null;
  }
  const ranked = pick.cards.map(({ card, level, percent, words }) => ({
    card,
    level,
    gives: { percent, isMulti: false, words },
  }));
  return {
    cards: lineUp(ranked, slots, fillers, inventory),
    set: pick.set,
    gain: pick.gain,
  };
};

/**
 * `fillers` are the names of cards for the slots the goal has no card for;
 * those not collected are left out. `measuredPart` is the added part as read
 * from the game (drop-rate-model.ts), for a goal with an `addedPart`; the card
 * set that was on is in it already.
 */
export const pickCards = (
  goalId: StatGoalId,
  inventory: CardInventory,
  fillers: readonly string[] = [],
  measuredPart: number | null = null
): CardPick => {
  const goal: Goal = CARD_GOALS[goalId];
  const slots = inventory.slots ?? ALL_SLOTS;
  const set = bestSet(goal, inventory);

  const owned = (bonus: string | undefined) =>
    CARDS.filter((card) => card.bonus === bonus && inventory.levels[card.id])
      .map((card) => {
        const level = inventory.levels[card.id]!;
        return {
          card,
          level,
          percent: level * card.perLevel * inventory.activeFactor,
        };
      })
      .sort((a, b) => b.percent - a.percent);
  const added = owned(goal.added);
  const multi = owned(goal.multi);

  const addedPart =
    measuredPart ?? (goal.addedPart ?? 1) + (set?.percent ?? 0) / 100;
  const statOf = (a: typeof added, m: typeof multi) =>
    (addedPart + sumOf(a) / 100) * (1 + sumOf(m) / 100);

  // Within a kind the larger is always better, so only the split is open.
  let best = { a: added.slice(0, slots), m: multi.slice(0, 0) };
  for (let count = 1; count <= Math.min(slots, multi.length); count++) {
    const split = {
      a: added.slice(0, slots - count),
      m: multi.slice(0, count),
    };
    if (statOf(split.a, split.m) > statOf(best.a, best.m)) {
      best = split;
    }
  }

  const { a, m } = best;
  const all = statOf(a, m);
  const ranked = [
    ...a.map((one) => ({
      ...one,
      isMulti: false,
      worth:
        all -
        statOf(
          a.filter((other) => other !== one),
          m
        ),
    })),
    ...m.map((one) => ({
      ...one,
      isMulti: true,
      worth:
        all -
        statOf(
          a,
          m.filter((other) => other !== one)
        ),
    })),
  ]
    .sort((x, y) => y.worth - x.worth)
    .map(({ card, level, percent, isMulti }): PickedCard => ({
      card,
      level,
      gives: { percent, isMulti },
    }));

  return { cards: lineUp(ranked, slots, fillers, inventory), set };
};
