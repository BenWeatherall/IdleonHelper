// The read of the Weekly Battle, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
  type RawWeeklyBattle,
  READ_WEEKLY_BATTLE,
  weeklyBattleOf,
} from "./weekly-battle";

/** The kinds of the 22 choices, by the game's own list. */
const KINDS = [
  0, 1, 1, 2, 0, 1, 0, 0, 2, 0, 1, 0, 1, 1, 2, 0, 1, 2, 2, 0, 0, 1,
];
/** As the live game had it on 2026-12-29. */
const CHOICES = [
  [6, 17, 15],
  [7, 21, 4],
  [10, 12, 19],
  [16, 1, 9],
];
const COUNTS = { f: 0, h: 0, k: 215, l: 2, p: 2, e: 20, m: 1, q: 1, i: 0 };

const read = ({
  turn = 3,
  choices = CHOICES,
  counts = COUNTS,
  characters = 11,
  playing = 5,
  task = 2,
  menu = [0, 52],
  left = 275,
  sliding = 0,
  isResetUsed = 0,
  damage = 271,
  beaten = 2,
  change = {},
}: {
  turn?: number;
  choices?: number[][];
  counts?: Record<string, number>;
  characters?: number;
  playing?: number;
  task?: number;
  menu?: [number, number];
  left?: number;
  sliding?: number;
  isResetUsed?: number;
  damage?: number;
  beaten?: number;
  change?: object;
} = {}) => {
  const script = {
    _GenINFO: Object.assign([], {
      28: turn,
      29: left,
      33: sliding,
      38: Array.from({ length: 15 }, () => String(task)),
      40: 0,
      46: choices,
    }),
    _UIinventory14On: Object.assign([], { 10: 1 }),
  };
  const names = Array.from({ length: characters }, (_, i) => `Someone${i}`);
  const game = {
    engine: {
      gameAttributes: {
        h: {
          MenuType: menu[0],
          MenuType2: menu[1],
          GetPlayersUsernames: names,
          UserInfo: [names[playing]],
          WeeklyBoss: { h: { d_16: -1, UI_d: 1, set0: 4, ...counts } },
          CustomLists: {
            h: {
              WeeklyACTION: KINDS.map((kind) => [
                "text",
                "1",
                "1",
                "none",
                String(kind),
              ]),
            },
          },
          OptionsListAccount: Object.assign([], {
            185: turn,
            186: damage,
            187: beaten,
            188: 53,
            190: isResetUsed,
          }),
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
  const json = JSON.stringify(
    runInNewContext(`(${READ_WEEKLY_BATTLE}).call(game)`, { game })
  );
  return { json, battle: weeklyBattleOf(JSON.parse(json) as RawWeeklyBattle) };
};

test("a battle at its fourth character", () => {
  const { json, battle } = read();
  expect(battle).toEqual({
    isOpen: true,
    takesClicks: true,
    characters: 11,
    turn: 3,
    isOver: false,
    isNew: false,
    needsCharacter: false,
    choices: [
      { kind: "buff", isBlocked: false, leadsTo: 4, at: { x: 613, y: 337 } },
      { kind: "buff", isBlocked: false, leadsTo: 4, at: { x: 613, y: 398 } },
      { kind: "attack", isBlocked: false, leadsTo: 4, at: { x: 613, y: 459 } },
    ],
    skipAt: { x: 637, y: 133 },
    reset: { isUsed: false, at: { x: 613, y: 337 } },
    beaten: 2,
    trophies: 53,
    marks: expect.any(String),
  });
  expect(json).not.toContain("Someone");
});

test("new: nobody has picked", () => {
  const fresh = { turn: 0, damage: 0, beaten: 0, counts: {} };
  expect(read(fresh).battle?.isNew).toBe(true);
  // Rewound to the first character: not new.
  expect(read({ ...fresh, counts: { n: -100 } }).battle?.isNew).toBe(false);
});

test("over: no choices, and the reset", () => {
  expect(read({ turn: 11 }).battle).toMatchObject({
    isOver: true,
    choices: [],
    reset: { isUsed: false },
  });
  expect(read({ turn: 11, isResetUsed: 1 }).battle?.reset.isUsed).toBe(true);
});

test("blocks a kind that an earlier choice shut", () => {
  const blocked = (counts: Record<string, number>) =>
    read({ counts }).battle?.choices.map(({ isBlocked }) => isBlocked);
  expect(blocked({ f: 1 })).toEqual([false, false, true]);
  expect(blocked({ h: 1 })).toEqual([true, true, false]);
  expect(blocked({ f: 2, h: 1 })).toEqual([true, true, true]);
});

test("the buttons go with the panel, and take no click while it slides", () => {
  const aside = read({ left: 412, sliding: 1 }).battle;
  expect(aside?.takesClicks).toBe(false);
  expect(aside?.choices[0]?.at).toEqual({ x: 750, y: 337 });
  expect(aside?.skipAt).toEqual({ x: 774, y: 133 });
});

test("is open below the attacks, and on no other menu", () => {
  expect(read({ menu: [6, 52] }).battle?.isOpen).toBe(true);
  expect(read({ menu: [2, 52] }).battle?.isOpen).toBe(false);
  expect(read({ menu: [0, 0] }).battle?.isOpen).toBe(false);
});

test("some tasks need the character whose turn it is", () => {
  expect(read({ task: 22 }).battle?.needsCharacter).toBe(true);
  expect(read({ task: 22, playing: 3 }).battle?.needsCharacter).toBe(false);
});

describe("the turn after a choice", () => {
  const after = (choice: number, counts: Record<string, number>, turn = 5) =>
    read({
      turn,
      counts,
      choices: Array.from({ length: 15 }, () => [choice, 0, 0]),
    }).battle?.choices[0]?.leadsTo;

  test("the next character", () => {
    expect(after(0, { l: 9, m: 9, p: 9 })).toBe(6);
    expect(after(15, { l: 2 })).toBe(6);
    expect(after(17, { n: 1 })).toBe(6);
    expect(after(0, {}, 10)).toBe(11);
  });

  test("rewinds", () => {
    expect(after(15, { l: 3 })).toBe(4);
    expect(after(16, { m: 3 })).toBe(4);
    expect(after(17, { n: 2 })).toBe(0);
    expect(after(20, { p: 9 })).toBe(0);
    expect(after(21, { q: 9 })).toBe(0);
  });

  test("the last character with an extra turn", () => {
    expect(after(0, { o: 1 }, 10)).toBe(10);
    expect(after(18, {}, 10)).toBe(10);
    expect(after(18, {}, 9)).toBe(10);
  });
});

test("null when a field is not there", () => {
  expect(read({ change: { WeeklyBoss: null } }).battle).toBeNull();
  expect(read({ change: { PixelHelperActor: [] } }).battle).toBeNull();
  expect(read({ choices: [] }).battle).toBeNull();
  expect(read({ characters: 0, turn: 0 }).battle).toBeNull();
});
