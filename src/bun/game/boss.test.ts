// The read of a boss fight, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { bossOf, type RawBoss, READ_BOSS } from "./boss";

const read = (change: object = {}, info: Record<number, unknown> = {}) => {
  const script = {
    _GeneralInfo: Object.assign(
      [],
      { 12: [471, 33], 20: 0, 21: 0, 23: 0, 29: 0 },
      info
    ),
  };
  const game = {
    engine: {
      gameAttributes: {
        h: {
          CurrentMap: 29,
          MenuType: 0,
          MenuType2: 0,
          BossHP: 123,
          BossInfo: [
            [2, 1],
            [0, 1],
            [2, 1],
            [2, 1],
            [2, 1],
          ],
          CustomLists: {
            h: {
              BossDetails: Array.from({ length: 5 }, (_, i) => [
                [],
                [],
                [],
                ["1", "5", 30 + 10 * i],
              ]),
            },
          },
          CurrenciesOwned: { h: { KeysAll: [11, "22", 33, 44, 55] } },
          PixelHelperActor: Object.assign([], {
            2: { behaviors: { cache: { h: { ActorEvents_167: { script } } } } },
          }),
          ...change,
        },
      },
    },
  };
  return bossOf(
    JSON.parse(
      JSON.stringify(runInNewContext(`(${READ_BOSS}).call(game)`, { game }))
    ) as RawBoss
  );
};
const UP = { 20: 1, 21: 2 };

test("a fight under way, with the keys and the cost at its difficulty", () => {
  expect(read()).toMatchObject({
    place: "room",
    keys: 11,
    cost: 30,
    hp: 123,
    isDead: false,
    canRepeat: false,
  });
  expect(read({ CurrentMap: 66 })).toMatchObject({ keys: 22, cost: 1 });
  expect(read({ CurrentMap: 214 })).toMatchObject({ keys: 55, cost: 70 });
});

test("Repeat takes a click once its strip is down, and only once", () => {
  expect(read({}, { 20: 1, 21: 1 })).toMatchObject({
    isDead: true,
    canRepeat: false,
  });
  expect(read({}, UP)).toMatchObject({ canRepeat: true });
  expect(read({ MenuType: 6 }, UP)).toMatchObject({ canRepeat: true });
  expect(read({ MenuType: 1 }, UP)).toMatchObject({ canRepeat: false });
  expect(read({}, { ...UP, 23: 1 })).toMatchObject({ canRepeat: false });
});

test("the image of Repeat lies on its button, and that of ENTER on its own", () => {
  // Where the images are found on Frames put together from the game's pictures.
  for (const [boss, x, y] of [
    [read({}, UP), 215, 95],
    [read({ CurrentMap: 27, MenuType2: 16 }), 626, 170],
  ] as const) {
    if (boss === null || !("button" in boss)) throw new Error("no button");
    const { left, right, top, bottom } = boss.button;
    expect([x > left, x < right, y > top, y < bottom]).toEqual([
      true,
      true,
      true,
      true,
    ]);
  }
});

test("at the door only while its panel is open", () => {
  expect(read({ CurrentMap: 65, MenuType2: 16 })).toMatchObject({
    place: "door",
    keys: 22,
    cost: 1,
  });
  expect(read({ CurrentMap: 65 })).toEqual({ place: "none" });
  expect(read({ CurrentMap: 1, MenuType2: 16 })).toEqual({ place: "none" });
});

test("King Doot's and the Emperor's room are told apart", () => {
  expect(read({ CurrentMap: 69 })).toEqual({ place: "other room" });
  expect(read({ CurrentMap: 266 })).toEqual({ place: "other room" });
});

test("cannot tell while the map loads", () => {
  expect(read({ PixelHelperActor: [] })).toBeNull();
});
