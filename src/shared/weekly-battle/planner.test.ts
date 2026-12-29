import { expect, test } from "bun:test";
import { seeded } from "../seeded";
import { planBattle } from "./planner";
import {
  type BattleSetup,
  type BattleState,
  isIdle,
  isOver,
  openRows,
  pass,
  pick,
} from "./rules";
import {
  ACTIONS,
  LIVE_SETUP,
  LIVE_STATE,
  NEW_BATTLE,
} from "./testing/live-battle";

/** The most trophies of all the ways there are. */
const mostTrophies = (setup: BattleSetup, state: BattleState): number => {
  if (isOver(setup, state)) {
    return state.trophies;
  }
  if (openRows(setup, state).length === 0) {
    return mostTrophies(setup, pass(state));
  }
  return Math.max(
    ...openRows(setup, state)
      .map((row) => pick(setup, state, row))
      .filter((next) => !isIdle(state, next))
      .map((next) => mostTrophies(setup, next))
  );
};

const played = (
  setup: BattleSetup,
  start: BattleState,
  rows: readonly number[]
): BattleState => {
  let state = start;
  const left = [...rows];
  while (!isOver(setup, state)) {
    state =
      openRows(setup, state).length === 0
        ? pass(state)
        : pick(setup, state, left.shift()!);
  }
  expect(left).toEqual([]);
  return state;
};

test("the live battle from its fourth character: no way is better", () => {
  const { rows, end } = planBattle(LIVE_SETUP, LIVE_STATE);
  expect(end.beaten).toBe(5);
  expect(end.trophies - LIVE_STATE.trophies).toBe(29);
  expect(end.trophies).toBe(mostTrophies(LIVE_SETUP, LIVE_STATE));
  expect(played(LIVE_SETUP, LIVE_STATE, rows)).toEqual(end);
});

test("the live battle from its start", () => {
  const { rows, end } = planBattle(LIVE_SETUP, NEW_BATTLE);
  expect(end).toMatchObject({ beaten: 5, trophies: 46 });
  expect(played(LIVE_SETUP, NEW_BATTLE, rows)).toEqual(end);
  // After the reset only the trophies of the choices are left.
  const again = planBattle(LIVE_SETUP, { ...NEW_BATTLE, best: 5 }).end;
  expect(again.trophies).toBe(2);
});

test("small battles of every kind: as good as trying all", () => {
  const random = seeded(5);
  for (let i = 0; i < 40; i++) {
    const characters = 4 + (i % 3);
    const setup: BattleSetup = {
      ...LIVE_SETUP,
      boss: { health: 60 + random() * 250, growth: 1.5 + random() },
      choices: Array.from({ length: characters }, () =>
        Array.from({ length: 3 }, () => Math.floor(random() * ACTIONS.length))
      ),
      powers: Array.from({ length: characters }, () => 0.4 + random() / 2),
    };
    const start = { ...NEW_BATTLE, best: i % 6 };
    expect(planBattle(setup, start).end.trophies).toBe(
      mostTrophies(setup, start)
    );
  }
}, 20_000);

test("an extra turn that the last character takes again and again", () => {
  const setup = { ...LIVE_SETUP, choices: [[18, 18, 0]], powers: [0.5] };
  const { rows, end } = planBattle(setup, NEW_BATTLE);
  expect(rows).toEqual([2]);
  expect(end.beaten).toBe(1);
});

test("a battle that is over has no picks", () => {
  const over = { ...LIVE_STATE, turn: 11 };
  expect(planBattle(LIVE_SETUP, over)).toEqual({ rows: [], end: over });
});
