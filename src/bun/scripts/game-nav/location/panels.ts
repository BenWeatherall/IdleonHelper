// The Game-nodes that open from any map: by the bottom bar, the Codex' tabs and
// its Quick Ref. The game's data names the place of each button, and a button
// of the bar must be seen there before a click.

import type {
  BarButton,
  LiveWhereabouts,
  OpenScreen,
  Point,
  Target,
} from "../../../game/game";
import {
  BOTTOM_BAR,
  QUICK_REF_BUTTON,
  quickRefMoves,
  SHOWS,
  TAKES_CLICKS_MS,
} from "../quick-ref-moves";
import { readUntil, type TripDeps } from "../trip";
import type { WayIn } from "./way-in";

/** The Codex' fourth tab; they are 78 apart from Quick Ref, the third. */
const CARDS_TAB: Point = { x: 671, y: 132 };
/** Half a button: its image is on it when seen this near. */
const BUTTON_REACH = 25;

const BUTTONS = {
  items: { image: "ui/items" },
  map: { image: "ui/map" },
  players: { image: "ui/players" },
  codex: BOTTOM_BAR.codex,
  attacks: BOTTOM_BAR.attacks,
} as const satisfies Partial<Record<BarButton, Target>>;

const isCodex = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "codex";

/** Clicks a button of the bottom bar where the game has it, when its image is
 *  seen there. */
const clickBar = async (
  deps: TripDeps,
  button: keyof typeof BUTTONS,
  isDone: (at: LiveWhereabouts) => boolean
): Promise<void> => {
  const { game, log } = deps;
  const to = (await game.whereabouts())?.bar[button];
  if (!to) {
    log("warn", `no click: the game does not draw ${button} now`);
    return;
  }
  const seen = await game.look(BUTTONS[button]);
  const isSeen = seen.some(
    ({ point }) =>
      Math.abs(point.x - to.x) <= BUTTON_REACH &&
      Math.abs(point.y - to.y) <= BUTTON_REACH
  );
  if (!isSeen) {
    log(
      "warn",
      `no click: the game has ${button} at ${to.x},${to.y}, but its image is not seen there`
    );
    return;
  }
  await game.click(to);
  await readUntil(deps, isDone, SHOWS.timeoutMs);
};

const byBar = (button: keyof typeof BUTTONS): WayIn => {
  const isThere = ({ screen }: LiveWhereabouts) => screen?.name === button;
  return {
    name: button,
    isThere,
    from: "anywhere",
    steps: (deps) => [
      {
        name: `open ${button}`,
        cost: (at) => (isThere(at) ? null : 1),
        after: (at) => ({
          ...at,
          screen:
            button === "codex"
              ? { name: button, isQuickRef: false }
              : { name: button },
        }),
        make: () => clickBar(deps, button, isThere),
      },
    ],
  };
};

const byQuickRef = (
  button: keyof typeof QUICK_REF_BUTTON,
  name: string,
  opens: OpenScreen
): WayIn => ({
  name,
  isThere: ({ screen }) => screen?.name === opens.name,
  from: "anywhere",
  passes: isCodex,
  steps: (deps) =>
    quickRefMoves(deps, { button: QUICK_REF_BUTTON[button], name, opens }),
});

export const ITEMS = byBar("items");
export const MAP = byBar("map");
export const PLAYERS = byBar("players");
export const CODEX = byBar("codex");
export const ATTACKS = byBar("attacks");
export const isAttacks = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "attacks";
export const STORAGE = byQuickRef("storage", "Storage", { name: "storage" });
export const ALCHEMY = byQuickRef("alchemy", "Alchemy", { name: "alchemy" });
export const CONSTRUCTION = byQuickRef("construction", "Construction", {
  name: "construction",
  tab: "buildings",
});

/** A tab of the Codex, not a Game-node of its own. */
export const QUICK_REF_TAB: WayIn = {
  name: "Quick Ref",
  isThere: ({ screen }) => screen?.name === "codex" && screen.isQuickRef,
  from: "anywhere",
  passes: isCodex,
  // Its last step opens a feature, which no way to the tab needs.
  steps: (deps) => STORAGE.steps(deps).slice(0, -1),
};

const isCards = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "codex" && screen.isCards === true;

export const CARDS: WayIn = {
  name: "Cards",
  isThere: isCards,
  from: "anywhere",
  passes: isCodex,
  steps: (deps) => [
    ...CODEX.steps(deps),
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
        await readUntil(deps, isCards, SHOWS.timeoutMs);
      },
    },
  ],
};
