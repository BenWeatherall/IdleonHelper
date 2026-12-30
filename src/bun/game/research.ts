// Research, asked of the game itself (ADR 0123). Read over the debug port, and
// only read: see debug-port.ts. What each field is: docs/game-data/research.md.

import type { LiveResearch, Point } from "./game";

const RESEARCH_MENU = 96;
/** Research in the skills of a character. */
const SKILL = 20;
/** Rolls in a row that missed. */
const MISSES = 514;
/** The town of World 7, and its box that opens the Research screen. */
const WORLD_7_TOWN = 300;
const DESK_REGION = 18;
/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
/** The parts of the game's `Research` that the read cannot do without. */
const PARTS = 8;
const ROLLS_LEFT = 2;

/** The game's own fields; null for one that is not there. */
export type RawResearch = {
  menuType: number | null;
  menuType2: number | null;
  map: number | null;
  isDrawn: number | null;
  mode: number | null;
  square: number | null;
  held: number | null;
  shape: number | null;
  /** By square: above 0 when it is offered to every shape once more. */
  offered: unknown[] | null;
  level: number | null;
  exp: number | null;
  misses: number | null;
  /** The game's `Research`, as the Save has it. */
  research: unknown[] | null;
  /** The sparkles on this map, and whether their panel is drawn. */
  sparkles: { observation: number | null; alpha: number | null }[] | null;
  camera: { x: number | null; y: number | null };
  desk: { x: number; y: number; width: number; height: number } | null;
};

export const READ_RESEARCH = `function () {
  const engine = this.engine;
  const all = engine.gameAttributes.h;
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
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const list = (read) => {
    const value = ask(read);
    return Array.isArray(value) ? value : null;
  };
  const script = ask(() => all.PixelHelperActor[27].behaviors.cache.h.ActorEvents_741.script);
  const info = ask(() => script._GenINFO);
  const map = number(() => all.CurrentMap);
  const actors = list(() => engine.allActors.mVals);
  const sparkles = actors && actors.flatMap((actor) => {
    const isOne = ask(
      () => !actor.dead && !actor.recycled && actor.getAnimation() === "Obs"
    );
    const held = isOne && ask(
      () => Object.values(actor.behaviors.cache.h)
        .map((one) => one.script && one.script._PersonalLIST)
        .find((one) => Array.isArray(one))
    );
    return held
      ? [{ observation: number(() => held[1]), alpha: number(() => held[0].__alpha) }]
      : [];
  });
  const region = map === ${WORLD_7_TOWN}
    ? (list(() => engine.regions.mVals) || []).find((one) => one && one.ID === ${DESK_REGION})
    : null;
  const desk = region && {
    x: number(() => region.realX),
    y: number(() => region.realY),
    width: number(() => region.regionWidth),
    height: number(() => region.regionHeight),
  };
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    map,
    isDrawn: number(() => script._UIinventory17On[0]),
    mode: number(() => info[0]),
    square: number(() => info[1]),
    held: number(() => info[3]),
    shape: number(() => info[6]),
    offered: list(() => info[11].slice()),
    level: number(() => all.Lv0[${SKILL}]),
    exp: number(() => all.Exp0[${SKILL}]),
    misses: number(() => all.OptionsListAccount[${MISSES}]),
    research: list(() => JSON.parse(JSON.stringify(all.Research))),
    sparkles,
    camera: { x: number(() => this.cameraX), y: number(() => this.cameraY) },
    desk: desk && !Object.values(desk).includes(null) ? desk : null,
  };
}`;

const MODES = new Map<number, LiveResearch["mode"]>([
  [0, "grid"],
  [1, "shapes"],
  [2, "notes"],
]);

const orNone = (index: number): number | null => (index >= 0 ? index : null);

const deskOf = ({ desk, camera: { x, y } }: RawResearch): Point | null =>
  desk === null || x === null || y === null
    ? null
    : {
        x: Math.round(desk.x + desk.width / 2 - x),
        y: Math.round(desk.y + desk.height / 2 - y) + TITLE_BAR,
      };

/** What the fields say; null when one that is needed is not there. */
export const researchOf = (raw: RawResearch): LiveResearch | null => {
  const { menuType, menuType2, isDrawn, mode, square, held, shape } = raw;
  const { level, exp, misses, research, offered, sparkles } = raw;
  const parts = research?.slice(0, PARTS);
  const rollsLeft = (research?.[PARTS - 1] as unknown[] | undefined)?.[
    ROLLS_LEFT
  ];
  if (
    menuType === null ||
    menuType2 === null ||
    isDrawn === null ||
    mode === null ||
    square === null ||
    held === null ||
    shape === null ||
    level === null ||
    exp === null ||
    misses === null ||
    research === null ||
    offered === null ||
    sparkles === null ||
    parts?.length !== PARTS ||
    !parts.every(Array.isArray) ||
    typeof rollsLeft !== "number"
  ) {
    return null;
  }
  const isOpen = menuType2 === RESEARCH_MENU && isDrawn === 1;
  return {
    isOpen,
    mode: isOpen ? (MODES.get(mode) ?? null) : null,
    square: isOpen ? orNone(square) : null,
    shape: isOpen ? orNone(shape) : null,
    isHolding: isOpen && held >= 0,
    offeredAgain: offered.flatMap((left, i) =>
      typeof left === "number" && left > 0 ? [i] : []
    ),
    level,
    exp,
    misses,
    rollsLeft,
    research,
    sparkles: sparkles.flatMap(({ observation, alpha }) =>
      observation === null
        ? []
        : [{ observation, isPanelShown: alpha !== null && alpha > 0 }]
    ),
    desk: deskOf(raw),
  };
};
