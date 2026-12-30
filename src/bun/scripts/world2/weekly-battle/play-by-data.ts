// The Weekly Battle by the game's own state (ADR 0123): whose turn it is, which
// choices are open, and what each click did. A pick cannot be taken back, so
// each one is read back before the next. What the game does with each click:
// docs/game-data/weekly-battle.md.

import { type BattleState, pick } from "@/shared/weekly-battle/rules";
import type { WeeklyBattlePlan } from "@/types/scripts";
import type { Game, LiveWeeklyBattle, Point } from "../../../game/game";
import { logger } from "../../../utils/logger";
import { sendUntil } from "../../_shared/send-until";
import { mustHaveRules, type PlanBattle, planFrom } from "./plan-from";

const SELECT = "weekly-battle/select";
/** Half a SELECT button: its image is on it when seen this near. */
const BUTTON_REACH = { x: 25, y: 22 } as const;
const POLL_MS = 100;
/** No answer at all for this long: it cannot go on. */
const SILENT_MS = 5000;
/** The panel slides for half a second at most. */
const TAKES_CLICKS_MS = 3000;

export type BattleDeps = {
  game: Pick<Game, "weeklyBattle" | "look" | "waitFor" | "click">;
  /** Throws when the Run is cancelled. */
  wait: (ms: number) => Promise<void>;
  now: () => number;
};

const read = async ({
  game,
  wait,
  now,
}: BattleDeps): Promise<LiveWeeklyBattle> => {
  for (const end = now() + SILENT_MS; ;) {
    const isLast = now() >= end;
    const at = await game.weeklyBattle();
    if (at !== null) {
      if (!at.isOpen) {
        throw new Error("The Weekly Battle is not open");
      }
      return at;
    }
    if (isLast) {
      throw new Error("The game stopped telling of the Weekly Battle");
    }
    await wait(POLL_MS);
  }
};

/** Once the panel takes clicks. */
const readReady = async (deps: BattleDeps): Promise<LiveWeeklyBattle> => {
  for (const end = deps.now() + TAKES_CLICKS_MS; ;) {
    const isLast = deps.now() >= end;
    const at = await read(deps);
    if (at.takesClicks) {
      return at;
    }
    if (isLast) {
      throw new Error("The Weekly Battle takes no clicks");
    }
    await deps.wait(POLL_MS);
  }
};

const isNear = (a: Point, b: Point): boolean =>
  Math.abs(a.x - b.x) <= BUTTON_REACH.x &&
  Math.abs(a.y - b.y) <= BUTTON_REACH.y;

/** The second source (ADR 0123). It also brings the Game window to its size,
 *  which the points are for. */
const mustBeSeen = async (
  { game }: BattleDeps,
  at: Point,
  name: string
): Promise<void> => {
  const seen = await game.waitFor({ image: SELECT });
  if (!seen.some(({ point }) => isNear(point, at))) {
    throw new Error(
      `The game says that ${name} can be clicked, but its button is ${seen.length === 0 ? "not seen" : "seen elsewhere"}`
    );
  }
};

/** Clicks once more only while the game shows that nothing changed. */
const clickUntilChanged = async (
  deps: BattleDeps,
  from: LiveWeeklyBattle,
  to: (at: LiveWeeklyBattle) => Point,
  name: string
): Promise<LiveWeeklyBattle> => {
  let after = from;
  const isDone = await sendUntil(deps, {
    send: async () => {
      const at = await readReady(deps);
      if (at.marks === from.marks) {
        await deps.game.click(to(at));
      }
    },
    isDone: async () => {
      after = await read(deps);
      return after.marks !== from.marks;
    },
  });
  if (!isDone) {
    throw new Error(`The game did not take the click on ${name}`);
  }
  return after;
};

const isSame = (a: number, b: number): boolean =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));

/** The game did what the rules said. If not, the plan is worth nothing, and
 *  each further pick could be a loss. */
