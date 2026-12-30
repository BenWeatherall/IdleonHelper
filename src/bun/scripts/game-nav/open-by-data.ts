// Opens the panels that many Scripts start from, planned by what the game says
// of itself (ADR 0123). The game's data names the open screen and the place of
// each button, and the button's image must be seen there before a click. The
// Codex and its Quick Ref tab take the place of whatever is open, so this works
// from any map and any known screen.

import type {
  BarButton,
  Game,
  LiveWhereabouts,
  Point,
  Target,
} from "../../game/game";
import { logger } from "../../utils/logger";
import type { Move } from "../_shared/route/route";
import {
  BOTTOM_BAR,
  QUICK_REF_BUTTON,
  quickRefMoves,
  SHOWS,
  TAKES_CLICKS_MS,
} from "./quick-ref-moves";
import { followTrip, readUntil, type TripDeps, type TripEnd } from "./trip";

export type Panel =
  | "items"
  | "map"
  | "players"
  | "codex"
  | "quick ref"
  | "cards"
  | "storage"
  | "alchemy";

/** The Codex' fourth tab; they are 78 apart from Quick Ref, the third. */
const CARDS_TAB: Point = { x: 671, y: 132 };
/** Half a button: its image is on it when seen this near. */
const BUTTON_REACH = 25;

const isPanel = ({ screen }: LiveWhereabouts, panel: Panel): boolean => {
  if (panel === "quick ref") {
    return screen?.name === "codex" && screen.isQuickRef;
  }
  if (panel === "cards") {
    return screen?.name === "codex" && screen.isCards === true;
  }
  return screen?.name === panel;
};

const BUTTONS = {
  items: { image: "ui/items" },
  map: { image: "ui/map" },
  players: { image: "ui/players" },
  codex: BOTTOM_BAR.codex,
} as const satisfies Partial<Record<BarButton, Target>>;

/** Clicks a button of the bottom bar where the game has it, when its image is
 *  seen there. ATTACKS is closed first: it lies over the others. */
const clickBar = async (
  deps: TripDeps,
  button: keyof typeof BUTTONS,
  isDone: (at: LiveWhereabouts) => boolean
): Promise<void> => {
  const { game, log } = deps;
  let at = await game.whereabouts();
  if (at?.screen?.name === "attacks" && at.bar.attacks !== null) {
    await game.click(at.bar.attacks);
    at = await readUntil(
      deps,
      ({ screen }) => screen?.name !== "attacks",
      SHOWS.timeoutMs
    );
  }
  const to = at?.bar[button];
  if (!to) {
    log("warn", `no click: the game does not draw ${button} now`);
    return;
  }
  const seen = await game.look(BUTTONS[button]);
  const isThere = seen.some(
    ({ point }) =>
      Math.abs(point.x - to.x) <= BUTTON_REACH &&
      Math.abs(point.y - to.y) <= BUTTON_REACH
  );
  if (!isThere) {
    log(
      "warn",
      `no click: the game has ${button} at ${to.x},${to.y}, but its image is not seen there`
    );
    return;
  }
  await game.click(to);
  await readUntil(deps, isDone, SHOWS.timeoutMs);
};

const movesTo = (
  deps: TripDeps,
  panel: Panel
): readonly Move<LiveWhereabouts>[] => {
  switch (panel) {
    case "items":
    case "map":
    case "players":
    case "codex":
      return [
        {
          name: `open ${panel}`,
          cost: (at) => (isPanel(at, panel) ? null : 1),
          after: (at) => ({
            ...at,
            screen:
              panel === "codex"
                ? { name: "codex", isQuickRef: false }
                : { name: panel },
          }),
          make: () => clickBar(deps, panel, (at) => isPanel(at, panel)),
        },
      ];
    case "cards":
      return [
        ...movesTo(deps, "codex"),
        {
          name: "open the Cards tab",
          cost: ({ screen }) => (screen?.name === "codex" ? 1 : null),
          after: (at) => ({
            ...at,
            screen: { name: "codex", isQuickRef: false, isCards: true },
          }),
          make: async () => {
            await deps.wait(TAKES_CLICKS_MS);
            await deps.game.click(CARDS_TAB);
            await readUntil(
              deps,
              (at) => isPanel(at, "cards"),
              SHOWS.timeoutMs
            );
          },
        },
      ];
    case "quick ref":
      // Its last move opens a feature, which no way to the tab needs.
      return quickRefMoves(deps, {
        button: QUICK_REF_BUTTON.storage,
        name: "Storage",
        opens: { name: "storage" },
      }).slice(0, -1);
    default:
      return quickRefMoves(deps, {
        button: QUICK_REF_BUTTON[panel],
        name: panel,
        opens: { name: panel },
      });
  }
};

/** Goes to the panel; "cannot tell" when the images are to find the way: with
 *  no debug port, or from a screen that is not known. */
export const openByData = async (
  game: Game,
  panel: Panel
): Promise<TripEnd> => {
  const start = await game.whereabouts();
  if (start === null || start.screen === null) {
    return "cannot tell";
  }
  if (isPanel(start, panel)) {
    return "there";
  }
  const deps: TripDeps = {
    game,
    log: (level, msg) => logger[level](`to ${panel}: ${msg}`),
    // Every read of the Game stops a cancelled Run.
    wait: (ms) => Bun.sleep(ms),
    now: Date.now,
    closeMessage: async () => {},
    closePanels: async () => {},
  };
  const placeOf = ({ screen }: LiveWhereabouts) => JSON.stringify(screen);
  const end = await followTrip(deps, {
    isThere: (at) => isPanel(at, panel),
    isReady: ({ isChangingMap }) => !isChangingMap,
    moves: movesTo(deps, panel),
    placeOf,
    progressOf: placeOf,
    onNoWay: () => {},
  });
  return end === "barred" ? "cannot tell" : end;
};
