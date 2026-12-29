// The read of the Emperor, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { emperorOf, type RawEmperor, READ_EMPEROR } from "./emperor";

const read = (change: object = {}, engine: object = {}) => {
  const options: number[] = [];
  options[369] = 85;
  options[370] = -13;
  const game = {
    engine: {
      gameAttributes: {
        h: {
          CurrentMap: 264,
          MenuType: 0,
          MenuType2: 0,
          BossHP: 2.5e29,
          OptionsListAccount: options,
          Player: [{ realX: 515.5, realY: 546 }],
          ...change,
        },
      },
      ...engine,
    },
  };
  return emperorOf(
    JSON.parse(
      JSON.stringify(runInNewContext(`(${READ_EMPEROR}).call(game)`, { game }))
    ) as RawEmperor
  );
};

test("the castle, his banner, the fight and any other map", () => {
  expect(read()).toEqual({
    place: "castle",
    kills: 85,
    tries: 14,
    hp: null,
    player: { x: 515.5, y: 546 },
  });
  expect(read({ MenuType2: 78 })?.place).toBe("banner");
  expect(read({ CurrentMap: 266 })).toMatchObject({
    place: "fight",
    hp: 2.5e29,
  });
  expect(read({ CurrentMap: 29 })?.place).toBe("elsewhere");
});

test("a fight whose health is not told is still a fight", () => {
  expect(read({ CurrentMap: 266, BossHP: undefined })).toMatchObject({
    place: "fight",
    hp: null,
  });
});

test("no tries left", () => {
  const options: number[] = [];
  options[369] = 1;
  options[370] = 1;
  expect(read({ OptionsListAccount: options })?.tries).toBe(0);
});

test("cannot tell while the map changes, or without the character", () => {
  expect(read({}, { leave: { active: true } })).toBeNull();
  expect(read({ Player: [] })).toBeNull();
});
