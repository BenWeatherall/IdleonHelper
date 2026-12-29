// The best owned cards for farming one monster, where several stats multiply
// each other. Every split of the slots over the kinds of cards is tried: at
// most a few thousand, each a handful of sums, so it is cheap for any thread.

import { CARD_SETS, CARDS, type CardInfo } from "./catalogue";
import {
  damageOf,
  type FarmBonuses,
  type FarmPart,
  multikillWith,
  NO_FARM_BONUSES,
} from "./farm-model";
import type { CardInventory } from "./inventory";

type FarmGoal = {
  readonly label: string;
  readonly isMaterial: boolean;
  readonly isAway: boolean;
  /** For the Emperor (ADR 0078): what a kill drops per hour, or damage alone. */
  readonly boss?: "loot-per-hour" | "damage";
};

export const FARM_GOALS = {
  "farm-material": {
    label: "main material, playing",
    isMaterial: true,
    isAway: false,
  },
  "farm-material-away": {
    label: "main material, away",
    isMaterial: true,
    isAway: true,
  },
  "farm-rare-away": {
    label: "rare drops, away",
    isMaterial: false,
    isAway: true,
  },
  "boss-loot-hour": {
    label: "emperor drops per hour",
    isMaterial: false,
    isAway: false,
    boss: "loot-per-hour",
  },
  "boss-damage": {
    label: "boss damage",
    isMaterial: false,
    isAway: false,
    boss: "damage",
  },
} as const satisfies Record<string, FarmGoal>;

export type FarmGoalId = keyof typeof FARM_GOALS;

export const isFarmGoal = (value: unknown): value is FarmGoalId =>
  typeof value === "string" && Object.hasOwn(FARM_GOALS, value);

type Kind = keyof FarmBonuses;

const CARD_KINDS: readonly { bonus: string; kind: Kind; words: string }[] = [
  { bonus: "+{%_Total_Drop_Rate", kind: "dropAdded", words: "drop rate" },
  { bonus: "+{%_Drop_Rate_Multi", kind: "dropMulti", words: "drop rate multi" },
  {
    bonus: "+{%_Multikill_per_tier",
    kind: "multikill",
    words: "multikill per tier",
  },
  { bonus: "+{%_Fighting_AFK_gain_rate", kind: "afk", words: "AFK gains" },
  { bonus: "+{%_Total_Damage", kind: "damageAdded", words: "damage" },
  {
    bonus: "+{%_Total_Damage_Multi",
    kind: "damageMulti",
    words: "damage multi",
  },
];

const SETS: Readonly<
  Record<string, { image: string; kinds: readonly Kind[]; words: string }>
> = {
  "{%_Drop_Rate": {
    image: "ui/codex/cards/cards_set_events",
    kinds: ["dropAdded"],
    words: "drop rate",
  },
  "{%_Dmg,_Drop,_and_EXP": {
    image: "ui/codex/cards/cards_set_bosses",
    kinds: ["dropAdded", "damageAdded"],
    words: "damage and drop rate",
  },
  "{%_Multikill_Per_Tier": {
    image: "ui/codex/cards/cards_set_spirited",
    kinds: ["multikill"],
    words: "multikill per tier",
  },
  "{%_Fight_AFK_Gain_Rate": {
    image: "ui/codex/cards/cards_set_smolderin",
    kinds: ["afk"],
    words: "AFK gains",
  },
};

/** What cards and a card set give together, in %. */
export const bonusesOf = (
  cards: readonly { card: CardInfo; gives: { percent: number } | null }[],
  set: { image: string; percent: number } | null
): FarmBonuses => {
  const sum = { ...NO_FARM_BONUSES };
  for (const { card, gives } of cards) {
    const kind = CARD_KINDS.find(({ bonus }) => bonus === card.bonus)?.kind;
    if (kind) {
      sum[kind] += gives?.percent ?? 0;
    }
  }
  const kinds = Object.values(SETS).find(({ image }) => image === set?.image);
  for (const kind of kinds?.kinds ?? []) {
    sum[kind] += set!.percent;
  }
  return sum;
};

