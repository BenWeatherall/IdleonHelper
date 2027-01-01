// Summoning matches by the game's own state (ADR 0123): it tells when a match
// can be begun, when it is won or lost, and when the chest takes a click. A
// match takes a try, which only a win gives back, so none is begun again after
// a loss. What the game does with each click: docs/game-data/summoning.md.

import type { Game, LiveSummoning, Point } from "../../../game/game";
import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import { logger } from "../../../utils/logger";
import { goInside } from "../../_shared/route/inside";
import { sendUntil } from "../../_shared/send-until";
import { insideSummoning } from "./inside";
import {
  BEGIN_MATCH,
  CHEST_CLICK_DELAY_MS,
  CLICK_SPEED_PRESET,
  CLICK_X,
  INFINITY_ICON,
  MIN_Y_SPACING,
  UI_MATCHER,
} from "./summoning-constants";
import { jitteredYs } from "./summoning-helpers";

type Box = { left: number; right: number; top: number; bottom: number };

/** Where the game takes the clicks, in a Frame. */
const BEGIN: Box = { left: 365, right: 489, top: 48, bottom: 80 };
const ENDLESS: Box = { left: 660, right: 800, top: 43, bottom: 78 };
const CLOSE: Box = { left: 880, right: 950, top: 32, bottom: 57 };
/** The chest takes a click anywhere; this is on it. */
const CHEST: Point = { x: 474, y: 194 };

/** Fewer than the images' way: the game is asked after each. */
const CLICKS = 10;
/** Off the edges of the rows, where the game no longer counts a click. */
const ROW_INSET = 4;
const POLL_MS = 100;
/** No answer at all for this long: it cannot go on. */
const SILENT_MS = 5000;
/** From the win until the chest takes clicks: 5.1 s by the game's code. */
const CHEST_COMES_MS = 20_000;
/** To open the chest and get back to the opponents. */
const COLLECTS_MS = 30_000;
/** The game may close the opponents right after it goes back to them. */
const SETTLES_MS = 1000;
const SAYS_EVERY_MS = 30_000;

export type MatchDeps = {
  game: Pick<Game, "summoning" | "waitFor" | "click" | "clickAll">;
  /** Throws when the Run is cancelled. */
  wait: (ms: number) => Promise<void>;
  now: () => number;
};
export type EndlessDeps = MatchDeps & {
  /** Opens Summoning from wherever the character is. */
  open: () => Promise<void>;
};

const middleOf = ({ left, right, top, bottom }: Box): Point => ({
  x: Math.round((left + right) / 2),
  y: Math.round((top + bottom) / 2),
});

/** Reads until it is so; throws when the game stopped answering. The last read
 *  otherwise. */
const readUntil = async (
  { game, wait, now }: MatchDeps,
  isSo: (at: LiveSummoning) => boolean,
  forMs: number
): Promise<LiveSummoning> => {
  let answeredAt = now();
  for (const end = answeredAt + forMs; ;) {
    const isLast = now() >= end;
    const at = await game.summoning();
    if (at !== null) {
      answeredAt = now();
      if (isLast || isSo(at)) {
        return at;
      }
    } else if (now() - answeredAt >= SILENT_MS) {
      throw new Error("The game stopped telling of Summoning");
    }
    await wait(POLL_MS);
  }
};
const readNow = (deps: MatchDeps): Promise<LiveSummoning> =>
  readUntil(deps, () => true, 0);

/** The second source (ADR 0123): the button is seen where the game takes its
 *  click. It also brings the Game window to its size, which the points are
 *  for. */
const mustBeSeen = async (
  { game }: MatchDeps,
  image: string,
  box: Box,
  name: string
): Promise<void> => {
  const seen = await game.waitFor({ image, matcher: UI_MATCHER });
  const isThere = seen.some(
    ({ point: { x, y } }) =>
      x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
  );
  if (!isThere) {
    throw new Error(
      `The game says that ${name} can be clicked, but it is ${seen.length === 0 ? "not seen" : "seen elsewhere"}`
    );
  }
};

const mustHaveTries = ({ tries }: LiveSummoning): void => {
  if (tries !== null && tries < 1) {
    // The game would open the Gem Shop at a click.
    throw new Error("No Summoning match left to begin");
  }
};

/** Each click only where the game still takes it, after the button was seen. */
const inside = (deps: MatchDeps) =>
  insideSummoning(() => readNow(deps), {
    clickEndless: async () => {
      const before = await readNow(deps);
      if (!before.hasEndless) {
        throw new Error("Endless Summoning is not unlocked");
      }
      mustHaveTries(before);
      await mustBeSeen(deps, INFINITY_ICON, ENDLESS, "Endless");
      const now = await readNow(deps);
      if (now.screen === "opponents" && now.isEndless === before.isEndless) {
        await deps.game.click(middleOf(ENDLESS));
      }
    },
    clickClose: async () => {
      await mustBeSeen(deps, BEGIN_MATCH, BEGIN, "Begin Match");
      const now = await readNow(deps);
      if (now.screen === "board" && now.phase === "ready") {
        await deps.game.click(middleOf(CLOSE));
      }
    },
  });

const openEndless = async (deps: MatchDeps): Promise<void> => {
  const { answer } = await goInside(deps, inside(deps), {
    screen: "board",
    opponent: "Endless",
  });
  if (answer !== "there") {
    throw new Error("Endless did not open");
  }
};

