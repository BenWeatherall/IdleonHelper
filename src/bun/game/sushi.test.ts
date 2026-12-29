// The read of the Sushi Station, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { type RawSushi, READ_SUSHI, sushiOf } from "./sushi";

const SUSHI = [120, 120, 50, 15, 20, 100, 100, 100].map((length, part) =>
  Array.from({ length }, (_, i) => (i === 0 ? part : -1))
);

const read = ({
  menuType2 = 102,
  isDrawn = 1,
  info = {} as Record<number, unknown>,
  sushi = SUSHI as unknown,
  vision = 1,
  hasScript = true,
} = {}) => {
  const script = {
    _GenINFO: Object.assign(
      [],
      { 142: 0, 145: 0, 150: 0, 151: -1, 244: 0 },
      info
    ),
    _UIinventory17On: Object.assign([], { 64: isDrawn }),
  };
  const raw = runInNewContext(`(${READ_SUSHI})`).call({
    engine: {
      gameAttributes: {
        h: {
          MenuType2: menuType2,
          Lv0: Object.assign([], { 20: 64 }),
          OptionsListAccount: Object.assign([], { 522: vision }),
          Sushi: sushi,
          PixelHelperActor: Object.assign([], {
            27: {
              behaviors: {
                cache: { h: hasScript ? { ActorEvents_741: { script } } : {} },
              },
            },
          }),
        },
      },
    },
  }) as RawSushi;
  return sushiOf(JSON.parse(JSON.stringify(raw)));
};

describe("the read of the Sushi Station", () => {
  test("tells the open Board", () => {
    expect(read()).toEqual({
      isOpen: true,
      tab: "sushi",
      isMoveOn: false,
      isHolding: false,
      isTierVisionOn: true,
      isDoublerOn: false,
      topRow: null,
      research: 64,
      sushi: SUSHI,
    });
  });

  test("tells the shop's first row, and a doubler ready to be placed", () => {
    expect(read({ info: { 142: 1, 145: 12, 244: 1 } })).toMatchObject({
      tab: "upgrade",
      topRow: 12,
      isDoublerOn: true,
    });
  });

  test("tells MOVE mode and what the mouse holds", () => {
    expect(read({ info: { 150: 1, 151: 3 }, vision: 0 })).toMatchObject({
      isMoveOn: true,
      isHolding: true,
      isTierVisionOn: false,
    });
  });

  test("tells what a closed station holds, but no tab or mode", () => {
    const info = { 142: 1, 150: 1, 244: 1 };
    for (const shut of [{ menuType2: 0 }, { isDrawn: 0 }]) {
      expect(read({ ...shut, info })).toMatchObject({
        isOpen: false,
        tab: null,
        topRow: null,
        isMoveOn: false,
        isDoublerOn: false,
        sushi: SUSHI,
      });
    }
  });

  test("takes a number the game keeps as text", () => {
    const sushi = SUSHI.map((part) => [...part]) as unknown[][];
    sushi[4]![3] = "7.7e32";
    expect(read({ sushi })?.sushi[4]?.[3]).toBe(7.7e32);
  });

  test("cannot tell without the script, or with a part missing or broken", () => {
    expect(read({ hasScript: false })).toBeNull();
    expect(read({ sushi: null })).toBeNull();
    expect(read({ sushi: SUSHI.slice(0, 7) })).toBeNull();
    expect(
      read({ sushi: SUSHI.map((part, i) => (i === 0 ? [1, 2] : part)) })
    ).toBeNull();
    expect(
      read({
        sushi: SUSHI.map((part, i) => (i === 1 ? [null, ...part] : part)),
      })
    ).toBeNull();
  });
});
