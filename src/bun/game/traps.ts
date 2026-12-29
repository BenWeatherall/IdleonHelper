// The traps and their panels, asked of the game itself (ADR 0080). Read over
// the debug port, and only read: see debug-port.ts. What each field is, and
// where the numbers of the buttons come from: docs/game-data/trapping.md.

import type { Box, LiveTraps, Point } from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;

/** The game's own fields; null for one that is not there. */
export type RawTraps = {
  menuType: number | null;
  menuType2: number | null;
  camera: Point | null;
  /** Where the drone's panel is, on the map. */
  origin: Point | null;
  critter: number | null;
  unlocked: number | null;
  character: number | null;
  page: number | null;
  lastPage: number | null;
  seconds: number[] | null;
  deletes: number | null;
  /** For each character, the traps it has and how many of them are full. */
  traps: { placed: number; ready: number }[] | null;
};

export const READ_TRAPS = `function () {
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
  const list = (read) => {
    const value = ask(read);
    return Array.isArray(value) ? value : null;
  };
  const point = (x, y) => (x === null || y === null ? null : { x, y });
  const drone = list(() => all.PixelHelperActor[7].behaviors.cache.h.ActorEvents_340.script._GenINFO) || [];
  const eagle = list(() => all.PixelHelperActor[8].behaviors.cache.h.ActorEvents_481.script._GenINFO) || [];
  const page = number(() => drone[33]);
  const boxes = list(() => all.CustomLists.h.TrapBoxInfo[page]);
  const boxId = number(() => all.ItemDefinitionsGET.h[all.EquipmentOrder[1][4]].h.ID);
  const trapsOf = (name) =>
    name === all.UserInfo[0] ? all.PlacedTraps : all.PlayerDATABASE.h[name].h.PldTraps;
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    camera: point(number(() => this.cameraX), number(() => this.cameraY)),
    origin: point(number(() => drone[79]), number(() => drone[80])),
    critter: number(() => drone[78]),
    unlocked: number(() => Math.min(all.CustomLists.h.TrappingInfo.length, all.OptionsListAccount[47])),
    character: number(() => drone[83]),
    page,
    lastPage: boxId === null ? null : Math.max(boxId - 1, 0),
    seconds: boxes && boxes.map((box) => Number(box[0])),
    deletes: number(() => eagle[52]),
    traps: list(() =>
      all.GetPlayersUsernames.map((name) => {
        const placed = trapsOf(name).filter((trap) => Number(trap[0]) !== -1);
        const ready = placed.filter(
          (trap) => Number(trap[6]) > 50 && Number(trap[2]) >= Number(trap[6])
        );
        return { placed: placed.length, ready: ready.length };
      })
    ),
  };
}`;

const DRONE = 41;
const BOXES = 25;
const EAGLE_EYE = 32;
/** The attacks, which stay open below a skill's screen. */
const ATTACKS = 6;

const panelOf = (menuType: number, menuType2: number): LiveTraps["panel"] => {
  if (menuType2 === EAGLE_EYE && (menuType === 0 || menuType === ATTACKS)) {
    return "eagle eye";
  }
  if (menuType !== 0) {
    return "other";
  }
  return menuType2 === DRONE
    ? "drone"
    : menuType2 === BOXES
      ? "boxes"
      : menuType2 === 0
        ? "none"
        : "other";
};

/** In the order of the game's own test: left, right, top, bottom. */
const box = (
  left: number,
  right: number,
  top: number,
  bottom: number,
  { x, y }: Point = { x: 0, y: 0 }
): Box => ({
  left: left + x,
  right: right + x,
  top: top + y + TITLE_BAR,
  bottom: bottom + y + TITLE_BAR,
});

const upTo = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Where the game takes a click on each button; none on a panel not open. */
const buttonsOf = (
  panel: LiveTraps["panel"],
  origin: Point,
  unlocked: number,
  timers: number
): LiveTraps["buttons"] => {
  const none = { critters: [], timers: [] };
  switch (panel) {
    case "drone":
      return {
        ...none,
        back: box(-8, 34, -58, -3, origin),
        next: box(164, 211, -58, -3, origin),
        place: box(29, 159, -5, 40, origin),
        delete: box(366, 499, -5, 40, origin),
        critters: upTo(unlocked).map((i) => {
          const left = 2 + 41 * (i % 5);
          const top = 45 + 41 * Math.floor(i / 5);
          return box(left, left + 41, top, top + 41, origin);
        }),
      };
    case "boxes":
      return {
        ...none,
        back: box(10, 58, 42, 92),
        next: box(58, 105, 42, 92),
        timers: upTo(Math.min(timers, 6)).map((i) => {
          const left = 10 + 135 * (i % 3);
          const top = 107 + 55 * Math.floor(i / 3);
          return box(left, left + 130, top, top + 53);
        }),
      };
    case "eagle eye":
      return { ...none, all: box(613, 740, 61, 101) };
    default:
      return none;
  }
};

/** What the fields say; null when one that is needed is not there. */
export const trapsOf = (raw: RawTraps): LiveTraps | null => {
  const { menuType, menuType2, camera, origin, critter, unlocked } = raw;
  const { character, page, lastPage, seconds, deletes, traps } = raw;
  if (
    menuType === null ||
    menuType2 === null ||
    camera === null ||
    origin === null ||
    critter === null ||
    unlocked === null ||
    character === null ||
    page === null ||
    lastPage === null ||
    seconds === null ||
    deletes === null ||
    traps === null
  ) {
    return null;
  }
  const panel = panelOf(menuType, menuType2);
  return {
    panel,
    critter: critter < 0 ? null : critter,
    unlocked,
    character,
    page,
    lastPage,
    seconds,
    isDeleting: deletes === 1,
    placed: traps.map((one) => one.placed),
    ready: traps.reduce((sum, one) => sum + one.ready, 0),
    buttons: buttonsOf(
      panel,
      { x: origin.x - camera.x, y: origin.y - camera.y },
      unlocked,
      seconds.length
    ),
  };
};
