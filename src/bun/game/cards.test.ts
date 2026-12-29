// The read of the Cards screen, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
  cardsOf,
  pageOfSet,
  presetAt,
  type RawCards,
  READ_CARDS,
  setButtonAt,
  slotAt,
} from "./cards";

const BAR = 32;

const read = ({
  tab = 3,
  shown = 1,
  overview = 1,
  chosen = "Blank",
  held = 0,
  scroll = 0,
  panel = [0, 0, 0],
  setOn = {} as Record<string, number>,
  hasScript = true,
} = {}) => {
  const info: unknown[] = [];
  Object.assign(info, {
    23: chosen,
    29: scroll,
    30: [0, 43, 122, 165],
    34: [0, 2, 3],
    48: 8,
    109: panel[0],
    111: 1,
    113: [[5, 0, 16, 6], [0, 7, 25, 0], []],
    122: 5,
    136: held,
  });
  const isOn: number[] = [];
  isOn[32] = shown;
  isOn[41] = overview;
  const helpers: unknown[] = [];
  helpers[6] = {
    behaviors: {
      cache: {
        h: hasScript
          ? {
              ActorEvents_312: {
                script: {
                  _GenINFO: info,
                  _UIinventoryOn7: isOn,
                  _CardSetXoff: panel[1],
                  _FiltersXoff: panel[2],
                },
              },
            }
          : {},
      },
    },
  };
  const engine = {
    gameAttributes: {
      h: {
        MenuType: 3,
        OptionsList: Object.assign([], { 12: tab }),
        PlayerStuff: [0, 0, 4],
        Cards: [
          { h: { mushG: 12, sand: 0 } },
          [],
          ["mushG", "B", "B", "B", "B", "B", "B", "B", "B", "B", "B", "B"],
          { h: setOn },
        ],
        CustomLists: {
          h: {
            CardStuff: [
              [...Array.from({ length: 9 }, () => ["mushG"]), ["frogG"]],
              [["sand"], ["Blank"]],
            ],
            CardSets: [["EXP"], ["Drop"], ["_"]],
          },
        },
        PixelHelperActor: helpers,
      },
    },
  };
  const raw = runInNewContext(`(${READ_CARDS})`).call({ engine }) as RawCards;
  return cardsOf(JSON.parse(JSON.stringify(raw)));
};

describe("the read of the Cards screen", () => {
  test("tells of the preset, its cards and the sets", () => {
    expect(read({ setOn: { Drop: 28 } })).toMatchObject({
      isOpen: true,
      presets: { on: 5, count: 5 },
      equipped: ["mushG", null, null, null, null, null, null, null],
      hasOverview: true,
      chosen: null,
      panel: "closed",
      setsPage: 1,
      setOn: "Drop",
      sets: [
        { bonus: "EXP", level: 6 },
        { bonus: "Drop", level: 0 },
      ],
    });
  });

  test("tells where each card is, with the scroll of the list", () => {
    const { cards } = read({ scroll: -100 })!;
    expect(cards).toHaveLength(11);
    expect(cards[0]).toEqual({
      id: "mushG",
      isOwned: true,
      at: { x: 418, y: 157 - 100 + 14 + BAR },
    });
    expect(cards[9]).toEqual({
      id: "frogG",
      isOwned: false,
      at: { x: 449, y: 157 + 43 - 100 + 14 + BAR },
    });
    expect(cards[10]).toMatchObject({ id: "sand", isOwned: false });
    expect(cards[10]!.at.y).toBe(157 + 122 - 100 + 14 + BAR);
  });

  test("a card's details, from the mouse or a click", () => {
    expect(read({ chosen: "frogG" })).toMatchObject({
      chosen: "frogG",
      isHeld: false,
      hasOverview: false,
    });
    expect(read({ chosen: "frogG", held: 1 })?.isHeld).toBe(true);
  });

  test("the panel, and while it slides", () => {
    expect(read({ panel: [1, -314, 55] })?.panel).toBe("sets");
    expect(read({ panel: [1, -100, 20] })?.panel).toBe("moving");
    expect(read({ panel: [2, 55, -314] })?.panel).toBe("filters");
    expect(read({ panel: [0, -20, 0] })?.panel).toBe("moving");
  });

  test("closed on another tab, and null without the script", () => {
    expect(read({ tab: 2, shown: 0 })?.isOpen).toBe(false);
    expect(read({ hasScript: false })).toBeNull();
  });
});

test("the clicks go where the game counts them (N.js)", () => {
  for (let i = 0; i < 7; i++) {
    const { x, y } = presetAt(i + 1);
    expect(x > 679 + 36 * i && x < 714 + 36 * i).toBe(true);
    expect(y - BAR > 207 && y - BAR < 266).toBe(true);
  }
  for (let i = 0; i < 8; i++) {
    const { x, y } = slotAt(i);
    const game = { x, y: y - BAR };
    expect(
      Math.floor((game.x - 669) / 68) + 4 * Math.floor((game.y - 291) / 90)
    ).toBe(i);
    // The button that uses up a cardifier, while a card's details show.
    expect(game.x > 872 && game.y > 420).toBe(false);
  }
  for (let i = 0; i < 14; i++) {
    const { x, y } = setButtonAt(i);
    const row = i - 3 * pageOfSet(i);
    expect(x > 304 && x < 369).toBe(true);
    expect(y - BAR > 310 + 46 * row && y - BAR < 355 + 46 * row).toBe(true);
  }
});
