// The Farming plots, asked of the game itself (ADR 0123). Read over the debug
// port, and only read: see debug-port.ts. What each field is, and where the
// numbers come from: docs/game-data/farming.md.

import type { LiveFarming } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
const FARMING = 54;
/** The game takes clicks on the plots once the view has moved this far. */
const CAMERA_X = 465;
/** Plot 0 is at the bottom left, nine to a row. Where a click counts for it. */
const PLOTS = { left: 165, top: 336, width: 85, height: 111, columns: 9 };
/** No tool is chosen in the bag. */
const NO_TOOL = 0;
/** The page of the bag with the crop info, where a click can lock a crop. */
const CROP_INFO = 3;
/** The Medal seed grows by a rule of its own. */
const MEDAL = 6;
const MOST_OVERGROWTH = 1e9;

/** The game's own fields; null for one that is not there. */
export type RawFarming = {
  menuType: number | null;
  menuType2: number | null;
  cameraX: number | null;
  isShown: number | null;
  page: number | null;
  tool: number | null;
  plots: (number | null)[][] | null;
  cropKinds: number | null;
  beans: number | null;
};

export const READ_FARMING = `function () {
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
  const script = ask(() => all.PixelHelperActor[24].behaviors.cache.h.ActorEvents_623.script);
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    cameraX: number(() => this.cameraX),
    isShown: number(() => script._UIinventory14On[27]),
    page: number(() => script._GenINFO[54]),
    tool: number(() => script._GenINFO[55]),
    plots: ask(() => all.FarmPlot.map((plot) => [0, 1, 4, 5, 6].map((i) => number(() => plot[i])))),
    cropKinds: number(
      () => Object.values(all.FarmCrop.h).filter((count) => Number(count) > 0).length
    ),
    beans: number(() => all.FarmUpg[1]),
  };
}`;

const growthNeeded = (seed: number): number => 14_400 * 1.5 ** seed;

/** What the fields say; null when one that is needed is not there, as it is
 *  while the game loads a map. */
export const farmingOf = (raw: RawFarming): LiveFarming | null => {
  const { menuType, menuType2, cameraX, isShown, page, tool, plots } = raw;
  const { cropKinds, beans } = raw;
  if (
    menuType === null ||
    menuType2 === null ||
    cameraX === null ||
    isShown === null ||
    page === null ||
    tool === null ||
    plots === null ||
    cropKinds === null ||
    beans === null
  ) {
    return null;
  }
  const read: LiveFarming["plots"] = [];
  for (const [index, plot] of plots.entries()) {
    const [seed, growth, crops, overgrowth, extraGrowth] = plot;
    if (
      seed == null ||
      growth == null ||
      crops == null ||
      overgrowth == null ||
      extraGrowth == null
    ) {
      return null;
    }
    const column = index % PLOTS.columns;
    const row = Math.floor(index / PLOTS.columns);
    read.push({
      isMedal: seed === MEDAL,
      // Crops are put on it at the moment it is grown.
      isRipe:
        seed >= 0 &&
        crops > 0 &&
        (seed === MEDAL || growth >= growthNeeded(seed)),
      multiplier: Math.min(MOST_OVERGROWTH, 2 ** overgrowth),
      extraGrowth,
      point: {
        x: Math.floor(PLOTS.left + (column + 0.5) * PLOTS.width),
        y: Math.floor(PLOTS.top - (row - 0.5) * PLOTS.height) + TITLE_BAR,
      },
    });
  }
  return {
    isOpen:
      menuType === 0 &&
      menuType2 === FARMING &&
      isShown === 1 &&
      cameraX > CAMERA_X,
    clickDoes:
      tool !== NO_TOOL ? "use a tool" : page === CROP_INFO ? "lock" : "harvest",
    plots: read,
    cropKinds,
    beans,
  };
};
