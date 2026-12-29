import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import { CARD_SETS, CARDS } from "./catalogue";
import { type FarmMeasure, farmScore, pickFarmCards } from "./farm-goals";
import {
  type FarmPart,
  type FarmReading,
  farmPartOf,
  multikillWith,
  NO_FARM_BONUSES,
  squeezed,
  tierStepOf,
  tierWith,
  unsqueezed,
} from "./farm-model";
import type { CardInventory } from "./inventory";

const ASSETS = path.resolve(import.meta.dir, "../../../resources/assets");

/** The owner's presets on 2026-12-25, as the live game showed them. */
const DAMAGE_CARDS = {
  ...NO_FARM_BONUSES,
  damageAdded: 284,
  damageMulti: 71.75,
};
const NO_CARDS: FarmReading = {
  bonuses: NO_FARM_BONUSES,
  multikill: 41_771,
  tier: 38,
  damage: 2.95,
  tierStart: 2.75,
  nextTier: 5.5,
};
const HOME: FarmReading = {
  bonuses: DAMAGE_CARDS,
  multikill: 42_845,
  tier: 39,
  damage: 6.25,
  tierStart: 5.5,
  nextTier: 11,
};
const part = (addedPart: number) => ({ addedPart, low: 0, high: 0 });
const FARM: FarmPart = farmPartOf(HOME, [NO_CARDS], {
  afk: part(11.77),
  damage: part(12.15),
});
const MEASURE: FarmMeasure = { addedPart: 83.55, farm: FARM };

const inventory = (
  levels: Record<string, number>,
  more: Partial<CardInventory> = {}
): CardInventory => ({
  levels,
  setLevels: CARD_SETS.map(() => 0),
  slots: 8,
  activeFactor: 1.75,
  ...more,
});

describe("the farm model", () => {
  test("tells what the AFK info showed with cards it was not made from", () => {
    // 1.5 x 6 + 2 x 6 + 3 x 6 + 20 x 2, times 1.75.
    const cards = { ...NO_FARM_BONUSES, multikill: 138.25 };
    expect(tierWith(FARM, cards)).toBe(38);
    expect(Math.floor(multikillWith(FARM, cards))).toBe(47_024);
    expect(multikillWith(FARM, NO_FARM_BONUSES)).toBeCloseTo(41_771, 5);
  });

  test("damage counts only once it reaches the next tier", () => {
    const more = (damageMulti: number) =>
      tierWith(FARM, { ...DAMAGE_CARDS, damageMulti });
    expect(more(71.75)).toBe(39);
    // 11 / 6.25 = 1.76 times the damage.
    expect(more(71.75 + 1.7175 * 75)).toBe(39);
    expect(more(71.75 + 1.7175 * 77)).toBe(40);
  });

  test("without the damage part the tier stays", () => {
    const { damagePart: _, ...rest } = FARM;
    const farm = { ...rest, damagePart: null };
    expect(tierWith(farm, NO_FARM_BONUSES)).toBe(39);
  });

  test("one tier alone counts all of it as per tier", () => {
    const farm = farmPartOf(NO_CARDS, [], { afk: null, damage: null });
    expect(farm.multikillBase).toBe(0);
    expect(farm.multikillPerTier).toBeCloseTo(41_771 / 38, 6);
  });

  test("the tiers of World 7 are told apart, the first one too", () => {
    const step = (tier: number, nextTier: number) =>
      tierStepOf({ tier, tierStart: 1, nextTier });
    expect([step(9, 2), step(9, 5), step(1, 4), step(1, 25)]).toEqual([
      2, 5, 2, 5,
    ]);
    expect(step(9, 4)).toBeNull();
  });
});

