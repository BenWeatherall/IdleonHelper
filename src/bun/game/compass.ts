// The Compass, asked of the game itself (ADR 0080). Read over the debug port,
// and only read: see debug-port.ts. What each field is, and where the numbers
// come from: docs/game-data/compass.md.

import type { Box, LiveCompass } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const SCREEN = 76;
/** The attacks, which stay open below the Compass. */
const ATTACKS = 6;
/** From the corner of an upgrade's picture to its middle. */
const HALF = 28;

/** Where an upgrade can be clicked: here the game does not push it to the edge
 *  of the map, and none that it did push there lies over it. */
export const COMPASS_VIEW: Box = {
  left: 250,
  right: 825,
  top: 140,
  bottom: 430,
};

export const isIn = (
  { left, right, top, bottom }: Box,
  { x, y }: { x: number; y: number }
): boolean => x >= left && x <= right && y >= top && y <= bottom;

/** The game's own fields; null for one that is not there. */
export type RawCompass = {
  menuType: number | null;
  menuType2: number | null;
  selected: number | null;
  zoom: number | null;
  mouse: number | null;
  /** The place of the map, and how far the drag under way has moved it. */
  pan: (number | null)[] | null;
  drag: (number | null)[] | null;
  unlocked: number[] | null;
  levels: (number | null)[] | null;
  most: (number | null)[] | null;
  x: (number | null)[] | null;
  y: (number | null)[] | null;
};

export const READ_COMPASS = `function () {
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
  const upgrades = ask(() => all.CustomLists.h.CompassUpg);
  const info = ask(() => all.PixelHelperActor[26].behaviors.cache.h.ActorEvents_713.script._GenINFO);
  const pair = (read) => ask(() => [number(() => read()[0]), number(() => read()[1])]);
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    selected: number(() => info[0]),
    zoom: number(() => info[1]),
    mouse: number(() => info[3]),
    pan: pair(() => info[4]),
    drag: pair(() => info[5]),
    unlocked: ask(() => info[14].map(Number)),
    levels: ask(() => upgrades.map((_, i) => number(() => all.Compass[0][i]))),
    most: ask(() => upgrades.map((one) => number(() => one[4]))),
    x: ask(() => upgrades.map((one) => number(() => one[7]))),
    y: ask(() => upgrades.map((one) => number(() => one[8]))),
  };
}`;

const isFull = (list: (number | null)[] | null): list is number[] =>
  list !== null && list.every((one) => one !== null);

/** What the fields say; null when one that is needed is not there. */
export const compassOf = (raw: RawCompass): LiveCompass | null => {
  const { menuType, menuType2, selected, zoom, mouse, unlocked } = raw;
  const { pan, drag, levels, most, x, y } = raw;
  if (
    menuType === null ||
    menuType2 === null ||
    selected === null ||
    zoom === null ||
    mouse === null ||
    unlocked === null ||
    !isFull(pan) ||
    !isFull(drag) ||
    !isFull(levels) ||
    !isFull(most) ||
    !isFull(x) ||
    !isFull(y)
  ) {
    return null;
  }
  const open = new Set(unlocked);
  const nodes = levels.map((level, i) => ({
    level,
    most: most[i]!,
    isUnlocked: open.has(i),
    at: {
      x: Math.round(pan[0]! + drag[0]! + x[i]! * zoom) + HALF,
      y: Math.round(pan[1]! + drag[1]! + y[i]! * zoom) + HALF + TITLE_BAR,
    },
  }));
  const chosen = nodes[selected];
  return {
    // The list of the unlocked ones is empty until the screen was open once.
    isOpen:
      menuType2 === SCREEN &&
      (menuType === 0 || menuType === ATTACKS) &&
      unlocked.length > 0,
    isHeld: mouse !== 0,
    zoom,
    selected: chosen ? selected : null,
    nodes,
    upgradeButton:
      chosen && zoom === 1 && isIn(COMPASS_VIEW, chosen.at)
        ? buttonBeside(chosen.at)
        : null,
  };
};

/** The panel lies right of the middle of its upgrade, or left of it where there
 *  is no room. Known for the full zoom only. */
const buttonBeside = (at: { x: number; y: number }): Box => {
  const x = at.x + 36 > 573 ? at.x - 355 : at.x + 36;
  const y = Math.min(300, Math.max(43, at.y - TITLE_BAR - 82));
  return {
    left: x + 200,
    right: x + 312,
    top: y + 110 + TITLE_BAR,
    bottom: y + 160 + TITLE_BAR,
  };
};
