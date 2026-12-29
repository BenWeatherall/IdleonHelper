// The read of a class skill's upgrades, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { type RawUpgrades, readUpgrades, upgradesOf } from "./upgrades";

const script = (info: Record<number, number>) => ({
  script: { _GenINFO: Object.assign([], info) },
});
const engine = (change: object = {}) => ({
  engine: {
    gameAttributes: {
      h: {
        MenuType: 6,
        MenuType2: 71,
        Grimoire: [252, "474", 229, ...Array.from({ length: 97 }, () => 0)],
        Arcane: Array.from({ length: 100 }, () => 7),
        CustomLists: {
          h: {
            GrimoireUpg: Array.from({ length: 55 }, () => [
              "Name",
              "8",
              "1.1",
              "0",
              "999999",
            ]),
            ArcaneUpg: Array.from({ length: 63 }, () => [
              "Name",
              "8",
              "1.1",
              "0",
              "50",
            ]),
          },
        },
        PixelHelperActor: Object.assign([], {
          25: {
            behaviors: {
              cache: { h: { ActorEvents_670: script({ 150: 12, 153: 47 }) } },
            },
          },
          26: {
            behaviors: {
              cache: { h: { ActorEvents_713: script({ 28: 3, 31: 55 }) } },
            },
          },
        }),
        ...change,
      },
    },
  },
});
const read = (skill: "grimoire" | "tesseract", game: object) =>
  upgradesOf(
    skill,
    JSON.parse(
      JSON.stringify(
        runInNewContext(`(${readUpgrades(skill)}).call(game)`, { game })
      )
    ) as RawUpgrades
  );

/** The game's own sum for the top row, from the mouse on the scrollbar. */
const topRowAt = (frameY: number, last: number) => {
  const ball = Math.max(0, Math.min(371, frameY - 32 - 57));
  return Math.floor(Math.min(last, ball / (371 / (1 + last))));
};

describe("upgrades", () => {
  test("reads the row on top and the level of each upgrade", () => {
    const list = read("grimoire", engine())!;
    expect(list).toMatchObject({ isOpen: true, topRow: 12 });
    expect(list.levels.slice(0, 4)).toEqual([252, 474, 229, 0]);
    expect(list.levels).toHaveLength(55);
    expect(list.most[0]).toBe(999_999);
  });

  test.each([
    ["grimoire", 47],
    ["tesseract", 55],
  ] as const)(
    "%s: each place on the scrollbar brings its own row to the top",
    (skill, last) => {
      const { tops } = read(skill, engine())!;
      expect(tops.map(({ y }) => topRowAt(y, last))).toEqual(
        Array.from({ length: last + 1 }, (_, row) => row)
      );
      // Where the game takes a press on the bar: 48 to 440 of its own.
      expect(tops.every(({ y }) => y - 32 > 48 && y - 32 < 440)).toBe(true);
    }
  );

  test("the buttons of the recorded Frame lie in their rows", () => {
    const { rows } = read("grimoire", engine())!;
    const seen = [105, 156, 207, 258, 311, 362, 411, 462];
    expect(
      rows.map(
        ({ left, right, top, bottom }, i) =>
          746 > left && 746 < right && seen[i]! > top && seen[i]! < bottom
      )
    ).toEqual(seen.map(() => true));
  });

  test.each([
    ["another screen", { MenuType2: 81 }],
    ["no screen", { MenuType: 0, MenuType2: 0 }],
    ["a panel over it", { MenuType: 1 }],
  ])("not open: %s", (_, change) => {
    expect(read("grimoire", engine(change))!.isOpen).toBe(false);
  });

  test("cannot tell when a field is gone", () => {
    expect(read("grimoire", engine({ PixelHelperActor: [] }))).toBeNull();
    expect(read("tesseract", engine({ Arcane: undefined }))).toBeNull();
  });
});
