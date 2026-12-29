// The best picks from where the battle stands, as the page shows them and the
// Run plays them. The search itself is in a worker (`planning-thread.ts`).

import type { BattlePlan } from "@/shared/weekly-battle/planner";
import {
  type BattleSetup,
  type BattleState,
  openRows,
  pass,
  pick,
} from "@/shared/weekly-battle/rules";
import type { WeeklyBattlePlan } from "@/types/scripts";
import type { LiveWeeklyBattle } from "../../../game/game";

export type PlanBattle = (
  setup: BattleSetup,
  state: BattleState
) => Promise<BattlePlan>;

export const mustHaveRules = (
  at: LiveWeeklyBattle
): NonNullable<LiveWeeklyBattle["rules"]> => {
  if (at.rules === null) {
    throw new Error(
      `The best picks against ${at.boss ?? "this boss"} cannot be worked out: the game does not tell all that they go by`
    );
  }
  return at.rules;
};

const picksOf = (
  setup: BattleSetup,
  start: BattleState,
  rows: readonly number[]
): WeeklyBattlePlan["picks"] => {
  let state = start;
  return rows.map((row) => {
    while (openRows(setup, state).length === 0) {
      state = pass(state);
    }
    const { turn } = state;
    state = pick(setup, state, row);
    return {
      character: turn + 1,
      choice: row + 1,
      kind: setup.actions[setup.choices[turn]![row]!]!.kind,
    };
  });
};

/** A battle that is over is planned from its reset, while that is not used
 *  and would give more trophies. */
export const planFrom = async (
  at: LiveWeeklyBattle,
  plan: PlanBattle
): Promise<{ rows: number[]; shown: WeeklyBattlePlan }> => {
  const { setup, state } = mustHaveRules(at);
  const shown: WeeklyBattlePlan = {
    at: new Date().toISOString(),
    boss: at.boss ?? "",
    character: at.turn + 1,
    characters: at.characters,
    beaten: at.beaten,
    trophies: at.trophies,
    isAfterReset: at.isOver,
    picks: [],
    end: null,
  };
  if (at.isOver && at.reset.isUsed) {
    return { rows: [], shown };
  }
  const from: BattleState = at.isOver
    ? { ...state, turn: 0, damage: 0, beaten: 0, counts: {} }
    : state;
  const { rows, end } = await plan(setup, from);
  if (at.isOver && end.trophies <= at.trophies) {
    return { rows: [], shown };
  }
  return {
    rows,
    shown: {
      ...shown,
      picks: picksOf(setup, from, rows),
      end: { beaten: end.beaten, trophies: end.trophies },
    },
  };
};
