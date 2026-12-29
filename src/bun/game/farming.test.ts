// The read of the Farming plots, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { farmingOf, type RawFarming, READ_FARMING } from "./farming";

/** As the game has them: seed, growth, evolved, locked, crops, overgrowth,
 *  extra growth. */
const PLOTS = [
  [5, 112_224, 58, 0, 6, 8, 98_947],
  [0, 14_399, 0, 0, 0, 0, 0],
  [-1, 0, 0, 0, 0, 0, 0],
  [6, 1_301_797, 0, 1, 0, 0, 0],
];

const read = (
  change: object = {},
  { page = 0, tool = 0, cameraX = 470 } = {}
) => {
  const info: number[] = [];
  info[54] = page;
  info[55] = tool;
  const shown: number[] = [];
  shown[27] = 1;
  const actors: object[] = [];
  actors[24] = {
    behaviors: {
      cache: {
        h: {
          ActorEvents_623: {
            script: { _GenINFO: info, _UIinventory14On: shown },
          },
        },
      },
    },
  };
  const game = {
    engine: {
      cameraX,
      gameAttributes: {
        h: {
          MenuType: 0,
          MenuType2: 54,
          FarmPlot: PLOTS,
          FarmCrop: { h: { 0: 12, 4: "3", 9: 0 } },
          FarmUpg: [0, 435.2],
          PixelHelperActor: actors,
          ...change,
        },
      },
    },
    cameraX,
  };
  return farmingOf(
    JSON.parse(
      JSON.stringify(runInNewContext(`(${READ_FARMING}).call(game)`, { game }))
    ) as RawFarming
  );
};

test("the plots: grown, growing, empty and Medal", () => {
  const farm = read();
  expect(farm).toMatchObject({ isOpen: true, clickDoes: "harvest" });
  expect(farm?.plots.map(({ isRipe }) => isRipe)).toEqual([
    true,
    false,
    false,
    false,
  ]);
  expect(farm?.plots[0]).toEqual({
    isMedal: false,
    isRipe: true,
    multiplier: 256,
    extraGrowth: 98_947,
    point: { x: 207, y: 423 },
  });
  expect(farm?.plots[3]?.isMedal).toBe(true);
});

test("each of the 36 plots is clicked where the game counts it", () => {
  const farm = read({ FarmPlot: Array.from({ length: 36 }, () => PLOTS[0]) });
  for (const [index, { point }] of farm!.plots.entries()) {
    const y = point.y - 32;
    // The game's own rule (N.js).
    expect(
      Math.floor((point.x - 165) / 85) - 9 * Math.floor((y - 336) / 111)
    ).toBe(index);
    expect(point.x > 171 && point.x < 930 && y > 0 && y < 432).toBe(true);
  }
});

test("what a click does goes by the tool and the page of the bag", () => {
  expect(read({}, { page: 2, tool: 0 })?.clickDoes).toBe("harvest");
  expect(read({}, { page: 2, tool: 1 })?.clickDoes).toBe("use a tool");
  // Left with the tool still chosen.
  expect(read({}, { page: 0, tool: 5 })?.clickDoes).toBe("use a tool");
  expect(read({}, { page: 3 })?.clickDoes).toBe("lock");
});

test("not open on another screen, or while the view still moves there", () => {
  expect(read({ MenuType2: 0 })?.isOpen).toBe(false);
  expect(read({}, { cameraX: 300 })?.isOpen).toBe(false);
});

test("cannot tell without the plots or the bag", () => {
  expect(read({ FarmPlot: undefined })).toBeNull();
  expect(read({ PixelHelperActor: [] })).toBeNull();
});

test("the crops in stock and the beans", () => {
  expect(read()).toMatchObject({ cropKinds: 2, beans: 435.2 });
});