/** What a Run measured, for the goals that need it. */
export type FarmMeasure = {
  /** Added part of drop rate. */
  readonly addedPart: number;
  readonly farm: FarmPart | null;
  /** The last Emperor fights; a goal without a fight does not need it. */
  readonly fight?: BossFight | null;
};

/** How long an Emperor fight took, on average (w6-boss-farmer.ts). */
export type BossFight = {
  /** The card preset it was fought with. */
  readonly slot: number;
  readonly fightSeconds: number;
  /** One fight with everything around it: the banner, the way in and out. */
  readonly roundSeconds: number;
};

type Measured = {
  addedPart: number;
  farm: FarmPart;
  fight?: BossFight | null;
};

export type FarmCard = {
  readonly card: CardInfo;
  readonly level: number;
  readonly kind: Kind;
  readonly percent: number;
  readonly words: string;
};

export type FarmPick = {
  readonly cards: readonly FarmCard[];
  readonly set: {
    readonly image: string;
    readonly percent: number;
    readonly words: string;
  } | null;
  /** What it farms, as a factor of what no cards and no set do. */
  readonly gain: number;
};

/** What a goal still needs measured, as words for the player; null for none. */
export const missingFor = (
  goalId: FarmGoalId,
  measure: FarmMeasure | null
): string | null => {
  const { boss }: FarmGoal = FARM_GOALS[goalId];
  if (!measure?.farm) {
    return boss
      ? "measure your farming first, on a map you kill in one hit"
      : "measure your farming first, on the map you farm";
  }
  if (boss && measure.farm.damagePart === null) {
    return "measure again with two presets that differ in damage cards";
  }
  if (boss !== "loot-per-hour") {
    return null;
  }
  if (!measure.fight) {
    return "let the emperor farmer fight once with a card preset first, to time it";
  }
  return measure.farm.presets[measure.fight.slot] === undefined
    ? "measure again: the preset of the last emperor fight was not measured"
    : null;
};

/**
 * Seconds of one Emperor fight and of the round around it. The Emperor's HP
 * is far above one hit, so the fight is as much shorter as damage is higher.
 * Null when the fight or the damage is not known.
 */
export const roundWith = (
  { farm, fight }: Pick<Measured, "farm" | "fight">,
  bonuses: FarmBonuses
): { fight: number; round: number } | null => {
  const fought = fight ? farm.presets[fight.slot] : undefined;
  if (!(fight && fought) || farm.damagePart === null) {
    return null;
  }
  const seconds =
    (fight.fightSeconds * damageOf(farm.damagePart, fought)) /
    damageOf(farm.damagePart, bonuses);
  return {
    fight: seconds,
    round: fight.roundSeconds - fight.fightSeconds + seconds,
  };
};

/** Drop rate without the factors no card changes. */
export const dropsOf = (addedPart: number, bonuses: FarmBonuses): number =>
  (addedPart + bonuses.dropAdded / 100) * (1 + bonuses.dropMulti / 100);

/** What a line-up farms; only the ratio of two of them means something. */
export const farmScore = (
  goalId: FarmGoalId,
  measured: Measured,
  bonuses: FarmBonuses
): number => {
  const goal: FarmGoal = FARM_GOALS[goalId];
  const { addedPart, farm } = measured;
  if (goal.boss === "damage") {
    return damageOf(farm.damagePart ?? 1, bonuses);
  }
  const drops = dropsOf(addedPart, bonuses);
  if (goal.boss) {
    return drops / (roundWith(measured, bonuses)?.round ?? 1);
  }
  const material = goal.isMaterial ? 1 + multikillWith(farm, bonuses) / 100 : 1;
  const away =
    goal.isAway && farm.afkPart !== null ? farm.afkPart + bonuses.afk / 100 : 1;
  return drops * material * away;
};

