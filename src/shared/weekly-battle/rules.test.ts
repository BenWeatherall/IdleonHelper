import { describe, expect, test } from "bun:test";
import {
  type BattleSetup,
  type BattleState,
  type Counts,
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

test("the live battle's first three picks, to the last count", () => {
  const { trophies, ...end } = [0, 1, 2].reduce(
    (state, row) => pick(LIVE_SETUP, state, row),
    NEW_BATTLE
  );
  const { trophies: _, ...live } = LIVE_STATE;
  expect(end).toEqual(live);
  // 8 for the first difficulty and 9 for the second.
  expect(trophies).toBe(17);
});

/** One choice for each of `characters`, with half of the power. */
const setupOf = (choice: number, characters = 11): BattleSetup => ({
  boss: { health: 1000, growth: 2 },
  actions: ACTIONS,
  choices: Array.from({ length: characters }, () => [choice, 0, 1]),
  powers: Array.from({ length: characters }, () => 0.5),
  moreTrophies: 0,
});
const after = (
  choice: number,
  counts: Counts = {},
  state: Partial<BattleState> = {}
) => pick(setupOf(choice), { ...NEW_BATTLE, turn: 5, counts, ...state }, 0);

describe("damage", () => {
  test("grows with the bonuses, and uses up those for one attack", () => {
    const { beaten, damage, counts } = after(0, { a: 50, b: 50, e: 50, j: 1 });
    // 500 by the power, twice as much, half more, and twice again: 3000,
    // which is the health of the first two difficulties.
    expect([beaten, damage]).toEqual([2, 0]);
    expect(counts.a).toBeUndefined();
    expect(counts.j).toBeUndefined();
    expect(counts.b).toBe(50);
  });

  test("some attacks and buffs strike again later", () => {
    expect(after(4).counts.d).toBe(200);
    expect(after(6).counts.k).toBe(125);
    expect(after(0, { d: 30, k: 40 }).damage).toBe(530);
    expect(after(5, { d: 30, k: 40 }).damage).toBe(40);
  });

  test("an attack for each one before, and one that crushes", () => {
    expect(after(15, { l: 2 }).damage).toBe(650);
    expect(after(19, {}, { damage: 499 }).damage).toBe(849);
    expect(after(19, {}, { damage: 500 }).beaten).toBe(1);
  });

  test("the one that sets the damage to 70 percent", () => {
    expect(after(11).damage).toBe(700);
    expect(after(11, {}, { damage: 900 }).damage).toBe(700);
  });
});

describe("buffs", () => {
  test("the next one counts twice", () => {
    expect(after(12).counts.i).toBe(1);
    const twice = after(5, { i: 1 }).counts;
    expect([twice.e, twice.i]).toEqual([40, 0]);
    expect(after(5).counts.e).toBe(20);
  });

  test("some block a kind", () => {
    expect(after(7).counts.f).toBe(1);
    expect(after(9).counts.f).toBe(2);
    expect(after(10).counts.h).toBe(1);
    const blocked = { ...NEW_BATTLE, counts: { f: 1, h: 1 } };
    expect(openRows(setupOf(0), blocked)).toEqual([]);
    expect(openRows(setupOf(3), blocked)).toEqual([0]);
    expect(pass(blocked)).toEqual({ ...blocked, turn: 1 });
  });
});

describe("the turn after a pick", () => {
  const turnAfter = (choice: number, counts: Counts, turn = 5) =>
    after(choice, counts, { turn }).turn;

  test("the next character", () => {
    expect(turnAfter(0, { l: 9, m: 9, p: 9 })).toBe(6);
    expect(turnAfter(15, { l: 2 })).toBe(6);
    expect(turnAfter(17, { n: 1 })).toBe(6);
    expect(turnAfter(0, {}, 10)).toBe(11);
  });

  test("rewinds", () => {
    expect(turnAfter(15, { l: 3 })).toBe(4);
    expect(turnAfter(16, { m: 3 })).toBe(4);
    expect(turnAfter(17, { n: 2 })).toBe(0);
    expect(turnAfter(20, { p: 9 })).toBe(0);
    expect(turnAfter(21, { q: 9 })).toBe(0);
    // Once only.
    expect(after(17, { n: 2 }).counts.n).toBe(-100);
  });

  test("the last character with an extra turn", () => {
    expect(turnAfter(0, { o: 1 }, 10)).toBe(10);
    expect(turnAfter(18, {}, 10)).toBe(10);
    expect(turnAfter(18, {}, 9)).toBe(10);
  });
});

describe("trophies", () => {
  test("only for more difficulties than before this week", () => {
    expect(after(0, {}, { damage: 600 })).toMatchObject({
      beaten: 1,
      best: 1,
      damage: 100,
      trophies: 6,
    });
    expect(after(0, {}, { damage: 600, best: 1 }).trophies).toBe(0);
  });

  test("several at once, and none after the fifth", () => {
    const all = after(0, {}, { damage: 99_999 });
    expect(all).toMatchObject({ beaten: 5, trophies: 35 });
    expect(after(0, {}, { ...all, turn: 5 }).trophies).toBe(35);
  });

  test("the choice that is one", () => {
    expect(after(14).trophies).toBe(1);
  });
});
