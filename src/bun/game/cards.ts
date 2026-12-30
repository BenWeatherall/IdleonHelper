// The Cards screen, asked of the game itself (ADR 0123). Read over the debug
// port, and only read: see debug-port.ts. What each field is, and where the
// numbers come from: docs/game-data/cards.md.

import type { LiveCards, Point } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const CODEX = 3;
const CARDS_TAB = 3;
const COLUMNS = 8;
const SETS_ON_A_PAGE = 3;
/** The corner of the list's first card, and what lies between two columns. */
const LIST = { left: 404, top: 157, columnPx: 31 } as const;
/** From a card's corner to its click. The game takes the row whose corners are
 *  the nearest, and rows are 43 apart. */
const CARD: Point = { x: 14, y: 14 };
/** How far the panel left of the list has slid when it is out. */
const OUT = -314;

const EMPTY = "B";
const NONE = "Blank";

/** A drag of the list goes from one of these heights to another. The game takes
 *  one that starts between 158 and 505. */
export const LIST_DRAG = { x: 410, top: 180, bottom: 480 } as const;
/** Between these a card of the list can be clicked. The first row of the list
 *  gets no lower than 203, the last one no higher than 462. */
export const LIST_VIEW = { top: 200, middle: 320, bottom: 466 } as const;

/** Where the mouse is over no card. */
export const BESIDE_LIST: Point = { x: 800, y: 172 };
/** The Quests tab; going there and back closes a card's details. */
export const QUESTS_TAB: Point = { x: 438, y: 133 };
export const CARDS_TAB_AT: Point = { x: 671, y: 133 };
/** The tab that slides the sets in, and the filters' one below it when out. */
export const SETS_TAB: Point = { x: 367, y: 156 + TITLE_BAR };
export const FILTERS_OUT_TAB: Point = { x: 53, y: 230 + TITLE_BAR };
export const PREVIOUS_SETS: Point = { x: 85, y: 459 + TITLE_BAR };
export const NEXT_SETS: Point = { x: 342, y: 459 + TITLE_BAR };

/** A preset, counted from 1. */
export const presetAt = (preset: number): Point => ({
  x: 696 + 36 * (preset - 1),
  y: 236 + TITLE_BAR,
});

/** A slot of the equipped cards, counted from 0. High in it: the lower part of
 *  the last one is where a card's details have the button that uses up a
 *  cardifier. */
export const slotAt = (slot: number): Point => ({
  x: 703 + 68 * (slot % 4),
  y: 316 + 90 * Math.floor(slot / 4) + TITLE_BAR,
});

export const pageOfSet = (set: number): number =>
  Math.floor(set / SETS_ON_A_PAGE);

/** The button of a set on its page. */
export const setButtonAt = (set: number): Point => ({
  x: 336,
  y: 332 + 46 * (set % SETS_ON_A_PAGE) + TITLE_BAR,
});

/** The game's own fields; null for one that is not there. */
export type RawCards = {
  menuType: number | null;
  tab: number | null;
  isShown: number | null;
  isOverviewShown: number | null;
  presetOn: number | null;
  presets: number | null;
  slots: number | null;
  equipped: string[] | null;
  chosen: string | null;
  isHeld: number | null;
  /** How far the list is scrolled, and the height of each of its rows. */
  scroll: number | null;
  rows: number[] | null;
  /** The first row of each category. */
  firstRows: number[] | null;
  /** The cards of each category, and whether each is owned. */
  list: [string, number][][] | null;
  panel: number | null;
  panelAt: number | null;
  filtersAt: number | null;
  setsPage: number | null;
  setsOn: string[] | null;
  setBonuses: string[] | null;
  setLevels: number[] | null;
};

export const READ_CARDS = `function () {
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
  const numbers = (read) => ask(() => {
    const values = Array.from(read(), Number);
    return values.every(Number.isFinite) ? values : null;
  });
  const script = ask(() => all.PixelHelperActor[6].behaviors.cache.h.ActorEvents_312.script);
  const info = ask(() => script._GenINFO);
  return {
    menuType: number(() => all.MenuType),
    tab: number(() => all.OptionsList[12]),
    isShown: number(() => script._UIinventoryOn7[32]),
    isOverviewShown: number(() => script._UIinventoryOn7[41]),
    presetOn: number(() => all.PlayerStuff[2]),
    presets: number(() => info[122]),
    slots: number(() => info[48]),
    equipped: ask(() => Array.from(all.Cards[2], String)),
    chosen: ask(() => String(info[23])),
    isHeld: number(() => info[136]),
    scroll: number(() => info[29]),
    rows: numbers(() => info[30]),
    firstRows: numbers(() => info[34]),
    list: ask(() => all.CustomLists.h.CardStuff.map((page) => page.map((card) => [String(card[0]), Number(all.Cards[0].h[card[0]]) > 0 ? 1 : 0]))),
    panel: number(() => info[109]),
    panelAt: number(() => script._CardSetXoff),
    filtersAt: number(() => script._FiltersXoff),
    setsPage: number(() => info[111]),
    setsOn: ask(() => Object.keys(all.Cards[3].h)),
    setBonuses: ask(() => all.CustomLists.h.CardSets.map((set) => String(set[0]))),
    setLevels: numbers(() => info[113].map((set) => set[3] || 0)),
  };
}`;

const panelOf = (
  panel: number,
  panelAt: number,
  filtersAt: number
): LiveCards["panel"] => {
  if (panel === 0 && panelAt === 0 && filtersAt === 0) {
    return "closed";
  }
  if (panel === 1 && panelAt === OUT) {
    return "sets";
  }
  return panel === 2 && filtersAt === OUT ? "filters" : "moving";
};

/** What the fields say; null when one that is needed is not there. */
export const cardsOf = (raw: RawCards): LiveCards | null => {
  if (Object.values(raw).includes(null)) {
    return null;
  }
  const all = raw as { [K in keyof RawCards]: NonNullable<RawCards[K]> };
  const { equipped, slots, rows, firstRows, scroll, setLevels } = all;
  return {
    isOpen:
      all.menuType === CODEX && all.tab === CARDS_TAB && all.isShown === 1,
    presets: { on: all.presetOn + 1, count: all.presets },
    equipped: equipped
      .slice(0, slots)
      .map((card) => (card === EMPTY ? null : card)),
    hasOverview: all.isOverviewShown === 1 && all.chosen === NONE,
    chosen: all.chosen === NONE ? null : all.chosen,
    isHeld: all.isHeld === 1,
    cards: all.list.flatMap((page, category) =>
      page.flatMap(([id, owned], place) => {
        const height = rows[firstRows[category]! + Math.floor(place / COLUMNS)];
        return id === NONE || height === undefined
          ? []
          : [
              {
                id,
                isOwned: owned === 1,
                at: {
                  x: LIST.left + LIST.columnPx * (place % COLUMNS) + CARD.x,
                  y: Math.round(
                    LIST.top + height + scroll + CARD.y + TITLE_BAR
                  ),
                },
              },
            ];
      })
    ),
    panel: panelOf(all.panel, all.panelAt, all.filtersAt),
    setsPage: all.setsPage,
    setOn: all.setsOn[0] ?? null,
    // The game's list ends with a row that is no set.
    sets: all.setBonuses.flatMap((bonus, i) =>
      bonus === "_" ? [] : [{ bonus, level: setLevels[i] ?? 0 }]
    ),
  };
};
