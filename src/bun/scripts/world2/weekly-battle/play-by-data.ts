// The Weekly Battle by the game's own state (ADR 0080): whose turn it is, which
// choices are open, and what each click did. A pick cannot be taken back, so
// each one is read back before the next. What the game does with each click:
// docs/game-data/weekly-battle.md.

import type { Game, LiveWeeklyBattle, Point } from "../../../game/game";
import { logger } from "../../../utils/logger";
import { sendUntil } from "../../_shared/send-until";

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

/** Stops before any input: a Run with no steps would still use up the reset of
 *  the day. */
export const mustBeSteps = (steps: readonly number[]): void => {
  if (steps.length === 0) {
    throw new Error("There are no steps to play for this week's boss");
  }
  const wrong = steps.find((step) => ![1, 2, 3].includes(step));
  if (wrong !== undefined) {
    throw new Error(`Invalid step number: ${wrong}. Expected 1, 2, or 3`);
  }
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

/** The second source (ADR 0080). It also brings the Game window to its size,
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

const pick = async (
  deps: BattleDeps,
  at: LiveWeeklyBattle,
  step: number
): Promise<void> => {
  const who = `character ${at.turn + 1}`;
  const choice = at.choices[step - 1]!;
  if (at.needsCharacter) {
    throw new Error(
      `Only ${who} can pick now. Change to it, and go on by hand`
    );
  }
  if (choice.isBlocked) {
    throw new Error(
      `Choice ${step} is blocked for ${who}, so the steps do not fit this battle`
    );
  }
  await mustBeSeen(deps, choice.at, `choice ${step}`);
  const after = await clickUntilChanged(
    deps,
    at,
    ({ choices }) => choices[step - 1]!.at,
    `choice ${step} of ${who}`
  );
  if (after.turn !== choice.leadsTo) {
    throw new Error(
      `After choice ${step} of ${who} it is the turn of character ${after.turn + 1}, not ${choice.leadsTo + 1}`
    );
  }
  logger.log(`weekly battle - ${who} picked ${step} (${choice.kind})`);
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

/** The steps from the first turn to the last. A battle that is over is reset
 *  first, once a day; one that has begun is left alone. */
export const playByData = async (
  deps: BattleDeps,
  steps: readonly number[]
): Promise<void> => {
  mustBeSteps(steps);
  const start = await readReady(deps);
  if (start.isOver) {
    if (start.reset.isUsed) {
      logger.log("weekly battle - over, and today's reset is used");
      return;
    }
    await mustBeSeen(deps, start.reset.at, "the reset");
    const after = await clickUntilChanged(
      deps,
      start,
      ({ reset }) => reset.at,
      "the reset"
    );
    if (!after.isNew) {
      throw new Error("The battle did not begin anew after the reset");
    }
    logger.log("weekly battle - reset");
  } else if (!start.isNew) {
    throw new Error(
      `The battle has begun already: it is the turn of character ${start.turn + 1} of ${start.characters}. The steps are for a new one, so finish this one by hand first`
    );
  }
  let made = 0;
  for (const step of steps) {
    let at = await readReady(deps);
    while (!at.isOver && at.choices.every(({ isBlocked }) => isBlocked)) {
      await skip(deps, at);
      at = await readReady(deps);
    }
    if (at.isOver) {
      logger.warn(
        `weekly battle - over after ${made} of ${steps.length} steps`
      );
      break;
    }
    await pick(deps, at, step);
    made++;
  }
  const { beaten, turn, characters, isOver } = await read(deps);
  logger.log(
    `weekly battle - ${made} picks made, ${beaten} difficulties beaten${isOver ? "" : `, ${characters - turn} characters still to pick`}`
  );
};