const leaveBoard = async (deps: MatchDeps): Promise<void> => {
  const { answer } = await goInside(deps, inside(deps), {
    screen: ["closed", "opponents"],
  });
  if (answer !== "there") {
    throw new Error("The other opponent's board did not close");
  }
};

const begin = async (deps: MatchDeps): Promise<void> => {
  mustHaveTries(await readNow(deps));
  await mustBeSeen(deps, BEGIN_MATCH, BEGIN, "Begin Match");
  const isBegun = await sendUntil(deps, {
    send: async () => {
      const now = await readNow(deps);
      if (now.screen === "board" && now.phase === "ready") {
        await deps.game.click(middleOf(BEGIN));
      }
    },
    isDone: async () => (await readNow(deps)).phase !== "ready",
  });
  if (!isBegun) {
    throw new Error("The match did not begin");
  }
  logger.log("summoning - the match began");
};

/** Places units until the match is over. */
const fight = async (deps: MatchDeps): Promise<"won" | "lost"> => {
  const { game, now } = deps;
  const options = getClickOptionsFromPreset(CLICK_SPEED_PRESET);
  let saidAt = now();
  for (;;) {
    const { screen, phase, health, rows } = await readNow(deps);
    if (screen !== "board") {
      throw new Error("The Summoning board was closed during the match");
    }
    if (phase !== "fight") {
      // After a loss the board is ready again within seconds.
      return phase === "lost" || phase === "ready" ? "lost" : "won";
    }
    if (now() - saidAt >= SAYS_EVERY_MS) {
      saidAt = now();
      logger.log(
        `summoning - health: ${health.mine} mine, ${health.theirs} theirs`
      );
    }
    const ys = jitteredYs(
      rows.top + ROW_INSET,
      rows.bottom - ROW_INSET,
      CLICKS,
      MIN_Y_SPACING
    );
    await game.clickAll(
      ys.map((y) => ({ x: CLICK_X, y })),
      options
    );
    // Lets a stop come through between two batches.
    await deps.wait(0);
  }
};

const playToEnd = async (deps: MatchDeps): Promise<void> => {
  if ((await fight(deps)) === "won") {
    logger.log("summoning - won");
    return;
  }
  const { tries } = await readNow(deps);
  throw new Error(
    `The match was lost${tries === null ? "" : `; ${tries} left to begin`}. Stopped, since each loss takes one`
  );
};

/** Opens the chest and leaves the board. The game goes back to the opponents,
 *  and closes them at once unless the character stands left of the table
 *  (docs/game-data/summoning.md). */
const collect = async (deps: MatchDeps): Promise<void> => {
  const { game, wait, now } = deps;
  let isLeaving = false;
  for (const end = now() + COLLECTS_MS; now() < end;) {
    const { screen, phase } = await readNow(deps);
    if (screen === "opponents" || (isLeaving && screen === null)) {
      await wait(SETTLES_MS);
      return;
    }
    isLeaving ||= phase === "done";
    if (screen === "board" && (phase === "chest" || phase === "done")) {
      await game.click(CHEST);
      await wait(CHEST_CLICK_DELAY_MS);
    } else {
      await wait(POLL_MS);
    }
  }
  throw new Error("The chest was not collected");
};

/** The match on the board that is open; the chest is left to the user. */
export const playOneByData = async (deps: MatchDeps): Promise<void> => {
  const { screen, phase } = await readNow(deps);
  if (screen !== "board") {
    throw new Error("Open an opponent's board first");
  }
  if (phase !== "ready" && phase !== "fight") {
    throw new Error("The match on the board is over already");
  }
  if (phase === "ready") {
    await begin(deps);
  }
  await playToEnd(deps);
  await readUntil(deps, (at) => at.phase === "chest", CHEST_COMES_MS);
  logger.log("summoning - the chest is there, and left to you");
};

/** Endless matches one after another, until a loss or a stop. */
export const playEndlessByData = async (deps: EndlessDeps): Promise<never> => {
  let isOpened = false;
  for (;;) {
    const at = await readNow(deps);
    if (at.screen === null) {
      if (isOpened) {
        throw new Error("Summoning was closed");
      }
      await deps.open();
      const opened = await readUntil(
        deps,
        ({ screen }) => screen !== null,
        SILENT_MS
      );
      if (opened.screen === null) {
        throw new Error("Summoning did not open");
      }
      isOpened = true;
      continue;
    }
    if (at.screen === "opponents") {
      isOpened = true;
      await openEndless(deps);
      continue;
    }
    if (!at.isEndless) {
      if (at.phase !== "ready") {
        throw new Error("A match against another opponent is on");
      }
      await leaveBoard(deps);
      isOpened = false;
      continue;
    }
    isOpened = true;
    if (at.phase === "ready") {
      logger.log(`summoning - Endless, after ${at.endlessWins} wins`);
      await begin(deps);
      await playToEnd(deps);
    } else if (at.phase === "fight") {
      await playToEnd(deps);
    } else if (at.phase === "lost") {
      throw new Error("The match on the board was lost");
    }
    await collect(deps);
    logger.log("summoning - chest collected");
    isOpened = false;
  }
};
