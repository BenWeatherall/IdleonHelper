import { describe, expect, test } from "bun:test";
import type { RawJson } from "@/types/raw-json";
import { parseCards } from "./cards";

const saveWith = (data: Record<string, unknown>): RawJson =>
  ({ data, companion: null }) as unknown as RawJson;

const levelsOf = (
  counts: Record<string, number>,
  more: Record<string, unknown> = {}
) => parseCards(saveWith({ Cards0: JSON.stringify(counts), ...more }))?.levels;

describe("parseCards", () => {
  test("a Save without card counts gives null", () => {
    expect(parseCards(saveWith({}))).toBeNull();
    expect(parseCards(saveWith({ Cards0: "" }))).toBeNull();
  });

  test("a level is reached one card over the game's bound", () => {
    // Emperor: 6 cards times 1, 4, 9, 25 for levels 2 to 5.
    for (const [count, level] of [
      [1, 1],
      [6, 1],
      [7, 2],
      [25, 3],
      [55, 4],
      [150, 4],
      [151, 5],
      [1e9, 5],
    ] as const) {
      expect(levelsOf({ Boss6A: count })).toEqual({ Boss6A: level });
    }
    expect(levelsOf({ Boss6A: 0 })).toEqual({});
  });

  test("Rift 45 and the Lore bonus each open one more level", () => {
    const counts = { Boss6A: 1e9 };
    expect(levelsOf(counts, { Rift: [44] })).toEqual({ Boss6A: 5 });
    expect(levelsOf(counts, { Rift: [45] })).toEqual({ Boss6A: 6 });
    expect(levelsOf(counts, { Rift: [45], Spelunk: "[[1,1,1]]" })).toEqual({
      Boss6A: 7,
    });
  });

  test("the Legend talent gives 15% a level to equipped cards", () => {
    const factorOf = (Spelunk?: unknown) =>
      parseCards(saveWith({ Cards0: "{}", Spelunk }))?.activeFactor;
    const talents = Array.from({ length: 50 }, (_, i) => (i === 21 ? 5 : 1));
    const spelunk: unknown[] = Array.from({ length: 19 }, () => []);
    spelunk[18] = talents;
    expect(factorOf(JSON.stringify(spelunk))).toBe(1.75);
    expect(factorOf()).toBe(1);
  });

  test("a card on the list of level 6 cards is not below 6", () => {
    const OptLacc: unknown[] = [];
    OptLacc[155] = "Boss6A,Boss6B";
    OptLacc[603] = "Boss6B";
    expect(
      levelsOf({ Boss6A: 1 }, { OptLacc: JSON.stringify(OptLacc) })
    ).toEqual({ Boss6A: 6, Boss6B: 7 });
  });

  test("a set's level is the average of all its cards, rounded down", () => {
    const setLevels = parseCards(
      saveWith({ Cards0: { Boss6A: 1e9, xmasEvent: 1e9 } })
    )?.setLevels;
    expect(setLevels).toHaveLength(14);
    expect(setLevels?.every((level) => level === 0)).toBe(true);
  });

  test("the slots are 4 and the bought ones, 8 at most", () => {
    const slotsWith = (bought: number) => {
      const gems: number[] = Array.from({ length: 64 }, () => 0);
      gems[63] = bought;
      return parseCards(
        saveWith({ Cards0: "{}", GemItemsPurchased: JSON.stringify(gems) })
      )?.slots;
    };
    expect([0, 3, 4, 9].map(slotsWith)).toEqual([4, 7, 8, 8]);
    expect(parseCards(saveWith({ Cards0: "{}" }))?.slots).toBeNull();
  });
});