/** The owner's presets on map 301 on 2026-12-29, by the game's own state. */
describe("World 7", () => {
  const PARTS = {
    base: 112.048_234_567_078_81,
    perTier: 112.937_575_302_535_72,
  };
  const TIER = { tier: 15, tierStart: 2.136_23, nextTier: 10.681_15 };
  const DROPS_ON: FarmReading = {
    bonuses: NO_FARM_BONUSES,
    multikill: 1806,
    damage: 3.462_06,
    ...TIER,
    parts: PARTS,
  };
  const farm = farmPartOf(
    DROPS_ON,
    [],
    { afk: part(12.5), damage: part(13) },
    {},
    5
  );

  test("tells what the AFK info showed with other cards", () => {
    const mk = (bonuses: object) =>
      Math.floor(multikillWith(farm, { ...NO_FARM_BONUSES, ...bonuses }));
    expect(mk({})).toBe(1806);
    expect(mk({ multikill: 138.25 })).toBe(1847);
    // Preset 4: twice the damage, and still the same tier.
    expect(mk(DAMAGE_CARDS)).toBe(1806);
    expect(tierWith(farm, DAMAGE_CARDS)).toBe(15);
  });

  test("a tier takes five times the damage", () => {
    // 10.68 / 3.462 = 3.085 times.
    const more = (times: number) =>
      tierWith(farm, { ...NO_FARM_BONUSES, damageMulti: (times - 1) * 100 });
    expect([more(3.08), more(3.09), more(15.4), more(15.5)]).toEqual([
      15, 16, 16, 17,
    ]);
  });

  test("the cards the measuring preset holds are taken off", () => {
    const withCards = farmPartOf(
      {
        ...DROPS_ON,
        bonuses: { ...NO_FARM_BONUSES, multikill: 138.25 },
        multikill: 1847,
        parts: { ...PARTS, perTier: PARTS.perTier + 138.25 / 50 },
      },
      [],
      { afk: null, damage: null },
      {},
      5
    );
    expect(withCards.multikillPerTier).toBeCloseTo(farm.multikillPerTier, 6);
  });

  test("the squeeze goes back and forth", () => {
    for (const raw of [5, 20, 35, 49, 60, 99, 120, 170, 220, 260, 990]) {
      expect(unsqueezed(squeezed(raw))).toBeCloseTo(raw, 6);
    }
  });

  test("a multikill card is worth less there than a drop rate card", () => {
    const from = inventory({ Boss6A: 5, Boss6C: 2 });
    const first = (measured: FarmPart) =>
      pickFarmCards("farm-material", from, 1, {
        addedPart: 83.4,
        farm: measured,
      })!.cards[0]!.card.id;
    expect(first(farm)).toBe("Boss6A");
  });
});

describe("pickFarmCards", () => {
  const OWNED = { Boss6C: 2, Boss6A: 5, w7b7: 1, Boss6B: 4 };

  test("nothing without a measurement", () => {
    const from = inventory(OWNED);
    expect(pickFarmCards("farm-material", from, 8, null)).toBeNull();
    expect(
      pickFarmCards("farm-material", from, 8, { addedPart: 83, farm: null })
    ).toBeNull();
  });

  test("a multikill card beats a drop card for the main material only", () => {
    const from = inventory(OWNED);
    const first = (goal: "farm-material" | "farm-rare-away") =>
      pickFarmCards(goal, from, 1, MEASURE)!.cards[0]!.kind;
    expect(first("farm-material")).toBe("multikill");
    expect(first("farm-rare-away")).not.toBe("multikill");
  });

  test("a damage card is taken when it reaches a tier that pays", () => {
    const from = inventory({ Boss6A: 5, Boss6B: 4 });
    const pickAt = (towardsNext: number, tier: number) =>
      pickFarmCards("farm-material", from, 1, {
        addedPart: 83.55,
        farm: { ...FARM, at: NO_FARM_BONUSES, towardsNext, tier },
      })!.cards[0]!.kind;
    // 56% more damage: enough from 0.7 on, not from 0.6.
    expect(pickAt(0.7, 5)).toBe("damageMulti");
    expect(pickAt(0.6, 5)).toBe("dropAdded");
  });

  test("the pick is the best of every line-up", () => {
    const levels = {
      Boss6C: 2,
      Boss6A: 5,
      w7b7: 1,
      Boss6B: 4,
      w7a2: 3,
      speaker: 5,
      mimicA: 7,
    };
    const from = inventory(levels);
    const all = pickFarmCards("farm-material-away", from, 7, MEASURE)!.cards;
    for (const slots of [1, 2, 3, 4]) {
      const pick = pickFarmCards("farm-material-away", from, slots, MEASURE)!;
      let best = 0;
      for (let mask = 0; mask < 2 ** all.length; mask++) {
        const some = all.filter((_, i) => mask & (2 ** i));
        if (some.length <= slots) {
          const sum = { ...NO_FARM_BONUSES };
          for (const { kind, percent } of some) {
            sum[kind] += percent;
          }
          best = Math.max(
            best,
            farmScore(
              "farm-material-away",
              { addedPart: 83.55, farm: FARM },
              sum
            )
          );
        }
      }
      const none = farmScore(
        "farm-material-away",
        { addedPart: 83.55, farm: FARM },
        NO_FARM_BONUSES
      );
      expect(pick.gain).toBeCloseTo(best / none, 9);
    }
  });

  test("every card of every kind is picked from well within 50 ms", () => {
    const levels = Object.fromEntries(CARDS.map(({ id }) => [id, 5]));
    const from = inventory(levels, { setLevels: CARD_SETS.map(() => 5) });
    pickFarmCards("farm-material-away", from, 8, MEASURE);
    const start = performance.now();
    const pick = pickFarmCards("farm-material-away", from, 8, MEASURE)!;
    expect(performance.now() - start).toBeLessThan(50);
    expect(pick.cards).toHaveLength(8);
    expect(existsSync(path.join(ASSETS, `${pick.set!.image}.png`))).toBe(true);
  });
});