/** Null without a measurement of the farming, or with no card for it. */
export const pickFarmCards = (
  goalId: FarmGoalId,
  inventory: CardInventory,
  slots: number,
  measure: FarmMeasure | null
): FarmPick | null => {
  if (!measure?.farm || missingFor(goalId, measure) !== null) {
    return null;
  }
  const measured: Measured = { ...measure, farm: measure.farm };
  const { isMaterial, isAway, boss }: FarmGoal = FARM_GOALS[goalId];
  const isOfUse = (kind: Kind): boolean => {
    if (kind === "dropAdded" || kind === "dropMulti") {
      return boss !== "damage";
    }
    if (boss && (kind === "damageAdded" || kind === "damageMulti")) {
      return true;
    }
    return kind === "afk"
      ? isAway && measured.farm.afkPart !== null
      : isMaterial;
  };

  const kinds = CARD_KINDS.filter(({ kind }) => isOfUse(kind)).map(
    ({ bonus, kind, words }) =>
      CARDS.filter(
        (card) =>
          card.bonus === bonus && inventory.levels[card.id] !== undefined
      )
        .map((card): FarmCard => {
          const level = inventory.levels[card.id]!;
          const percent = level * card.perLevel * inventory.activeFactor;
          return { card, level, kind, percent, words };
        })
        .sort((a, b) => b.percent - a.percent)
  );
  const sets = CARD_SETS.flatMap(({ bonus, page, perLevel }) => {
    const set = SETS[bonus];
    const percent = (inventory.setLevels[page] ?? 0) * perLevel;
    return set && percent > 0 && set.kinds.some(isOfUse)
      ? [{ ...set, percent }]
      : [];
  });

  type Best = {
    cards: FarmCard[];
    set: (typeof sets)[number] | null;
    score: number;
  };
  let best: Best = {
    cards: [],
    set: null,
    score: farmScore(goalId, measured, NO_FARM_BONUSES),
  };
  const none = best.score;
  const tryLineUp = (cards: FarmCard[], bonuses: FarmBonuses) => {
    for (const set of [null, ...sets]) {
      const all = { ...bonuses };
      for (const kind of set?.kinds ?? []) {
        all[kind] += set!.percent;
      }
      const score = farmScore(goalId, measured, all);
      if (score > best.score) {
        best = { cards, set, score };
      }
    }
  };
  // Within a kind the larger is always better, so only the split is open.
  const split = (at: number, cards: FarmCard[], bonuses: FarmBonuses): void => {
    const kind = kinds[at];
    if (kind === undefined) {
      tryLineUp(cards, bonuses);
      return;
    }
    split(at + 1, cards, bonuses);
    const taken = [...cards];
    const sum = { ...bonuses };
    for (const card of kind.slice(0, slots - cards.length)) {
      taken.push(card);
      sum[card.kind] += card.percent;
      split(at + 1, [...taken], { ...sum });
    }
  };
  split(0, [], NO_FARM_BONUSES);

  const sumOf = (cards: readonly FarmCard[]): FarmBonuses => {
    const sum = { ...NO_FARM_BONUSES };
    for (const { kind, percent } of cards) {
      sum[kind] += percent;
    }
    for (const kind of best.set?.kinds ?? []) {
      sum[kind] += best.set!.percent;
    }
    return sum;
  };
  const { cards, set, score } = best;
  if (cards.length === 0) {
    return null;
  }
  // The one that is missed the most first.
  const ranked = cards
    .map((card) => ({
      card,
      without: farmScore(
        goalId,
        measured,
        sumOf(cards.filter((other) => other !== card))
      ),
    }))
    .sort((a, b) => a.without - b.without)
    .map(({ card }) => card);
  return {
    cards: ranked,
    set: set && { image: set.image, percent: set.percent, words: set.words },
    gain: score / none,
  };
};