const mustBeAsPlanned = (
  after: LiveWeeklyBattle,
  planned: BattleState,
  who: string
): void => {
  const is = after.rules?.state;
  const names = new Set([
    ...Object.keys(planned.counts),
    ...Object.keys(is?.counts ?? {}),
  ]);
  if (
    is === undefined ||
    is.turn !== planned.turn ||
    is.beaten !== planned.beaten ||
    is.trophies !== planned.trophies ||
    !isSame(is.damage, planned.damage) ||
    [...names].some(
      (name) => !isSame(is.counts[name] ?? 0, planned.counts[name] ?? 0)
    )
  ) {
    throw new Error(
      `After the pick of ${who} the battle is not as the plan has it, so nothing more is picked. Run this again to plan anew from here`
    );
  }
};

const makePick = async (
  deps: BattleDeps,
  at: LiveWeeklyBattle,
  { setup, state }: NonNullable<LiveWeeklyBattle["rules"]>,
  row: number
): Promise<void> => {
  const who = `character ${at.turn + 1}`;
  const choice = at.choices[row]!;
  if (at.needsCharacter) {
    throw new Error(
      `Only ${who} can pick now. Change to it, and run this again`
    );
  }
  if (choice.isBlocked) {
    throw new Error(`The planned choice of ${who} is blocked`);
  }
  await mustBeSeen(deps, choice.at, `choice ${row + 1}`);
  const after = await clickUntilChanged(
    deps,
    at,
    ({ choices }) => choices[row]!.at,
    `choice ${row + 1} of ${who}`
  );
  mustBeAsPlanned(after, pick(setup, state, row), who);
  logger.log(`weekly battle - ${who} picked ${row + 1} (${choice.kind})`);
};

/** All three are blocked: the turn can only be passed on. */
const skip = async (deps: BattleDeps, at: LiveWeeklyBattle): Promise<void> => {
  const seen = await deps.game.look({ image: SELECT });
  if (seen.length > 0) {
    throw new Error("The game says that no choice is open, but one is seen");
  }
  await clickUntilChanged(deps, at, ({ skipAt }) => skipAt, "the skip button");
  logger.log(`weekly battle - character ${at.turn + 1} had to pass`);
};

const reset = async (deps: BattleDeps, at: LiveWeeklyBattle): Promise<void> => {
  await mustBeSeen(deps, at.reset.at, "the reset");
  const after = await clickUntilChanged(
    deps,
    at,
    (now) => now.reset.at,
    "the reset"
  );
  if (!after.isNew) {
    throw new Error("The battle did not begin anew after the reset");
  }
  logger.log("weekly battle - reset");
};

/** Plays for the most trophies from wherever the battle stands: to its end,
 *  and once more after the reset of the day if that gives any. */
export const playByData = async (
  deps: BattleDeps,
  tools: {
    plan: PlanBattle;
    /** Told of each plan, and of the battle when nothing is left. */
    onPlan: (plan: WeeklyBattlePlan) => void;
  }
): Promise<void> => {
  let rows: number[] = [];
  let picks = 0;
  for (;;) {
    const at = await readReady(deps);
    if (at.isOver) {
      const next = await planFrom(at, tools.plan);
      tools.onPlan(next.shown);
      if (next.shown.end === null) {
        logger.log(
          `weekly battle - over after ${picks} picks: ${at.beaten} difficulties beaten, ${at.trophies} trophies. ${at.reset.isUsed ? "Today's reset is used" : "The reset would give no more trophies"}`
        );
        return;
      }
      await reset(deps, at);
      rows = [];
      continue;
    }
    if (at.choices.every(({ isBlocked }) => isBlocked)) {
      await skip(deps, at);
      continue;
    }
    if (rows.length === 0) {
      const next = await planFrom(at, tools.plan);
      rows = next.rows;
      tools.onPlan(next.shown);
      logger.log(
        `weekly battle - ${rows.length} picks planned: ${next.shown.end?.beaten} difficulties beaten, ${(next.shown.end?.trophies ?? at.trophies) - at.trophies} more trophies`
      );
    }
    await makePick(deps, at, mustHaveRules(at), rows.shift()!);
    picks++;
  }
};
