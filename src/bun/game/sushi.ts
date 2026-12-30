// The Sushi Station, asked of the game itself (ADR 0123). Read over the debug
// port, and only read: see debug-port.ts. What each field is:
// docs/game-data/sushi-station.md.

import type { LiveSushi } from "./game";

const SUSHI_MENU = 102;
/** Research in the skills of a character. */
const RESEARCH_SKILL = 20;
/** Tier Vision, on or off. */
const TIER_VISION = 522;
/** The parts of the game's `Sushi`, and how long each must be at least: the
 *  Board and its Plates, the upgrades, the Fires, the numbers up to the best
 *  Combo, and the discoveries, EXP and levels of the 64 Tiers. */
const PART_LENGTHS = [120, 120, 46, 15, 9, 64, 64, 64] as const;

/** The game's own fields; null for one that is not there. */
export type RawSushi = {
  menuType2: number | null;
  isDrawn: number | null;
  tab: number | null;
  move: number | null;
  held: number | null;
  topRow: number | null;
  doubler: number | null;
  tierVision: number | null;
  research: number | null;
  /** The game's `Sushi`, as the Save has it. */
  sushi: unknown[] | null;
};

export const READ_SUSHI = `function () {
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
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const script = ask(() => all.PixelHelperActor[27].behaviors.cache.h.ActorEvents_741.script);
  const info = ask(() => script._GenINFO);
  return {
    menuType2: number(() => all.MenuType2),
    isDrawn: number(() => script._UIinventory17On[64]),
    tab: number(() => info[142]),
    move: number(() => info[150]),
    held: number(() => info[151]),
    topRow: number(() => info[145]),
    doubler: number(() => info[244]),
    tierVision: number(() => all.OptionsListAccount[${TIER_VISION}]),
    research: number(() => all.Lv0[${RESEARCH_SKILL}]),
    sushi: ask(() => JSON.parse(JSON.stringify(all.Sushi))),
  };
}`;

const TABS = new Map<number, NonNullable<LiveSushi["tab"]>>([
  [0, "sushi"],
  [1, "upgrade"],
  [2, "bonus"],
]);

/** The parts as numbers; null when one is short or holds something else. A
 *  large number may be kept as text. */
const partsOf = (sushi: unknown[] | null): number[][] | null => {
  if (!Array.isArray(sushi)) {
    return null;
  }
  const parts = PART_LENGTHS.map((_, i) => {
    const part = sushi[i];
    return Array.isArray(part)
      ? part.map((value) =>
          typeof value === "number" ||
          (typeof value === "string" && value.trim() !== "")
            ? Number(value)
            : Number.NaN
        )
      : [];
  });
  return parts.every(
    (part, i) => part.length >= PART_LENGTHS[i]! && part.every(Number.isFinite)
  )
    ? parts
    : null;
};

/** What the fields say; null when one that is needed is not there. */
export const sushiOf = (raw: RawSushi): LiveSushi | null => {
  const { menuType2, isDrawn, tab, move, held, topRow } = raw;
  const { doubler, tierVision, research } = raw;
  const sushi = partsOf(raw.sushi);
  if (
    menuType2 === null ||
    isDrawn === null ||
    tab === null ||
    move === null ||
    held === null ||
    topRow === null ||
    doubler === null ||
    tierVision === null ||
    research === null ||
    sushi === null
  ) {
    return null;
  }
  const isOpen = menuType2 === SUSHI_MENU && isDrawn === 1;
  return {
    isOpen,
    tab: isOpen ? (TABS.get(tab) ?? null) : null,
    isMoveOn: isOpen && move === 1,
    isHolding: isOpen && held >= 0,
    isTierVisionOn: tierVision === 1,
    isDoublerOn: isOpen && doubler === 1,
    topRow: isOpen && tab === 1 ? topRow : null,
    research,
    sushi,
  };
};
