// The read of Summoning, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { type RawSummoning, READ_SUMMONING, summoningOf } from "./summoning";

const read = ({
  menu = 59,
  state = -1,
  opponent = 9,
  isDrawn = true,
  map = 250,
  shut = [2, 2],
  change = {},
}: {
  menu?: number;
  state?: number;
  opponent?: number;
  isDrawn?: boolean;
  map?: number;
  shut?: number[];
  change?: object;
} = {}) => {
  const script = {
    _GenINFO: Object.assign([], {
      114: state,
      123: 5,
      125: 4,
      144: shut,
      146: opponent,
    }),
    _UIinventory14On: Object.assign([], {
      63: isDrawn && menu === 59 ? 1 : 0,
      77: isDrawn && menu === 61 ? 1 : 0,
    }),
  };
  const game = {
    engine: {
      gameAttributes: {
        h: {
          CurrentMap: map,
          MenuType: 0,
          MenuType2: menu,
          Summon: [Object.assign([], { 70: 1 }), [], [], [3, 2347]],
          OptionsListAccount: Object.assign([], { 319: 101 }),
          PixelHelperActor: Object.assign([], {
            24: {
              behaviors: { cache: { h: { ActorEvents_623: { script } } } },
            },
          }),
          ...change,
        },
      },
    },
  };
  return summoningOf(
    JSON.parse(
      JSON.stringify(
        runInNewContext(`(${READ_SUMMONING}).call(game)`, { game })
      )
    ) as RawSummoning
  );
};

test("the Endless board before the match", () => {
  expect(read()).toEqual({
    screen: "board",
    opponent: 9,
    isEndless: true,
    hasEndless: true,
    endlessWins: 101,
    tries: 3,
    phase: "ready",
    health: { mine: 5, theirs: 4 },
    rows: { top: 110, bottom: 318 },
  });
});

test.each([
  [-1, "ready"],
  [0, "fight"],
  [1, "lost"],
  [2, "won"],
  [2.1, "chest"],
  [2.7000000000000006, "chest"],
  [2.8000000000000003, "opening"],
  [4, "opening"],
  [5.4, "opening"],
  [6, "done"],
  // Left behind by the click that goes back.
  [-0.9, "opening"],
] as const)("state %d is %s", (state, phase) => {
  expect(read({ state })?.phase).toBe(phase);
});

test("the opponents, with none chosen", () => {
  expect(read({ menu: 61, opponent: -1 })).toMatchObject({
    screen: "opponents",
    opponent: null,
    isEndless: false,
  });
});

test("not open before it is drawn, or on another screen", () => {
  expect(read({ isDrawn: false })?.screen).toBeNull();
  expect(read({ menu: 61, isDrawn: false })?.screen).toBeNull();
  expect(read({ menu: 54 })?.screen).toBeNull();
});

test("the rows that are shut are left out", () => {
  expect(read({ shut: [4, 1] })?.rows).toEqual({ top: 168, bottom: 347 });
});

test("a match in the Gambit takes no try", () => {
  expect(read({ map: 216 })?.tries).toBeNull();
});

test("cannot tell without the script or the tries", () => {
  expect(read({ change: { PixelHelperActor: [] } })).toBeNull();
  expect(read({ change: { Summon: [] } })).toBeNull();
});
