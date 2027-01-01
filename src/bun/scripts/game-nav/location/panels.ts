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
  QUICK_REF,
  QUICK_REF_BUTTON,
  quickRefPoint,
  SHOWS,
  TAKES_CLICKS_MS,
} from "../codex-bar";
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

export const ITEMS = byBar("items");
export const MAP = byBar("map");
export const PLAYERS = byBar("players");
export const CODEX = byBar("codex");
export const ATTACKS = byBar("attacks");
export const isAttacks = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "attacks";

/** A tab of the Codex. */
const byTab = (
  name: string,
  at: Point,
  isThere: (at: LiveWhereabouts) => boolean,
  opens: OpenScreen
): WayIn => ({
  name,
  isThere,
  from: "anywhere",
  passes: isCodex,
  steps: (deps) => [
    ...CODEX.steps(deps),
    {
      name: `open the ${name} tab`,
      cost: (now) => (isCodex(now) && !isThere(now) ? 1 : null),
      after: (now) => ({ ...now, screen: opens }),
      make: async () => {
        await deps.wait(TAKES_CLICKS_MS);
        await deps.game.click(at);
        await readUntil(deps, isThere, SHOWS.timeoutMs);
      },
    },
  ],
});

/** Not a Game-node of its own. */
export const QUICK_REF_TAB = byTab(
  "Quick Ref",
  QUICK_REF,
  ({ screen }) => screen?.name === "codex" && screen.isQuickRef,
  { name: "codex", isQuickRef: true }
);
export const CARDS = byTab(
  "Cards",
  CARDS_TAB,
  ({ screen }) => screen?.name === "codex" && screen.isCards === true,
  { name: "codex", isQuickRef: false, isCards: true }
);

/** By its button on the Quick Ref tab. */
const byQuickRef = (
  id: keyof typeof QUICK_REF_BUTTON,
  name: string,
  opens: OpenScreen
): WayIn => {
  const isThere = ({ screen }: LiveWhereabouts) => screen?.name === opens.name;
  const button = QUICK_REF_BUTTON[id];
  const takes = ({ quickRef }: LiveWhereabouts) =>
    quickRef?.includes(button) ?? false;
  return {
    name,
    isThere,
    from: "anywhere",
    passes: isCodex,
    steps: (deps) => [
      ...QUICK_REF_TAB.steps(deps),
      {
        name: `open ${name}`,
        cost: (at) => (QUICK_REF_TAB.isThere(at) ? 1 : null),
        after: (at) => ({ ...at, screen: opens }),
        make: async () => {
          const at = await readUntil(deps, takes, SHOWS.timeoutMs);
          if (at === null || !takes(at)) {
            deps.log(
              "warn",
              `no click: the game takes none on ${name} in Quick Ref`
            );
            return;
          }
          await deps.game.click(quickRefPoint(button));
          await readUntil(deps, isThere, SHOWS.timeoutMs);
        },
      },
    ],
  };
};

export const STORAGE = byQuickRef("storage", "Storage", { name: "storage" });
export const ALCHEMY = byQuickRef("alchemy", "Alchemy", { name: "alchemy" });
export const CONSTRUCTION = byQuickRef("construction", "Construction", {
  name: "construction",
  tab: "buildings",
});
