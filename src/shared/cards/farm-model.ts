// What a line-up of cards is worth when farming one monster (ADR 0077), from
// the game code and checked against the live game:
//
// - Rare drops come from kills times drop rate. A character that kills in one
//   hit has all the kills there are, so neither damage nor multikill adds any.
// - The monster's main material is also multiplied by 1 + multikill / 100.
// - Away from the game both are multiplied by the AFK gains.
//
//   multikill = base + tier * (per tier + cards' per tier)
//
// The tier goes up by one each time the damage doubles. In World 7 that takes
// five times the damage, and both parts of the multikill are squeezed.

import type { AddedPart } from "./drop-rate-model";

/** What cards or a card set give to farming, in %. */
export type FarmBonuses = {
  dropAdded: number;
  dropMulti: number;
  multikill: number;
  afk: number;
  damageAdded: number;
  damageMulti: number;
};

export const NO_FARM_BONUSES: Readonly<FarmBonuses> = {
  dropAdded: 0,
  dropMulti: 0,
  multikill: 0,
  afk: 0,
  damageAdded: 0,
  damageMulti: 0,
};

/** A character on one map, as measured without the cards of a preset. */
export type FarmPart = {
  /** Added part of the AFK gains; null when no two presets told it. */
  readonly afkPart: number | null;
  /** Added part of damage; null when no two presets told it. */
  readonly damagePart: number | null;
  /** Multikill that does not depend on the tier, in %, as it counts. */
  readonly multikillBase: number;
  /** Before World 7 squeezes it, which it does with the cards' share in it. */
  readonly multikillPerTier: number;
  /** How many times the damage the next tier takes; 5 is World 7. */
  readonly tierStep: TierStep;
  /** The tier with these cards, and its damage as a part of the next tier's. */
  readonly tier: number;
  readonly towardsNext: number;
  readonly at: FarmBonuses;
  /** What the cards of each preset gave, by slot. */
  readonly presets: Readonly<Record<number, FarmBonuses>>;
};

/** One preset as the AFK info shows it. */
export type FarmReading = {
  readonly bonuses: FarmBonuses;
  readonly multikill: number;
  readonly tier: number;
  readonly damage: number;
  /** The damage this tier and the next one start at. */
  readonly tierStart: number;
  readonly nextTier: number;
  /** The two parts as the game has them; else they are worked out. */
  readonly parts?: { readonly base: number; readonly perTier: number } | null;
};

export type TierStep = 2 | 5;

/** The game's own bound, without the account's extra tiers. */
export const MAX_TIER = 49;

export const damageOf = (part: number, bonuses: FarmBonuses): number =>
  (part + bonuses.damageAdded / 100) * (1 + bonuses.damageMulti / 100);

/** Null for steps that are not known. The first tier starts one step early. */
export const tierStepOf = ({
  tier,
  tierStart,
  nextTier,
}: Pick<FarmReading, "tier" | "tierStart" | "nextTier">): TierStep | null => {
  const steps = nextTier / tierStart;
  const step = tier === 1 ? Math.sqrt(steps) : steps;
  return ([2, 5] as const).find((one) => Math.abs(step - one) < 0.05) ?? null;
};

/** World 7's squeeze (N.js, `MultiKill_perTier`): from each of these on, a
 *  part counts as `is`, and what is over it counts `over` times less. */
const SQUEEZE = [
  { from: 250, is: 98.14, over: 50 },
  { from: 200, is: 95.6, over: 20 },
  { from: 150, is: 90.6, over: 10 },
  { from: 100, is: 80.6, over: 5 },
  { from: 50, is: 47.3, over: 1.5 },
  { from: 20, is: 20, over: 1.1 },
] as const;

export const squeezed = (part: number): number => {
  const row = SQUEEZE.find(({ from }) => part >= from);
  return row ? row.is + (part - row.from) / row.over : part;
};

export const unsqueezed = (counts: number): number => {
  const row = SQUEEZE.find(({ is }) => counts >= is);
  return row ? row.from + (counts - row.is) * row.over : counts;
};

/**
 * The multikill's two parts. Two readings on different tiers tell them apart;
 * of one tier alone all of it counts as per tier, which is off by what the
 * base is worth on one tier.
 */
const multikillParts = (
  home: FarmReading,
  others: readonly FarmReading[],
  tierStep: TierStep
): Pick<FarmPart, "multikillBase" | "multikillPerTier"> => {
  if (home.parts) {
    const { base, perTier } = home.parts;
    return {
      multikillBase: base,
      multikillPerTier:
        (tierStep === 5 ? unsqueezed(perTier) : perTier) -
        home.bonuses.multikill,
    };
  }
  const withoutCards = (r: FarmReading) =>
    r.multikill - r.tier * r.bonuses.multikill;
  const all = [home, ...others];
  let best: { base: number; perTier: number; noise: number } | null = null;
  for (const a of all) {
    for (const b of all) {
      if (a.tier <= b.tier) {
        continue;
      }
      const perTier = (withoutCards(a) - withoutCards(b)) / (a.tier - b.tier);
      const base = withoutCards(a) - a.tier * perTier;
      // The cards' share is rounded on the screen, and that times the tier.
      const noise =
        (a.bonuses.multikill + b.bonuses.multikill) / (a.tier - b.tier);
      if (perTier > 0 && base >= 0 && noise < (best?.noise ?? Infinity)) {
        best = { base, perTier, noise };
      }
    }
  }
  return best
    ? { multikillBase: best.base, multikillPerTier: best.perTier }
    : { multikillBase: 0, multikillPerTier: withoutCards(home) / home.tier };
};

export const farmPartOf = (
  home: FarmReading,
  others: readonly FarmReading[],
  parts: { afk: AddedPart | null; damage: AddedPart | null },
  presets: FarmPart["presets"] = {},
  tierStep: TierStep = 2
): FarmPart => ({
  afkPart: parts.afk?.addedPart ?? null,
  damagePart: parts.damage?.addedPart ?? null,
  ...multikillParts(home, others, tierStep),
  tierStep,
  tier: home.tier,
  towardsNext: home.damage / home.nextTier,
  at: home.bonuses,
  presets,
});

/** The multikill tier with other cards; as it was when damage is not known. */
export const tierWith = (part: FarmPart, bonuses: FarmBonuses): number => {
  if (part.damagePart === null) {
    return part.tier;
  }
  const change =
    damageOf(part.damagePart, bonuses) / damageOf(part.damagePart, part.at);
  const steps = Math.log2(part.towardsNext * change) / Math.log2(part.tierStep);
  const tier = part.tier + 1 + Math.floor(steps);
  return Math.max(1, Math.min(Math.max(MAX_TIER, part.tier), tier));
};

export const multikillWith = (part: FarmPart, bonuses: FarmBonuses): number =>
  part.multikillBase +
  tierWith(part, bonuses) *
    (part.tierStep === 5 ? squeezed : Number)(
      part.multikillPerTier + bonuses.multikill
    );
