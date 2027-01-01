// The tabs of the open Sushi Station (#244), apart from station.ts, as the way
// out of the station needs them too and station.ts goes through the ways (ADR
// 0200).

import type {
  Game,
  Point,
  ReadSlotsRequest,
  SlotsRead,
} from "../../../game/game";
import type { CancellationToken } from "../../../utils/cancellation-token";
import { UPGRADER_UI_MATCHER } from "../../_shared/upgrader/upgrader-constants";
import { TIER_LABEL } from "./board-reader";
import { askSeen, askSushi, askUntil, LIVE_SENDS } from "./live";
import { SUSHI_TAB, SUSHI_UPGRADE_TAB } from "./sushi-station-constants";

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
export const toldTab = (game: Game) =>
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
