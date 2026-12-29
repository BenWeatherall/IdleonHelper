// The boss fights of worlds 1 to 5, asked of the game itself (ADR 0080). Read
// over the debug port, and only read: see debug-port.ts. What each field is, and
// where the numbers come from: docs/game-data/boss-fights.md.

import type { Box, LiveBoss } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
/** Where the panel with ENTER opens, and where the fight is. By boss. */
const DOORS: readonly number[] = [27, 65, 113, 163, 211];
const ROOMS: readonly number[] = [29, 66, 114, 165, 214];
/** King Doot and the Emperor: each has a room of its own kind. */
const OTHER_ROOMS: readonly number[] = [69, 266];
/** MenuType2 of the panel at the door. */
const DOOR_PANEL = 16;
/** The attacks bar, over which Repeat still takes a click. */
const ATTACKS = 6;
/** The Repeat strip has come down and takes a click. */
const STRIP_IS_DOWN = 2;

/** The game's own fields; null for one that is not there. */
export type RawBoss = {
  map: number | null;
  menuType: number | null;
  menuType2: number | null;
  hp: number | null;
  isDead: number | null;
  strip: number | null;
  wasPressed: number | null;
  stripX: number | null;
  doorX: number | null;
  doorY: number | null;
  /** By boss. */
  keys: (number | null)[] | null;
  costs: (number | null)[] | null;
};

export const READ_BOSS = `function () {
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
  const info = ask(() => all.PixelHelperActor[2].behaviors.cache.h.ActorEvents_167.script._GeneralInfo);
  const bosses = [0, 1, 2, 3, 4];
  return {
    map: number(() => all.CurrentMap),
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    hp: number(() => all.BossHP),
    isDead: number(() => info[20]),
    strip: number(() => info[21]),
    wasPressed: number(() => info[23]),
    stripX: number(() => info[29]),
    doorX: number(() => info[12][0]),
    doorY: number(() => info[12][1]),
    keys: bosses.map((i) => number(() => all.CurrenciesOwned.h.KeysAll[i])),
    costs: bosses.map((i) => number(() => all.CustomLists.h.BossDetails[i][3][all.BossInfo[i][0]])),
  };
}`;

const box = (
  left: number,
  right: number,
  top: number,
  bottom: number
): Box => ({
  left,
  right,
  top: top + TITLE_BAR,
  bottom: bottom + TITLE_BAR,
});

/** What the fields say; null when one that is needed is not there, as it is
 *  while the game loads a map. */
export const bossOf = (raw: RawBoss): LiveBoss | null => {
  const { map, menuType, menuType2, hp, isDead, strip } = raw;
  const { wasPressed, stripX, doorX, doorY, keys, costs } = raw;
  if (map === null || menuType === null || menuType2 === null) {
    return null;
  }
  if (OTHER_ROOMS.includes(map)) {
    return { place: "other room" };
  }
  const door = DOORS.indexOf(map);
  const room = ROOMS.indexOf(map);
  const boss = Math.max(door, room);
  const isAtDoor = door >= 0 && menuType === 0 && menuType2 === DOOR_PANEL;
  if (room < 0 && !isAtDoor) {
    return { place: "none" };
  }
  const owned = keys?.[boss] ?? null;
  const cost = costs?.[boss] ?? null;
  if (owned === null || cost === null) {
    return null;
  }
  if (isAtDoor) {
    return doorX === null || doorY === null
      ? null
      : {
          place: "door",
          keys: owned,
          cost,
          button: box(doorX + 109, doorX + 205, doorY + 78, doorY + 130),
        };
  }
  if (
    hp === null ||
    isDead === null ||
    strip === null ||
    wasPressed === null ||
    stripX === null
  ) {
    return null;
  }
  return {
    place: "room",
    keys: owned,
    cost,
    hp,
    isDead: isDead === 1,
    canRepeat:
      strip === STRIP_IS_DOWN &&
      wasPressed === 0 &&
      (menuType === 0 || menuType === ATTACKS) &&
      menuType2 === 0,
    button: box(stripX + 141, stripX + 286, 33, 89),
  };
};
