// Getting the Sushi Station ready for a mode (#209, #220): open it from
// wherever the character is, MOVE mode off, Tier Vision on.

import type { Game } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { closeLavaMessage } from "../../game-nav/lava-message";
import { goTo } from "../../game-nav/location/go-to";
import { findTownLabel } from "../../game-nav/world-7-town";
import { closePanels } from "../../game-nav/world-map";
import { askBoard, askUntil, LIVE_SENDS } from "./live";
import { type StationLog } from "./move-mode";
import { STATION_TABS, switchTab, TAB_SETTLE_MS } from "./station-tabs";
import { SUSHI_TIERS_OFF, SUSHI_TIERS_ON } from "./sushi-station-constants";

export {
  GLOVE,
  GLOVE_REQUEST,
  type MoveMode,
  moveModeOf,
  readMove,
  GLOVE_SETTLE_MS,
  readMoveAfterClick,
  clickGlove,
  turnMoveOff,
  type StationLog,
} from "./move-mode";

export {
  activeTab,
  activeTabOf,
  ACTIVE_TAB_DARK_PIXELS,
  returnToSushi,
  STATION_TABS,
  type StationTab,
  SUSHI_TAB_LOOKS,
  switchTab,
  TAB_LATE_MS,
  TAB_POINTS,
  TAB_POLL_MS,
  TAB_REQUEST,
  TAB_SETTLE_MS,
} from "./station-tabs";

export const TIER_VISION = {
  tiersOn: { image: SUSHI_TIERS_ON },
  tiersOff: { image: SUSHI_TIERS_OFF },
} as const;

export const OPEN_ATTEMPTS = 3;

/**
 * Opens the station on its SUSHI tab, the message from Lava closed first
 * (#393: it sits over the label): already open; else a click on the
 * Sushi Station label if the World 7 town shows it (after Escape closes open
 * panels, and a walk to either side); else a teleport to that town and the
 * label. Gives up after `OPEN_ATTEMPTS`.
 *
 * With the game's debug port the way is planned by the game's own state first
 * (ADR 0123); the images are the way when that cannot tell or did not get
 * there, and always have the last word on what is open.
 */
export const openStation = async (
  game: Game,
  token: CancellationToken,
  log: StationLog
): Promise<boolean> => {
  const tabs = async (): Promise<boolean> => {
    const seen = await game.look(STATION_TABS);
    if (seen.sushiTab.length === 0 && seen.upgradeTab.length === 0) {
      return false;
    }
    return switchTab(game, "sushi");
  };

  const trip = await goTo(
    {
      game,
      log,
      wait: (ms) => delay(ms, token),
      now: Date.now,
      closeMessage: () => closeLavaMessage(game, token, log),
      closePanels: () => closePanels(game, token, log),
    },
    "sushi station"
  );
  if (trip === "barred") {
    return false;
  }
  if (trip === "there") {
    await game.waitFor(STATION_TABS);
    if (await tabs()) {
      log("info", "station opened — by the game's own state");
      return true;
    }
    log("warn", "the game says the station is open, but its tabs are not seen");
  } else if (trip === "failed") {
    log("warn", "going by the images instead");
  }

  const reasons: string[] = [];
  for (let attempt = 1; attempt <= OPEN_ATTEMPTS; attempt++) {
    await closeLavaMessage(game, token, log);
    if (await tabs()) {
      return true;
    }
    const label = await findTownLabel(game, token, log, {
      walks: attempt === 1,
    });
    if (typeof label === "string") {
      reasons.push(`attempt ${attempt}: ${label}`);
      continue;
    }
    await game.click(label);
    const opened = await game.waitFor(STATION_TABS);
    if (
      (opened.sushiTab.length > 0 || opened.upgradeTab.length > 0) &&
      (await tabs())
    ) {
      log("info", `station opened — attempt ${attempt}`);
      return true;
    }
    reasons.push(`attempt ${attempt}: the station did not open`);
  }
  log(
    "error",
    `stop — the Sushi Station did not open in ${OPEN_ATTEMPTS} attempts (${reasons.join("; ")})`
  );
  return false;
};

/** Escapes at most until the station is seen closed. */
export const CLOSE_TRIES = 3;

/**
 * Closes the station and any panel over it, seen by its tabs: an Escape can
 * get lost, or close only a panel over the station. Throws when it stays open;
 * false when the game menu does.
 */
export const closeStation = async (
  game: Game,
  token: CancellationToken,
  log: StationLog
): Promise<boolean> => {
  for (let tries = 0; tries < CLOSE_TRIES; tries++) {
    const isClear = await closePanels(game, token, log);
    const seen = await game.look(STATION_TABS);
    if (seen.sushiTab.length === 0 && seen.upgradeTab.length === 0) {
      return isClear;
    }
  }
  throw new Error(
    `the Sushi Station is still open after ${CLOSE_TRIES} Escapes`
  );
};

/**
 * Turns Tier Vision on when its button shows it off; false if it will not.
 * `why` is the reason logged with the click.
 */
export const turnTierVisionOn = async (
  game: Game,
  log: StationLog,
  why = "its button showed it off"
): Promise<boolean> => {
  const seen = await game.look(TIER_VISION);
  const off = seen.tiersOff[0];
  if (off === undefined) {
    if (seen.tiersOn.length > 0 || (await askBoard(game))?.isTierVisionOn) {
      return true;
    }
    log("error", "stop — the Tier Vision button is not in view");
    return false;
  }
  const isOn = async (): Promise<boolean> =>
    (await game.look(TIER_VISION)).tiersOn.length > 0;
  let told: Awaited<ReturnType<typeof askUntil>> = null;
  for (let sent = 0; sent < LIVE_SENDS; sent++) {
    // The game says it is on already: the button has not been drawn yet.
    if ((await askBoard(game))?.isTierVisionOn !== true) {
      await game.click(off.point);
    }
    told = await askUntil(
      () => askBoard(game),
      (live) => live.isTierVisionOn,
      TAB_SETTLE_MS
    );
    if (told === null || told.isDone) {
      break;
    }
  }
  if (told === null ? !(await isOn()) : !told.isDone) {
    log("error", "stop — Tier Vision did not turn on");
    return false;
  }
  log("info", `Tier Vision on — ${why}`);
  return true;
};
