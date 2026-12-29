// The upgrade list of a class skill, asked of the game itself (ADR 0080). Read
// over the debug port, and only read: see debug-port.ts. What each field is, and
// where the numbers of the buttons come from: docs/game-data/class-upgrades.md.

import type { Box, LiveUpgrades, UpgradeSkill } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const ROWS = 8;
/** The way of the scrollbar's ball, from its top. */
const BAR = { top: 57, length: 371 } as const;
/** The attacks, which stay open below a skill's screen. */
const ATTACKS = 6;

type Place = {
  screen: number;
  /** Where the script of the panel is, and its number for the top row and for
   *  the last row that can be on top. */
  helper: number;
  script: string;
  top: number;
  lastTop: number;
  levels: string;
  list: string;
  /** The left and right edge of the UPGRADE buttons. */
  button: { left: number; right: number };
  /** In the middle of where a press takes the scrollbar. */
  barX: number;
};

const PLACES: Record<UpgradeSkill, Place> = {
  grimoire: {
    screen: 71,
    helper: 25,
    script: "ActorEvents_670",
    top: 150,
    lastTop: 153,
    levels: "Grimoire",
    list: "GrimoireUpg",
    button: { left: 696, right: 780 },
    barX: 810,
  },
  tesseract: {
    screen: 81,
    helper: 26,
    script: "ActorEvents_713",
    top: 28,
    lastTop: 31,
    levels: "Arcane",
    list: "ArcaneUpg",
    button: { left: 800, right: 900 },
    barX: 938,
  },
};

/** The game's own fields; null for one that is not there. */
export type RawUpgrades = {
  menuType: number | null;
  menuType2: number | null;
  top: number | null;
  lastTop: number | null;
  levels: (number | null)[] | null;
  most: (number | null)[] | null;
};

export const readUpgrades = (skill: UpgradeSkill): string => {
  const { helper, script, top, lastTop, levels, list } = PLACES[skill];
  return `function () {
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
    const value = ask(read);
    return typeof value === "number" ? value : null;
  };
  const upgrades = ask(() => all.CustomLists.h.${list});
  const info = ask(() => all.PixelHelperActor[${helper}].behaviors.cache.h.${script}.script._GenINFO);
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    top: number(() => info[${top}]),
    lastTop: number(() => info[${lastTop}]),
    levels: ask(() => upgrades.map((_, i) => number(() => Number(all.${levels}[i])))),
    most: ask(() => upgrades.map((one) => number(() => Number(one[4])))),
  };
}`;
};

const isFull = (list: (number | null)[] | null): list is number[] =>
  list !== null && list.every((one) => one !== null && Number.isFinite(one));

/** What the fields say; null when one that is needed is not there. */
export const upgradesOf = (
  skill: UpgradeSkill,
  { menuType, menuType2, top, lastTop, levels, most }: RawUpgrades
): LiveUpgrades | null => {
  if (
    menuType === null ||
    menuType2 === null ||
    top === null ||
    lastTop === null ||
    !isFull(levels) ||
    !isFull(most)
  ) {
    return null;
  }
  const { screen, button, barX } = PLACES[skill];
  // The panel sets it when it opens; before that it is another number.
  const last = levels.length - ROWS;
  const isOpen =
    menuType2 === screen &&
    (menuType === 0 || menuType === ATTACKS) &&
    lastTop === last;
  return {
    isOpen,
    topRow: top,
    levels,
    most,
    rows: Array.from({ length: ROWS }, (_, i): Box => ({
      ...button,
      top: 56 + 51 * i + TITLE_BAR,
      bottom: 93 + 51 * i + TITLE_BAR,
    })),
    // The bar is cut into equal parts, one for each row that can be on top.
    tops: Array.from({ length: last + 1 }, (_, row) => ({
      x: barX,
      y:
        Math.round(BAR.top + ((row + 0.5) * BAR.length) / (last + 1)) +
        TITLE_BAR,
    })),
  };
};
