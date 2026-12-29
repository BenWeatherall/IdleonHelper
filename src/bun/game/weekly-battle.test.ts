// The read of the Weekly Battle, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
  ACTIONS,
  LIVE_SETUP,
  LIVE_STATE,
} from "@/shared/weekly-battle/testing/live-battle";
import {
  type RawWeeklyBattle,
  READ_WEEKLY_BATTLE,
  weeklyBattleOf,
} from "./weekly-battle";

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
      37: 17,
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
          WeeklyBoss: {
            h: { d_1: -1, d_11: -1, d_16: -1, UI_d: 1, set0: 4, ...counts },
          },
          CustomLists: {
            h: {
              WeeklyACTION: ACTIONS.map(({ kind }) => [
                "text",
                "1",
                "1",
                "none",
                String(["attack", "buff", "misc"].indexOf(kind)),
              ]),
            },
          },
          OptionsListAccount: Object.assign([], {
            185: turn,
            186: damage,
            187: beaten,
            188: 53,
            189: beaten,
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
      { kind: "buff", isBlocked: false, at: { x: 613, y: 337 } },
      { kind: "buff", isBlocked: false, at: { x: 613, y: 398 } },
      { kind: "attack", isBlocked: false, at: { x: 613, y: 459 } },
    ],
    skipAt: { x: 637, y: 133 },
    reset: { isUsed: false, at: { x: 613, y: 337 } },
    beaten: 2,
    trophies: 53,
    boss: null,
    rules: null,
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

describe("the battle for the planner", () => {
  /** Characters with the same of everything that a task may look at. */
  const withTask = (task: number, held: object, change = {}) => {
    const names = ["Someone0", "Someone1"];
    return read({
      turn: 0,
      characters: 2,
      task,
      change: {
        PlayerDATABASE: {
          h: Object.fromEntries(names.map((name) => [name, { h: held }])),
        },
        ...change,
      },
    }).battle?.rules;
  };
  const lists = (task: number, half: number, maps = {}) => ({
    CustomLists: {
      h: {
        WeeklyBOSS: [["Some_Boss", "2", "3", "18", "200", "2.6"]],
        WeeklyACTION: ACTIONS.map(({ kind, exponent, factor, adds }) => [
          "text",
          String(exponent),
          String(factor),
          adds,
          String(["attack", "buff", "misc"].indexOf(kind)),
        ]),
        WeeklyTASK: Object.assign([], { [task]: ["text", String(half)] }),
        MapDetails: maps,
      },
    },
  });

  test("the live battle, whole", () => {
    const levels = LIVE_SETUP.powers.map((power) =>
      // Each level that gives this power with 50 as its half.
      ({ h: { Lv0: [0, 0, 0, (50 * power) / (1 - power)] } })
    );
    const names = levels.map((_, i) => `Someone${i}`);
    const { battle, json } = read({
      choices: LIVE_SETUP.choices.map((row) => [...row]),
      change: {
        ...lists(2, 50),
        PlayerDATABASE: {
          h: Object.fromEntries(names.map((name, i) => [name, levels[i]])),
        },
      },
    });
    expect(battle?.boss).toBe("Some Boss");
    expect(battle?.rules?.state).toEqual(LIVE_STATE);
    const { powers, ...rest } = battle!.rules!.setup;
    const { powers: expected, ...others } = LIVE_SETUP;
    expect(rest).toEqual(others);
    powers.forEach((power, i) => expect(power).toBeCloseTo(expected[i]!, 12));
    expect(json).not.toContain("Someone");
  });

  test("a skill level, and the digits of the kills on a map", () => {
    const Lv0 = Array.from({ length: 25 }, (_, i) => i * 10);
    expect(withTask(24, { Lv0 }, lists(24, 80))?.setup.powers).toEqual([
      0.5, 0.5,
    ]);
    // 250000 to kill and 82 left: 249918, which has six digits.
    const left = { KillsLeft2Advance: Object.assign([], { 116: [82] }) };
    const maps = Object.assign([], { 116: [["250000"]] });
    expect(withTask(20, left, lists(20, 6, maps))?.setup.powers).toEqual([
      0.5, 0.5,
    ]);
  });

  test("null for the carry capacity, which only the game adds up", () => {
    const Lv0 = Array.from({ length: 25 }, () => 100);
    expect(withTask(15, { Lv0 }, lists(15, 10_000))).toBeNull();
  });
});

test("null when a field is not there", () => {
  expect(read({ change: { WeeklyBoss: null } }).battle).toBeNull();
  expect(read({ change: { PixelHelperActor: [] } }).battle).toBeNull();
  expect(read({ choices: [] }).battle).toBeNull();
  expect(read({ characters: 0, turn: 0 }).battle).toBeNull();
});
