// The Emperor's fight, step by step as the screen shows it. His own picture
// tells nothing: he moves, and hits hide him. The HP bar is there for as long
// as the fight's map is, and says "0/893B" once he is dead (N.js).

import type { Game } from "../../../game/game";
import { logger } from "../../../utils/logger";
import { bossHpText } from "../../_shared/game-text";
import { type ReachDeps, reachState } from "../../_shared/reach-state";
import {
  BANNER,
  BANNER_HEADER,
  BOSS_LINE,
  CLIMB_MS,
  ENTER_POINT,
  EXIT_BUTTON_POINT,
  FIGHT_POLL_MS,
  HP_BAR_FACE,
  HP_BAR_FACE_AREA,
  HP_LINE,
  MAP_SHOWS_MS,
  PORTAL_CLICKS,
  PORTAL_POINT,
  PORTAL_SHOWS_MS,
  SILENT_MS,
  STALEMATE_MS,
  STANDS_MS,
  W6_BOSS_MATCHER,
  WALK_MS,
} from "./constants";

const CLIMB_CLICKS = 3;
/** Less than this is no walk. */
const MOVED = 5;

export type FightDeps = Omit<ReachDeps, "game"> & {
  game: Game;
  /** The game itself can be asked: then only it says where the fight is. */
  asksGame?: boolean;
};

type Place = "fight" | "banner" | "castle";

const TARGETS = {
  fight: { image: HP_BAR_FACE, region: HP_BAR_FACE_AREA },
  banner: { image: BANNER_HEADER, matcher: W6_BOSS_MATCHER },
  castle: { image: BANNER, matcher: W6_BOSS_MATCHER },
};

/** The fight's map, the open banner, or the map in front of the castle; null
 *  while the map changes. */
export const readPlace = async ({
  game,
  asksGame,
}: Pick<FightDeps, "game" | "asksGame">): Promise<Place | null> => {
  if (asksGame) {
    const place = (await game.emperor())?.place;
    return place === undefined || place === "elsewhere" ? null : place;
  }
  const seen = await game.look(TARGETS);
  if (seen.fight.length > 0) {
    return "fight";
  }
  if (seen.banner.length > 0) {
    return "banner";
  }
  return seen.castle.length > 0 ? "castle" : null;
};

export const enterFight = async (deps: FightDeps): Promise<void> => {
  if (deps.asksGame) {
    const header = await deps.game.waitFor(TARGETS.banner);
    if (header.length === 0) {
      throw new Error("The game has the banner open, but it is not seen");
    }
  }
  const { answer } = await reachState(deps, {
    read: () => readPlace(deps),
    isThere: (place) => place === "fight",
    from: "banner",
    click: ENTER_POINT,
    showsMs: MAP_SHOWS_MS,
  });
  if (answer !== "there") {
    throw new Error(
      "The Emperor's fight did not open. ENTER does not work in Tempest Form"
    );
  }
  logger.log("In the Emperor's fight");
};

/** Up the line, by where the game has the character. AUTO is off, so nothing
 *  else moves it. */
const climbByData = async ({ game, wait, now }: FightDeps): Promise<void> => {
  const start = (await game.emperor())?.player;
  if (!start) {
    throw new Error("The game does not tell where the character is");
  }
  for (let i = 0; i < CLIMB_CLICKS; i++) {
    const line = await game.clickWhenSeen({
      image: BOSS_LINE,
      matcher: W6_BOSS_MATCHER,
    });
    if (line === null) {
      throw new Error("Boss line not found");
    }
    let last = start;
    let stoodSince = now();
    for (const end = now() + WALK_MS; now() < end;) {
      await wait(FIGHT_POLL_MS);
      const at = (await game.emperor())?.player;
      if (!at || at.x !== last.x || at.y !== last.y) {
        last = at ?? last;
        stoodSince = now();
        continue;
      }
      const hasMoved =
        Math.abs(at.x - start.x) + Math.abs(at.y - start.y) > MOVED;
      const stood = now() - stoodSince;
      if (hasMoved && stood >= STANDS_MS) {
        logger.log("On the line");
        return;
      }
      if (!hasMoved && stood >= CLIMB_MS) {
        break;
      }
    }
    logger.warn("The character did not get to the line");
  }
  // The try is paid for: the fight can still be won from here.
  logger.warn("Fighting without being on the line");
};

