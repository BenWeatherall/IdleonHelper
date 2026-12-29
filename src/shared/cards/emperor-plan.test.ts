import { describe, expect, test } from "bun:test";
import { CARD_SETS } from "./catalogue";
import { planEmperor } from "./emperor-plan";
import {
  bonusesOf,
  type FarmMeasure,
  farmScore,
  missingFor,
  pickFarmCards,
  roundWith,
} from "./farm-goals";
import { type FarmPart, NO_FARM_BONUSES } from "./farm-model";
import type { CardInventory } from "./inventory";

/** Measured with the owner's presets on 2026-12-25; the fight is made up. */
const DAMAGE = { ...NO_FARM_BONUSES, damageAdded: 284.5, damageMulti: 71.75 };
const FARM: FarmPart = {
  tierStep: 2,
  afkPart: 11.76,
  damagePart: 12.18,
  multikillBase: 959,
  multikillPerTier: 1074,
  tier: 39,
  towardsNext: 0.568,
  at: DAMAGE,
  presets: { 4: DAMAGE, 5: { ...NO_FARM_BONUSES, dropAdded: 329.5 } },
};
const measure = (
  slot: number,
  fightSeconds: number,
  farm: FarmPart = FARM
): FarmMeasure => ({
  addedPart: 83.5,
  farm,
  fight: { slot, fightSeconds, roundSeconds: fightSeconds + 20 },
});
const INVENTORY: CardInventory = {
  // Drop rate, damage, damage multi, and one of each once more.
  levels: { Boss6A: 5, Boss6B: 4, Boss4C: 6, poopBig: 6, w7b7: 1, w6a1: 5 },
  setLevels: CARD_SETS.map(() => 4),
  slots: 3,
  activeFactor: 1.75,
};

describe("an Emperor round", () => {
  test("is as long as it was with the cards it was fought with", () => {
    expect(roundWith(measure(4, 60) as { farm: FarmPart }, DAMAGE)).toEqual({
      fight: 60,
      round: 80,
    });
  });

  test("only the fight gets longer with less damage", () => {
    // The live game showed 6.25 and 2.95: 2.12 times.
    const { fight, round } = roundWith(
      measure(4, 60) as { farm: FarmPart },
      NO_FARM_BONUSES
    )!;
    expect(fight / 60).toBeCloseTo(6.25 / 2.95, 1);
    expect(round - fight).toBeCloseTo(20, 9);
  });

  test("a goal says what it misses", () => {
    expect(missingFor("boss-damage", null)).toContain("measure your farming");
    expect(missingFor("boss-damage", { addedPart: 83, farm: FARM })).toBeNull();
    expect(
      missingFor("boss-loot-hour", { addedPart: 83, farm: FARM })
    ).toContain("emperor");
    expect(missingFor("boss-loot-hour", measure(2, 60))).toContain("preset");
    expect(missingFor("boss-loot-hour", measure(4, 60))).toBeNull();
    const farm = { ...FARM, damagePart: null };
    expect(missingFor("boss-damage", measure(4, 60, farm))).toContain(
      "damage cards"
    );
    // No fight is needed to farm a monster.
    expect(
      missingFor("farm-material", { addedPart: 83, farm: FARM })
    ).toBeNull();
  });
});

describe("the boss goals", () => {
  test("damage takes no drop card and no drop set", () => {
    const pick = pickFarmCards("boss-damage", INVENTORY, 3, measure(4, 60))!;
    expect(pick.cards.map(({ kind }) => kind)).not.toContain("dropAdded");
    expect(pick.cards[0]!.kind).toBe("damageMulti");
    expect(pick.set!.image).toContain("bosses");
  });

  test("drops per hour want damage only when the fight is the long part", () => {
    const kinds = (seconds: number) =>
      pickFarmCards("boss-loot-hour", INVENTORY, 1, measure(4, seconds))!
        .cards[0]!.kind;
    expect(kinds(600)).toBe("damageMulti");
    expect(kinds(0.1)).toStartWith("drop");
  });

  test("the score is drops over the time of a round", () => {
    const measured = {
      addedPart: 83.5,
      farm: FARM,
      fight: measure(4, 60).fight,
    };
    expect(farmScore("boss-loot-hour", measured, DAMAGE)).toBeCloseTo(
      83.5 / 80,
      9
    );
  });
});

describe("planEmperor", () => {
  test("drop rate gets the most loot, damage the shortest fights", () => {
    const [drop, hour, damage] = planEmperor(INVENTORY, measure(4, 60), 16)!;
    expect(drop).toMatchObject({ loot: 1, damage: 1, levels: 0 });
    expect(damage!.loot).toBeLessThan(1);
    expect(damage!.fightSeconds!).toBeLessThan(drop!.fightSeconds!);
    expect(hour!.loot / hour!.allTriesSeconds!).toBeGreaterThanOrEqual(
      damage!.loot / damage!.allTriesSeconds!
    );
    expect(1.52 ** damage!.levels).toBeCloseTo(damage!.damage, 9);
    expect(drop!.allTriesSeconds).toBeCloseTo(16 * (drop!.fightSeconds! + 20));
  });

  test("before a fight was timed the times are left open", () => {
    const plan = planEmperor(
      INVENTORY,
      { addedPart: 83.5, farm: FARM, fight: null },
      16
    )!;
    expect(plan.map(({ goal }) => goal)).toEqual(["drop-rate", "boss-damage"]);
    expect(plan[0]!.fightSeconds).toBeNull();
  });

  test("nothing without measured damage", () => {
    expect(planEmperor(INVENTORY, null, 16)).toBeNull();
  });

  test("the bonuses of a pick count its set", () => {
    const { cards, set } = pickFarmCards(
      "boss-damage",
      INVENTORY,
      1,
      measure(4, 60)
    )!;
    const [{ card, percent }] = cards as [(typeof cards)[number]];
    const sum = bonusesOf([{ card, gives: { percent } }], set);
    expect(sum.damageMulti).toBe(percent);
    expect(sum.damageAdded).toBe(set!.percent);
    expect(sum.dropAdded).toBe(set!.percent);
  });
});
