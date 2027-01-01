// MOVE mode of the Sushi Station (#209): read, and turned off. Apart from
// station.ts, as the way out of the station needs it too and station.ts goes
// through the ways (ADR 0200).

import type { Point, ReadSlotsRequest, SlotRead } from "../../../game/game";
import type { CleanupGame } from "../../../game/game-run";
import { TIER_LABEL } from "./board-reader";
import {
  askBoard,
  askSeen,
  type AsksSushi,
  askUntil,
  LIVE_SENDS,
} from "./live";
import { SUSHI_CLICK_OPTIONS } from "./sushi-station-constants";

export type StationLog = (
  level: "info" | "warn" | "error",
  msg: string
) => void;

/** The MOVE glove and the pixel that tells on from off (#209). */
export const GLOVE: Point = { x: 780, y: 140 };
const GLOVE_PIXEL: Point = { x: 770, y: 135 };

/** One readSlots on the glove pixel: its HSV is all that is used. */
export const GLOVE_REQUEST: ReadSlotsRequest = {
  positions: [GLOVE_PIXEL],
  label: TIER_LABEL,
  sample: { x: 0, y: 0 },
  region: { width: 1, height: 1, brightV: 255 },
};

export type MoveMode = "on" | "off" | "absent";

/**
 * MOVE from the glove pixel: on `(255,137,130)` pale pink, off `(239,74,67)`
 * saturated red (#209); anything else, no glove (Movement Mittens not owned).
 * HSV in OpenCV's scale: on S ~125, off S ~183.
 */
export const moveModeOf = (read: SlotRead): MoveMode => {
  const { h, s, v } = read.hsv;
  const red = h <= 10 || h >= 170;
  if (!red || v < 200 || s < 90) {
    return "absent";
  }
  return s >= 155 ? "off" : "on";
};

const seeMove = async (game: CleanupGame): Promise<MoveMode> => {
  const read = await game.readSlots(GLOVE_REQUEST);
  return moveModeOf(read.slots[0]!);
};

const askMove = async (game: CleanupGame & AsksSushi) => {
  const live = await askBoard(game);
  return live === null ? null : live.isMoveOn ? "on" : "off";
};

/**
 * MOVE mode as the glove pixel shows it now, once the game does not say
 * otherwise. Without a glove there is no mode to turn on, whatever the game
 * says.
 */
export const readMove = async (
  game: CleanupGame & AsksSushi
): Promise<MoveMode> => {
  const { told, seen } = await askSeen<MoveMode>(
    () => askMove(game),
    () => seeMove(game),
    GLOVE_SETTLE_MS,
    (mode, shown) => mode === shown || shown === "absent"
  );
  return seen ?? told ?? seeMove(game);
};

/**
 * How long the read after a glove click waits for the glove to change. Live
 * (#244) the read right after the click still showed the old state, and the
 * glove changed within ~300 ms.
 */
export const GLOVE_SETTLE_MS = 1500;

/**
 * MOVE mode after a click on the glove: read at once, and when that does not
 * show `want` yet, wait up to `GLOVE_SETTLE_MS` for the glove pixel to change.
 */
export const readMoveAfterClick = async (
  game: CleanupGame & AsksSushi,
  want: Exclude<MoveMode, "absent">
): Promise<MoveMode> => {
  const told = await askUntil(
    () => askBoard(game),
    ({ isMoveOn }) => isMoveOn === (want === "on"),
    GLOVE_SETTLE_MS
  );
  if (told !== null) {
    return told.isDone ? readMove(game) : want === "on" ? "off" : "on";
  }
  const first = await game.readSlots(GLOVE_REQUEST);
  const now = moveModeOf(first.slots[0]!);
  if (now === want) {
    return now;
  }
  const later = await game.readSlots({
    ...GLOVE_REQUEST,
    until: {
      previous: first.slots,
      watch: [0],
      timeoutMs: GLOVE_SETTLE_MS,
    },
  });
  return moveModeOf(later.slots[0]!);
};

/**
 * Clicks the glove and answers the mode after it. A click the game says it did
 * not take is sent again; by the image alone it is sent once.
 */
export const clickGlove = async (
  game: CleanupGame & AsksSushi,
  want: Exclude<MoveMode, "absent">
): Promise<MoveMode> => {
  for (let sent = 1; ; sent++) {
    await game.click(GLOVE, SUSHI_CLICK_OPTIONS);
    const mode = await readMoveAfterClick(game, want);
    if (
      mode === want ||
      sent >= LIVE_SENDS ||
      [null, want].includes(await askMove(game))
    ) {
      return mode;
    }
  }
};

/**
 * Turns MOVE mode off when the glove shows it on; false if it stays on.
 * Takes a cleanup Game too, so a cancelled Run can still turn it off.
 */
export const turnMoveOff = async (
  game: CleanupGame & AsksSushi,
  log: StationLog,
  why = "the glove showed MOVE mode on"
): Promise<boolean> => {
  if ((await readMove(game)) !== "on") {
    return true;
  }
  if ((await clickGlove(game, "off")) === "on") {
    log("error", "stop — MOVE mode stayed on after a click on the glove");
    return false;
  }
  log("info", `MOVE off — ${why}`);
  return true;
};
