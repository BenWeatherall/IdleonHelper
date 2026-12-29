// The Emperor of World 6, asked of the game itself (ADR 0080). Read over the
// debug port, and only read: see debug-port.ts. What each field is:
// docs/game-data/emperor.md.

import type { LiveEmperor } from "./game";

/** In front of his castle, where the banner is; and the fight. */
const CASTLE = 264;
const FIGHT = 266;
/** MenuType2 of the open banner. */
const BANNER = 78;

/** The game's own fields; null for one that is not there. */
export type RawEmperor = {
  map: number | null;
  menuType: number | null;
  menuType2: number | null;
  isChanging: boolean;
  kills: number | null;
  triesUsed: number | null;
  hp: number | null;
  x: number | null;
  y: number | null;
};

export const READ_EMPEROR = `function () {
  const engine = this.engine;
  const all = engine.gameAttributes.h;
  const number = (read) => {
    try {
      const value = Number(read());
      return Number.isFinite(value) ? value : null;
    } catch (error) {
      return null;
    }
  };
  const active = (change) => Boolean(change && change.active);
  return {
    map: number(() => all.CurrentMap),
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    isChanging: active(engine.enter) || active(engine.leave),
    kills: number(() => all.OptionsListAccount[369]),
    triesUsed: number(() => all.OptionsListAccount[370]),
    hp: number(() => all.BossHP),
    x: number(() => all.Player[0].realX),
    y: number(() => all.Player[0].realY),
  };
}`;

/** What the fields say; null while the map changes, or when one is missing. */
export const emperorOf = (raw: RawEmperor): LiveEmperor | null => {
  const { map, menuType, menuType2, kills, triesUsed, x, y } = raw;
  if (
    raw.isChanging ||
    map === null ||
    menuType === null ||
    menuType2 === null ||
    kills === null ||
    triesUsed === null ||
    x === null ||
    y === null
  ) {
    return null;
  }
  const isOpen = menuType === 0 && menuType2 === BANNER;
  return {
    place:
      map === FIGHT
        ? "fight"
        : map === CASTLE
          ? isOpen
            ? "banner"
            : "castle"
          : "elsewhere",
    kills,
    tries: Math.max(0, 1 - triesUsed),
    // Elsewhere it is what the last boss was left with.
    hp: map === FIGHT ? raw.hp : null,
    player: { x, y },
  };
};