export const climbLine = async (deps: FightDeps): Promise<void> => {
  if (deps.asksGame) {
    return climbByData(deps);
  }
  const { game, wait } = deps;
  const line = await game.clickWhenSeen({
    image: BOSS_LINE,
    matcher: W6_BOSS_MATCHER,
  });
  if (line === null) {
    throw new Error("Boss line not found");
  }
  await wait(CLIMB_MS);
};

const isDead = async (game: Game): Promise<boolean> =>
  /^0\/\d/.test((await game.readText(bossHpText(HP_LINE))).text);

/** The fight goes on, but he is not being worn down. */
export class StalemateError extends Error {}

/** A kill adds one to the game's count of them. */
const waitForKillByData = async (
  { game, wait, now }: FightDeps,
  killsBefore: number
): Promise<number> => {
  let toldAt = now();
  let lowest = Number.POSITIVE_INFINITY;
  let lowestAt = now();
  for (;;) {
    const emperor = await game.emperor();
    if (emperor !== null) {
      // After a gap, as when the PC slept, the time says nothing of the fight.
      if (now() - toldAt >= SILENT_MS) {
        lowestAt = now();
      }
      toldAt = now();
      if (emperor.kills > killsBefore) {
        logger.log("The Emperor is dead: the game counted the kill");
        return toldAt;
      }
      if (emperor.place !== "fight") {
        throw new Error("The fight ended without a kill");
      }
      if (emperor.hp === null || emperor.hp < lowest) {
        lowest = emperor.hp ?? lowest;
        lowestAt = now();
      } else if (now() - lowestAt >= STALEMATE_MS) {
        throw new StalemateError(
          `The Emperor heals as fast as he is hurt: no new low of his health for ${STALEMATE_MS / 60_000} minutes`
        );
      }
    } else if (now() - toldAt >= SILENT_MS) {
      throw new Error("The game no longer tells of the fight");
    }
    await wait(FIGHT_POLL_MS);
  }
};

/** Answers when he died, in epoch ms. There is no limit while his health goes
 *  down: pushing can take long. It stops when the fight's map is left without a
 *  kill, and with a StalemateError when the game tells that he is not being worn
 *  down. The bar's digits alone are too coarse, and misread too often, for that. */
export const waitForKill = async (
  deps: FightDeps,
  killsBefore: number | null = null
): Promise<number> => {
  if (killsBefore !== null) {
    logger.log("Waiting for the game to count the kill...");
    return waitForKillByData(deps, killsBefore);
  }
  const { game, wait, now } = deps;
  logger.log("Waiting for the Emperor's HP to reach 0...");
  let deadAt: number | null = null;
  let isGone = false;
  for (;;) {
    if (await isDead(game)) {
      // Twice, so that no single odd Frame ends the fight.
      if (deadAt !== null) {
        logger.log("The Emperor is dead: his HP is 0");
        return deadAt;
      }
      deadAt = now();
    } else {
      deadAt = null;
      const place = await readPlace({ game });
      const isBack = place === "banner" || place === "castle";
      if (isBack && isGone) {
        throw new Error("The fight ended without a kill");
      }
      isGone = isBack;
    }
    await wait(FIGHT_POLL_MS);
  }
};

export const leaveFight = async (deps: FightDeps): Promise<void> => {
  const { game } = deps;
  await game.click(EXIT_BUTTON_POINT);
  const { answer } = await reachState(deps, {
    read: async () => {
      const place = await readPlace(deps);
      return place === null ? null : place === "fight" ? "fight" : "out";
    },
    isThere: (place) => place === "out",
    from: "fight",
    click: PORTAL_POINT,
    showsMs: PORTAL_SHOWS_MS,
    maxClicks: PORTAL_CLICKS,
  });
  if (answer !== "there") {
    throw new Error("The Emperor's fight was not left");
  }
  logger.log("Back in front of the castle");
};
