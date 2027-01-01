// Getting the Sushi Station ready for a mode (#209, #220): open it from
// wherever the character is, MOVE mode off, Tier Vision on.

import type {
  Game,
  Point,
  ReadSlotsRequest,
  SlotRead,
  SlotsRead,
} from "../../../game/game";
import type { CleanupGame } from "../../../game/game-run";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { UPGRADER_UI_MATCHER } from "../../_shared/upgrader/index";
import { closeLavaMessage } from "../../game-nav/lava-message";
import { goTo } from "../../game-nav/location/go-to";
import { findTownLabel } from "../../game-nav/world-7-town";
import { closePanels } from "../../game-nav/world-map";
import { TIER_LABEL } from "./board-reader";
import {
  askBoard,
  askSeen,
  type AsksSushi,
  askSushi,
  askUntil,
  LIVE_SENDS,
} from "./live";
import {
  SUSHI_CLICK_OPTIONS,
  SUSHI_TAB,
  SUSHI_TIERS_OFF,
  SUSHI_TIERS_ON,
  SUSHI_UPGRADE_TAB,
} from "./sushi-station-constants";

export type StationLog = (
  level: "info" | "warn" | "error",
  msg: string
) => void;

/**
 * The station is open when either tab label is seen. Which tab is active is
 * read from the icons (`TAB_REQUEST`): the labels look alike either way.
 */
export const STATION_TABS = {
  sushiTab: { image: SUSHI_TAB, matcher: UPGRADER_UI_MATCHER },
  upgradeTab: { image: SUSHI_UPGRADE_TAB, matcher: UPGRADER_UI_MATCHER },
} as const;

export type StationTab = "sushi" | "upgrade" | "bonus";
const TAB_ORDER: readonly StationTab[] = ["sushi", "upgrade", "bonus"];

/** Each tab's label, where a click opens it (#209). */
export const TAB_POINTS: Readonly<Record<StationTab, Point>> = {
  sushi: { x: 787, y: 70 },
  upgrade: { x: 857, y: 70 },
  bonus: { x: 925, y: 70 },
};

/**
 * One readSlots over the three tab icons (#244). The game draws the active
 * tab's icon at alpha 1 and the others at 0.7 (N.js), so only the active
 * icon has its black outline: pixels under V 40 in its region. The tab
 * labels look alike in both states, so their Targets tell only that the
 * station is open.
 */
export const TAB_REQUEST: ReadSlotsRequest = {
  positions: [
    { x: 789, y: 50 },
    { x: 862, y: 50 },
    { x: 930, y: 50 },
  ],
  label: TIER_LABEL,
  sample: { x: 0, y: 0 },
  region: { width: 50, height: 20, brightV: 40 },
};
const TAB_REGION_PIXELS = 50 * 20;
/** Dark pixels that make an icon the active one; live 52-83 active (hovered or not), 0 inactive. */
export const ACTIVE_TAB_DARK_PIXELS = 25;
/** How long the read after a tab click waits for its icon to turn active. */
export const TAB_SETTLE_MS = 1500;
/**
 * How much longer a tab click not seen in `TAB_SETTLE_MS` is waited for: a
 * game slowed by CPU load opened the UPGRADE tab after the Cook Script had given up on
 * it, and the Cook Script played a Cycle on that tab (#314).
 */
export const TAB_LATE_MS = 2000;
/** Tries to get the SUSHI tab back before the Cycle stops. */
export const SUSHI_TAB_LOOKS = 4;
/** Between two tries for the SUSHI tab. */
export const TAB_POLL_MS = 250;

/** The active tab from a tab read: the icon with the most dark pixels; null when none has enough. */
export const activeTabOf = (read: SlotsRead): StationTab | null => {
  let active: StationTab | null = null;
  let most = ACTIVE_TAB_DARK_PIXELS - 1;
  read.slots.forEach((slot, i) => {
    const dark = TAB_REGION_PIXELS - slot.bright;
    if (dark > most) {
      most = dark;
      active = TAB_ORDER[i] ?? null;
    }
  });
  return active;
};

/** The tab the open station shows now: one read of the tab icons. */
export const activeTab = async (game: Game): Promise<StationTab | null> =>
  activeTabOf(await game.readSlots(TAB_REQUEST));

/** The tab the game says shows, while its icon does not say otherwise. */
const toldTab = (game: Game) =>
  askSeen(
    async () => (await askSushi(game))?.tab ?? null,
    () => activeTab(game),
    TAB_SETTLE_MS
  );

const switchToldTab = async (game: Game, tab: StationTab): Promise<boolean> => {
  for (let sent = 0; sent < LIVE_SENDS; sent++) {
    await game.click(TAB_POINTS[tab]);
    const after = await askUntil(
      () => askSushi(game),
      (live) => live.tab === tab,
      TAB_SETTLE_MS
    );
    if (after === null || after.isDone) {
      break;
    }
  }
  const { told, seen } = await toldTab(game);
  return (told ?? seen) === tab;
};

/**
 * Opens `tab` on the open station: nothing when it is already active, else
 * a click on its label and a wait for its icon to turn active, waited for
 * `TAB_LATE_MS` more when it does not turn in `TAB_SETTLE_MS` (#314). When
 * the game tells its tab (ADR 0123), a click it did not take is sent again.
 */
export const switchTab = async (
  game: Game,
  tab: StationTab
): Promise<boolean> => {
  const now = await toldTab(game);
  if (now.told !== null) {
    return now.told === tab || switchToldTab(game, tab);
  }
  const first = await game.readSlots(TAB_REQUEST);
  if (activeTabOf(first) === tab) {
    return true;
  }
  await game.click(TAB_POINTS[tab]);
  const waitFrom = (previous: SlotsRead, timeoutMs: number) =>
    game.readSlots({
      ...TAB_REQUEST,
      until: {
        previous: previous.slots,
        watch: [TAB_ORDER.indexOf(tab)],
        timeoutMs,
        compare: "pixels",
      },
    });
  const after = await waitFrom(first, TAB_SETTLE_MS);
  if (activeTabOf(after) === tab) {
    return true;
  }
  return activeTabOf(await waitFrom(after, TAB_LATE_MS)) === tab;
};

/**
 * Gets the SUSHI tab back, confirmed by its icon: up to `SUSHI_TAB_LOOKS`
 * tries. False when it did not come back: the Cycle stops rather than act
 * on a screen that is not the Board (#314).
 */
export const returnToSushi = async (
  game: Game,
  token: CancellationToken,
  pause: (ms: number) => Promise<void> = (ms) => Bun.sleep(ms)
): Promise<boolean> => {
  for (let i = 0; i < SUSHI_TAB_LOOKS; i++) {
    token.throwIfCancelled();
    if (await switchTab(game, "sushi")) {
      return true;
    }
    if (i < SUSHI_TAB_LOOKS - 1) {
      await pause(TAB_POLL_MS);
    }
  }
  return false;
};

export const TIER_VISION = {
  tiersOn: { image: SUSHI_TIERS_ON },
  tiersOff: { image: SUSHI_TIERS_OFF },
} as const;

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

export const OPEN_ATTEMPTS = 3;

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
 * Opens the station on its SUSHI tab, the message from Lava closed first
 * (#393: it sits over the label): already open; else a click on the
 * Sushi Station label if the World 7 town shows it (after Escape closes open
 * panels, and a walk to either side); else MAP, WORLD 7, TELEPORT and the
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
