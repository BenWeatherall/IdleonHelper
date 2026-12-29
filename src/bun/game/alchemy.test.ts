// The read of Alchemy, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { alchemyOf, type RawAlchemy, READ_ALCHEMY } from "./alchemy";

const PLACES = [
  [122, 262],
  [76, 224],
  [140, 189],
  [79, 142],
  [128, 92],
  [85, 259],
];

type Options = {
  selected?: number;
  panelOf?: number;
  isPanelShown?: number;
  tab?: number;
  menuType2?: number;
  isShown?: number;
  pages?: number[];
  levels?: number[];
  hasScript?: boolean;
};

const read = ({
  selected = -1,
  panelOf = selected,
  isPanelShown = selected === -1 ? 0 : 1,
  tab = 0,
  menuType2 = 21,
  isShown = 1,
  pages = [0, 0, 0, 0, 0],
  levels = [9, 8, 7, 6, 5, 4],
  hasScript = true,
}: Options = {}) => {
  const info: unknown[] = [];
  info[17] = tab;
  info[20] = selected;
  info[21] = panelOf;
  info[32] = [218, 194];
  info[39] = [1, 5];
  const shown: unknown[] = [];
  shown[21] = isShown;
  shown[34] = isPanelShown;
  const helpers: unknown[] = [];
  helpers[5] = {
    behaviors: {
      cache: {
        h: hasScript
          ? {
              ActorEvents_232: {
                script: { _GenINFO: info, _UIinventoryOn6: shown },
              },
            }
          : {},
      },
    },
  };
  const engine = {
    gameAttributes: {
      h: {
        MenuType2: menuType2,
        PixelHelperActor: helpers,
        CauldronInfo: [levels, levels, levels, levels, [], [], [], pages],
        CustomLists: {
          h: {
            AlchemyDescription: [0, 1, 2, 3].map((c) =>
              PLACES.map((_, i) => [`BUBBLE_${c}_${i}`, "1"])
            ),
            AlchemyCoords: [0, 1, 2, 3].map(() => PLACES),
          },
        },
      },
    },
  };
  const raw = runInNewContext(`(${READ_ALCHEMY})`).call({
    engine,
  }) as RawAlchemy;
  return alchemyOf(JSON.parse(JSON.stringify(raw)));
};

describe("the read of Alchemy", () => {
  test("tells of the tab, the pages, and each bubble's level and place", () => {
    const at = read({ pages: [1, 0, 0, 0, 0] })!;

    expect(at).toMatchObject({ isOpen: true, tab: "brewing", hasPanel: false });
    expect(at.chosen).toBeNull();
    expect(at.cauldrons.map(({ page, canGoUp }) => [page, canGoUp])).toEqual([
      [1, false],
      [0, true],
      [0, true],
      [0, true],
    ]);
    expect(at.cauldrons[2]!.upAt).toEqual({ x: 416, y: 121 });
    expect(at.cauldrons[2]!.downAt).toEqual({ x: 416, y: 159 });
    expect(at.cauldrons[1]!.bubbles[5]).toEqual({
      name: "BUBBLE_1_5",
      level: 4,
      page: 1,
      at: { x: 102, y: 308 },
    });
  });

  test("a page whose first bubble is locked cannot be turned to", () => {
    const at = read({ levels: [9, 8, 7, 6, 5, 0] })!;

    expect(at.cauldrons[0]!.canGoUp).toBe(false);
  });

  test("has UPGRADE beside the corner of the drawn panel", () => {
    const at = read({ selected: 5 })!;

    expect(at.hasPanel).toBe(true);
    expect(at.chosen).toEqual({
      cauldron: 1,
      index: 5,
      upgradeAt: { x: 512, y: 408 },
    });
  });

  test("no bubble is chosen while the panel is drawn anew, or is another's", () => {
    expect(read({ selected: 5, panelOf: -1 })!.chosen).toBeNull();
    expect(read({ selected: 5, isPanelShown: 0 })!.chosen).toBeNull();
    // The liquid of a cauldron.
    const liquid = read({ selected: 21 })!;
    expect(liquid.chosen).toBeNull();
    expect(liquid.hasPanel).toBe(true);
  });

  test("names the other tabs, and is not open behind another screen", () => {
    expect(read({ tab: 2 })!.tab).toBe("vials");
    expect(read({ menuType2: 0 })!.isOpen).toBe(false);
    expect(read({ isShown: 0 })!.isOpen).toBe(false);
  });

  test("cannot tell without the game's script", () => {
    expect(read({ hasScript: false })).toBeNull();
  });

  test("changes nothing in the game", () => {
    const code = READ_ALCHEMY.replace(/const [\w$]+ = /g, "")
      .replaceAll("=>", "")
      .replaceAll(/[=!]==/g, "");
    expect(code).not.toContain("=");
  });
});
