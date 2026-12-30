// The Brewing tab of Alchemy, asked of the game itself (ADR 0123). Read over the
// debug port, and only read: see debug-port.ts. What each field is, and where
// the numbers come from: docs/game-data/alchemy.md.

import type { LiveAlchemy, Point } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const SCREEN = 21;
const TABS = ["brewing", "liquid", "vials", "sigils"] as const;
const CAULDRONS = 4;
/** Bubbles of one cauldron on one page. */
const ON_A_PAGE = 5;
const LAST_PAGE = 6;
/** From a bubble's place to the middle of what takes its click. */
const BUBBLE = 17;
/** The middle of a cauldron's two arrows, in the game's own pixels. */
const ARROW = { x: 48, up: 89, down: 127, apart: 184 } as const;
/** The middle of UPGRADE, from the corner of a bubble's panel. */
const UPGRADE: Point = { x: 294, y: 182 };
/** The middle of the Brewing tab, in the game's own pixels. */
const BREWING: Point = { x: 43, y: 33 };

/** The game's own fields; null for one that is not there. */
export type RawAlchemy = {
  menuType2: number | null;
  isShown: number | null;
  tab: number | null;
  /** What is chosen: 0 to 19 are the bubbles in view, five to a cauldron. */
  selected: number | null;
  /** What the panel is drawn for, and whether it is. */
  panelOf: number | null;
  isPanelShown: number | null;
  /** The corner of the panel. */
  panel: number[] | null;
  /** The cauldron and the bubble that UPGRADE is for. */
  chosen: number[] | null;
  pages: number[] | null;
  levels: number[][] | null;
  names: string[][] | null;
  places: number[][][] | null;
};

export const READ_ALCHEMY = `function () {
  const all = this.engine.gameAttributes.h;
  const ask = (read) => {
    try {
      const value = read();
      return value === undefined ? null : value;
    } catch (error) {
      return null;
    }
  };
  const number = (read) => {
    const value = ask(() => Number(read()));
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const numbers = (list) => {
    const values = Array.from(list, Number);
    return values.every(Number.isFinite) ? values : null;
  };
  const cauldrons = [0, 1, 2, 3];
  const script = ask(() => all.PixelHelperActor[5].behaviors.cache.h.ActorEvents_232.script);
  return {
    menuType2: number(() => all.MenuType2),
    isShown: number(() => script._UIinventoryOn6[21]),
    tab: number(() => script._GenINFO[17]),
    selected: number(() => script._GenINFO[20]),
    panelOf: number(() => script._GenINFO[21]),
    isPanelShown: number(() => script._UIinventoryOn6[34]),
    panel: ask(() => numbers(script._GenINFO[32])),
    chosen: ask(() => numbers(script._GenINFO[39])),
    pages: ask(() => numbers(all.CauldronInfo[7])),
    levels: ask(() => cauldrons.map((one) => numbers(all.CauldronInfo[one]))),
    names: ask(() => cauldrons.map((one) => all.CustomLists.h.AlchemyDescription[one].map((bubble) => String(bubble[0])))),
    places: ask(() => cauldrons.map((one) => all.CustomLists.h.AlchemyCoords[one].map((place) => numbers(place)))),
  };
}`;

/** What the fields say; null when one that is needed is not there. */
export const alchemyOf = (raw: RawAlchemy): LiveAlchemy | null => {
  const { menuType2, isShown, tab, selected, panelOf, isPanelShown } = raw;
  const { panel, chosen, pages, levels, names, places } = raw;
  if (
    menuType2 === null ||
    isShown === null ||
    tab === null ||
    selected === null ||
    panelOf === null ||
    isPanelShown === null ||
    panel === null ||
    panel.length < 2 ||
    chosen === null ||
    chosen.length < 2 ||
    pages === null ||
    pages.length < CAULDRONS ||
    levels === null ||
    levels.includes(null as never) ||
    names === null ||
    places === null
  ) {
    return null;
  }
  const isBrewing = tab === 0;
  const isBubble =
    isBrewing && selected >= 0 && selected < CAULDRONS * ON_A_PAGE;
  return {
    isOpen: menuType2 === SCREEN && isShown === 1,
    tab: TABS[tab] ?? null,
    brewingAt: { x: BREWING.x, y: BREWING.y + TITLE_BAR },
    cauldrons: levels.map((row, cauldron) => {
      const page = pages[cauldron]!;
      return {
        page,
        canGoUp: page < LAST_PAGE && (row[(page + 1) * ON_A_PAGE] ?? 0) > 0,
        upAt: arrowAt(cauldron, ARROW.up),
        downAt: arrowAt(cauldron, ARROW.down),
        bubbles: row.flatMap((level, index) => {
          const name = names[cauldron]?.[index];
          const place = places[cauldron]?.[index];
          return name === undefined || !place
            ? []
            : [
                {
                  name,
                  level,
                  page: Math.floor(index / ON_A_PAGE),
                  at: {
                    x: place[0]! + BUBBLE,
                    y: place[1]! + BUBBLE + TITLE_BAR,
                  },
                },
              ];
        }),
      };
    }),
    hasPanel: selected !== -1 || isPanelShown === 1,
    chosen:
      isBubble && panelOf === selected && isPanelShown === 1
        ? {
            cauldron: chosen[0]!,
            index: chosen[1]!,
            upgradeAt: {
              x: Math.round(panel[0]! + UPGRADE.x),
              y: Math.round(panel[1]! + UPGRADE.y) + TITLE_BAR,
            },
          }
        : null,
  };
};

const arrowAt = (cauldron: number, y: number): Point => ({
  x: ARROW.x + ARROW.apart * cauldron,
  y: y + TITLE_BAR,
});
