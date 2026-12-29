// The battle that the live game had on 2026-12-29, at its fourth character.

import type { Action, BattleSetup, BattleState, ChoiceKind } from "../rules";

const LIST: [ChoiceKind, number, number, string][] = [
  ["attack", 1, 1000, "none"],
  ["buff", 1, 150, "a"],
  ["buff", 0.5, 60, "b"],
  ["misc", 1, 30, "c"],
  ["attack", 1, 400, "d"],
  ["buff", 1, 40, "e"],
  ["attack", 1, 250, "k"],
  ["attack", 1.5, 1500, "f"],
  ["misc", 1, 10, "g"],
  ["attack", 1.5, 2500, "f"],
  ["buff", 1.5, 120, "h"],
  ["attack", 1, 0, "none"],
  ["buff", 0, 1, "i"],
  ["buff", 0, 1, "j"],
  ["misc", 0, 1, "none"],
  ["attack", 1, 650, "none"],
  ["buff", 1, 25, "e"],
  ["misc", 0, 1, "none"],
  ["misc", 0, 1, "o"],
  ["attack", 1, 700, "none"],
  ["attack", 1, 500, "none"],
  ["buff", 1, 30, "e"],
];

/** The game's own 22 choices. */
export const ACTIONS: Action[] = LIST.map(([kind, exponent, factor, adds]) => ({
  kind,
  exponent,
  factor,
  adds,
}));

/** The level of each character that its task looks at, and the level that
 *  would be half of the power. */
const LEVELS = [
  [1087, 175],
  [124, 60],
  [121, 60],
  [150, 60],
  [100, 50],
  [147, 50],
  [104, 50],
  [128, 60],
  [143, 60],
  [81, 50],
  [1014, 175],
];

export const LIVE_SETUP: BattleSetup = {
  boss: { health: 200, growth: 2.6 },
  actions: ACTIONS,
  choices: [
    [6, 17, 15],
    [7, 21, 4],
    [10, 12, 19],
    [16, 1, 9],
    [6, 13, 20],
    [14, 8, 11],
    [0, 4, 21],
    [2, 18, 12],
    [1, 13, 14],
    [5, 8, 10],
    [4, 0, 7],
  ],
  powers: LEVELS.map(([level, half]) => level! / (level! + half!)),
  moreTrophies: 2,
};

export const NEW_BATTLE: BattleState = {
  turn: 0,
  damage: 0,
  beaten: 0,
  best: 0,
  trophies: 0,
  counts: {},
};

/** After the choices 1, 2 and 3 of the first three characters. */
export const LIVE_STATE: BattleState = {
  turn: 3,
  damage: 271,
  beaten: 2,
  best: 2,
  trophies: 53,
  counts: { e: 20, f: 0, h: 0, i: 0, k: 215, l: 2, m: 1, p: 2, q: 1 },
};
