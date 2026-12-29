// What a card line-up means for the Emperor (ADR 0078): its loot per kill, how
// long the fights take, and how far it can push.

import {
  bonusesOf,
  dropsOf,
  type FarmMeasure,
  missingFor,
  roundWith,
} from "./farm-goals";
import { damageOf } from "./farm-model";
import type { CardInventory } from "./inventory";
import { type CardGoalId, pickFor } from "./pick-cards";

/** Each kill multiplies the Emperor's HP by this (N.js, `Boss6HP`). */
export const HP_PER_LEVEL = 1.52;

const EMPEROR_GOALS = [
  "drop-rate",
  "boss-loot-hour",
  "boss-damage",
] as const satisfies readonly CardGoalId[];

export type EmperorLineUp = {
  readonly goal: (typeof EMPEROR_GOALS)[number];
  /** Of what the drop rate cards get; tries are limited, so this is what all
   *  tries together get too. */
  readonly loot: number;
  readonly damage: number;
  /** Null before a fight was timed. */
  readonly fightSeconds: number | null;
  readonly allTriesSeconds: number | null;
  /** Emperor levels it gets further than the drop rate cards, for fights of
   *  the same length. */
  readonly levels: number;
};

/** Null when damage was not measured; a line-up that needs more is left out. */
export const planEmperor = (
  inventory: CardInventory,
  measure: FarmMeasure | null,
  tries: number
): EmperorLineUp[] | null => {
  if (!measure?.farm || missingFor("boss-damage", measure) !== null) {
    return null;
  }
  const { addedPart, farm, fight } = measure;
  const lineUps = EMPEROR_GOALS.flatMap((goal) => {
    const pick = pickFor(goal, inventory, [], measure);
    return pick ? [{ goal, bonuses: bonusesOf(pick.cards, pick.set) }] : [];
  });
  const base = lineUps[0]?.bonuses;
  if (!base) {
    return null;
  }
  return lineUps.map(({ goal, bonuses }) => {
    const damage =
      damageOf(farm.damagePart!, bonuses) / damageOf(farm.damagePart!, base);
    const round = roundWith({ farm, fight }, bonuses);
    return {
      goal,
      loot: dropsOf(addedPart, bonuses) / dropsOf(addedPart, base),
      damage,
      fightSeconds: round?.fight ?? null,
      allTriesSeconds: round && round.round * tries,
      levels: Math.log(damage) / Math.log(HP_PER_LEVEL),
    };
  });
};
