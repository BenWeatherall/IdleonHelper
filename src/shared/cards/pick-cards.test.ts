import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import { PRESET_CONFIGS } from "@/parsers/card-presets";
import { CARD_SETS, CARDS, cardNamed } from "./catalogue";
import type { CardInventory } from "./inventory";
import { CARD_GOALS, pickCards } from "./pick-cards";

const ASSETS = path.resolve(import.meta.dir, "../../../resources/assets");

const inventory = (
  levels: Record<string, number>,
  more: Partial<CardInventory> = {}
): CardInventory => ({
  levels,
  setLevels: CARD_SETS.map(() => 0),
  slots: 8,
  activeFactor: 1,
  ...more,
});

/** The drop rate cards of the owner's account on 2026-12-25. */
const OWNED = {
  Crystal0: 5,
  mimicA: 5,
  speaker: 5,
  w5a3: 5,
  w6d2: 2,
  w7b7: 1,
  Boss6A: 5,
  xmasEvent: 5,
  crabcakeB: 5,
};

const namesOf = (
  goal: keyof typeof CARD_GOALS,
  from: CardInventory,
  fill?: string[]
) => pickCards(goal, from, fill).cards.map(({ card }) => card.name);

describe("pickCards", () => {
  test("picks what the fixed Drop Rate preset has, the best two outermost", () => {
    const names = namesOf("drop-rate", inventory(OWNED));
    const fixed = PRESET_CONFIGS.find(({ slot }) => slot === 5)!.cards!;
    expect([...names].sort()).toEqual([...fixed].sort());
    expect(names[0]).toBe("emperor-card");
    expect(names[7]).toBe("mister-brightside-card");
  });

  test("a card that is collected later takes its place", () => {
    const names = namesOf(
      "drop-rate",
      inventory({ ...OWNED, babaMummy: 5, w7a12: 3 })
    );
    expect(names).toContain("king-doot-card");
    expect(names).toContain("coralcave-guardian-card");
    expect(names).toHaveLength(8);
  });

  test("a multi card needs to beat the added card it replaces", () => {
    // 1% of a part of 15 is worth 15% added.
    const pickOf = (level: number) =>
      namesOf("drop-rate", inventory({ w7b7: 1, w5a3: level }, { slots: 1 }));
    expect(pickOf(2)).toEqual(["mantaray-card"]);
    expect(pickOf(3)).toEqual(["mister-brightside-card"]);
  });

  test("a measured added part decides instead of the guess", () => {
    const from = inventory({ w7b7: 1, mimicA: 7 }, { slots: 1 });
    const pickOf = (part: number) =>
      pickCards("drop-rate", from, [], part).cards[0]!.card.name;
    expect(pickOf(13.9)).toBe("mimic-card");
    expect(pickOf(14.1)).toBe("mantaray-card");
  });

  test("the owner's measured part puts Mantaray first and leaves Mimic out", () => {
    const from = inventory({ ...OWNED, mimicA: 7 }, { activeFactor: 1.75 });
    const { cards } = pickCards("drop-rate", from, [], 83.5);
    const names = cards.map(({ card }) => card.name);
    expect(names).not.toContain("mimic-card");
    expect(names[0]).toBe("mantaray-card");
    expect(names[7]).toBe("emperor-card");
  });

  test("the Legend talent raises what every equipped card gives", () => {
    const { cards } = pickCards(
      "drop-rate",
      inventory({ Boss6A: 5, w7b7: 1 }, { activeFactor: 1.75 })
    );
    expect(cards.map(({ gives }) => gives!.percent)).toEqual([105, 1.75]);
  });

  test("the card set with the larger bonus is chosen", () => {
    const setOf = (bosses: number, events: number) =>
      pickCards(
        "drop-rate",
        inventory(OWNED, {
          setLevels: CARD_SETS.map(({ page }) =>
            page === 12 ? bosses : page === 13 ? events : 0
          ),
        })
      ).set;
    expect(setOf(4, 4)).toEqual({
      image: "ui/codex/cards/cards_set_events",
      percent: 28,
    });
    expect(setOf(5, 4)?.image).toBe("ui/codex/cards/cards_set_bosses");
    expect(setOf(0, 0)).toBeNull();
  });

  test("slots the goal has no card for take owned fillers only", () => {
    const from = inventory({ poopSmall: 3, Boss6A: 1 });
    expect(
      namesOf("crystals", from, ["poop-card", "emperor-card", "bunny-card"])
    ).toEqual(["poop-card", "emperor-card"]);
  });

  test("no more cards than there are slots", () => {
    const four = namesOf("drop-rate", inventory(OWNED, { slots: 4 }), [
      "poop-card",
    ]);
    expect(four).toHaveLength(4);
    expect(four[0]).toBe("emperor-card");
  });
});

describe("the catalogue", () => {
  test("every card that can be equipped has its picture", () => {
    const missing = CARDS.filter(
      ({ image, isPassive }) =>
        !isPassive && !existsSync(path.join(ASSETS, `${image}.png`))
    );
    expect(missing).toEqual([]);
  });

  test("no two cards share a name", () => {
    expect(new Set(CARDS.map(({ name }) => name)).size).toBe(CARDS.length);
  });

  test("every goal has cards, and sets the game has with their picture", () => {
    for (const { added, sets } of Object.values(CARD_GOALS)) {
      expect(CARDS.some(({ bonus }) => bonus === added)).toBe(true);
      for (const [bonus, image] of Object.entries(sets)) {
        expect(CARD_SETS.some((set) => set.bonus === bonus)).toBe(true);
        expect(existsSync(path.join(ASSETS, `${image}.png`))).toBe(true);
      }
    }
  });

  test("every fixed card can be equipped", () => {
    for (const { cards = [] } of PRESET_CONFIGS) {
      expect(cards.map(cardNamed).filter(({ isPassive }) => isPassive)).toEqual(
        []
      );
    }
  });
});
