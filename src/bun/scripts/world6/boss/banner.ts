import type { Game } from "../../../game/game";
import { logger } from "../../../utils/logger";
import { reachState } from "../../_shared/reach-state";
import { openByData } from "../../game-nav/open-by-data";
import {
  ATTEMPTS_LEFT,
  ATTEMPTS_LINE,
  BANNER,
  BANNER_HEADER,
  BANNER_RESET,
  RESET_AGAIN,
  W6_BOSS_MATCHER,
  WALK_MS,
} from "./constants";
import type { FightDeps } from "./emperor-fight";

const BANNER_CLICKS = 3;

const header = { image: BANNER_HEADER, matcher: W6_BOSS_MATCHER };
const banner = { image: BANNER, matcher: W6_BOSS_MATCHER };
const attemptsLeft = {
  image: ATTEMPTS_LEFT,
  matcher: W6_BOSS_MATCHER,
  region: ATTEMPTS_LINE,
};
const resetAgain = { ...attemptsLeft, image: RESET_AGAIN };
const reset = { image: BANNER_RESET, matcher: W6_BOSS_MATCHER };

/** By the way to it (ADR 0200), which uses no teleport up; else the click goes
 *  to where its image is. It opens once the character has walked there. */
export const openBannerByData = async (deps: FightDeps): Promise<void> => {
  const { game } = deps;
  if ((await game.emperor())?.place !== "banner") {
    const trip = await openByData(game, "emperor", { ...deps, mayUse: 0 });
    if (trip === "there") {
      logger.log("W6 Boss Banner opened");
      return;
    }
    if (trip === "barred") {
      throw new Error("There is no way to the Emperor's banner from here");
    }
  }
  for (let i = 0; i < BANNER_CLICKS; i++) {
    const place = (await game.emperor())?.place;
    if (place === "banner") {
      return;
    }
    const [seen] = await game.waitFor(banner);
    if (!seen) {
      throw new Error("The Emperor's banner is not in view");
    }
    const { answer } = await reachState(deps, {
      read: async () => (await game.emperor())?.place ?? null,
      isThere: (now) => now === "banner",
      from: "castle",
      click: seen.point,
      showsMs: WALK_MS,
      maxClicks: 1,
    });
    if (answer === "there") {
      logger.log("W6 Boss Banner opened");
      return;
    }
    logger.warn("The click on the banner did not land");
  }
  throw new Error("The Emperor's banner did not open");
};

export const openBossBanner = async (game: Game): Promise<boolean> => {
  logger.log("Looking for W6 Boss Banner...");

  const initial = await game.look({ header, banner });

  if (initial.header.length > 0) {
    logger.log("W6 Boss Banner already open");
    return true;
  }

  if (initial.banner.length === 0) {
    logger.error("W6 Boss Banner button not found in mask");
    return false;
  }

  await game.click(initial.banner[0]!.point);
  logger.log("Clicked W6 Boss Banner");

  const confirmed = await game.waitFor(header);

  if (confirmed.length > 0) {
    logger.log("W6 Boss Banner opened");
    return true;
  }

  logger.error("W6 Boss Banner did not open after click");
  return false;
};

type ResetState = "rest" | "again";

const readReset = async (game: Game): Promise<ResetState | null> => {
  const seen = await game.look({ rest: attemptsLeft, again: resetAgain });
  if (seen.again.length > 0) {
    return "again";
  }
  return seen.rest.length > 0 ? "rest" : null;
};

/**
 * Takes one Showdown off, and answers only when the banner shows that it did:
 * the first click on RESET asks "Click again to lower current Showdown by
 * one", and only the click that answers it brings the line of attempts back.
 */
export const lowerShowdown = async (
  game: Game,
  wait: (ms: number) => Promise<void>,
  now: () => number = Date.now
): Promise<boolean> => {
  const kills = (await game.emperor())?.kills ?? null;
  if (kills === 0) {
    logger.log("The Showdown is at its lowest");
    return true;
  }
  const [button] = await game.waitFor(reset);
  if (button === undefined) {
    logger.error("Banner reset button not found");
    return false;
  }
  const deps = { game, wait, now };
  const click = button.point;
  const read = () => readReset(game);
  const asked = await reachState(deps, {
    read,
    isThere: (state) => state === "again",
    from: "rest",
    click,
  });
  if (asked.answer !== "there") {
    logger.error("The banner does not ask to click reset again");
    return false;
  }
  // The game's own count says it, where it can be asked: never one too many.
  const readLowered = async (): Promise<ResetState | null> => {
    const left = (await game.emperor())?.kills ?? null;
    if (kills !== null && left === kills - 1) {
      return "rest";
    }
    return left === kills && (await read()) === "again" ? "again" : null;
  };
  const lowered = await reachState(deps, {
    read: kills === null ? read : readLowered,
    isThere: (state) => state === "rest",
    from: "again",
    click,
  });
  if (lowered.answer !== "there") {
    logger.error("The banner does not show that the Showdown was lowered");
    return false;
  }
  logger.log("The Showdown is lowered by one");
  return true;
};
