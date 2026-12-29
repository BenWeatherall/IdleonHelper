// The AFK info, asked of the game itself (ADR 0080). Read over the debug port,
// and only read: see debug-port.ts. What each field is, and where the numbers
// come from: docs/game-data/cards.md.

import type { LiveAfkInfo } from "./game";

const MENU = 5;
const AFK_INFO = 10;

/** The game's own fields; null for one that is not there. */
export type RawAfkInfo = {
  menuType: number | null;
  menuType2: number | null;
  isShown: number | null;
  /** 1 until the game has worked its numbers out again. */
  isStale: number | null;
  target: string | null;
  name: string | null;
  activity: string | null;
  gains: string | null;
  multikill: number | null;
  tier: number | null;
  tierStart: number | null;
  nextTier: number | null;
  base: number | null;
  perTier: number | null;
  /** What the bar shows: tier, next tier and damage only with a multikill. */
  barStart: number | null;
  barEnd: number | null;
  barValue: number | null;
};

export const READ_AFK_INFO = `function () {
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
    const value = ask(() => {
      const one = read();
      return one === null || one === "" ? null : Number(one);
    });
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const script = ask(() => all.PixelHelperActor[1].behaviors.cache.h.ActorEvents_116.script);
  const info = ask(() => script._GeneralINFO);
  const rows = ask(() => script._DummyList2);
  const target = ask(() => all.MonsterDefinitionsGET.h[all.AFKtarget].h);
  return {
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    isShown: number(() => script._UIinventoryOn2[143]),
    isStale: number(() => info[50]),
    target: ask(() => String(all.AFKtarget)),
    name: ask(() => String(target.Name)),
    activity: ask(() => String(target.AFKtype)),
    gains: ask(() => String(rows[4])),
    multikill: number(() => info[91]),
    tier: number(() => info[92]),
    tierStart: number(() => info[93]),
    nextTier: number(() => info[94]),
    base: number(() => all.DNSM.h.MKtzioDN2),
    perTier: number(() => all.DNSM.h.MKtzioDN),
    barStart: number(() => rows[9]),
    barEnd: number(() => rows[10]),
    barValue: number(() => rows[11]),
  };
}`;

/** The numbers, once the game has them for what shows now. */
const numbersOf = (raw: RawAfkInfo): LiveAfkInfo["numbers"] => {
  const gains = raw.gains?.match(/^(\d+)%$/)?.[1];
  const { multikill, tier, tierStart, nextTier, barValue } = raw;
  if (raw.isStale !== 0 || gains === undefined) {
    return null;
  }
  const hasMultikill =
    raw.activity === "FIGHTING" &&
    multikill !== null &&
    tier !== null &&
    tierStart !== null &&
    nextTier !== null &&
    barValue !== null &&
    raw.barStart === tierStart &&
    raw.barEnd === nextTier;
  // The game overwrites them whenever it works a multikill out.
  const { base, perTier } = raw;
  const isOfIt =
    base !== null &&
    perTier !== null &&
    Math.floor(base + (tier ?? 0) * perTier) === multikill;
  return {
    gains: Number(gains),
    multikill: hasMultikill
      ? {
          percent: multikill,
          tier,
          damage: barValue,
          tierStart,
          nextTier,
          parts: isOfIt ? { base, perTier } : null,
        }
      : null,
  };
};

/** What the fields say; null when it is not known if the AFK info is open. */
export const afkInfoOf = (raw: RawAfkInfo): LiveAfkInfo | null => {
  const { menuType, menuType2, isShown, activity, target } = raw;
  if (menuType === null || menuType2 === null || isShown === null) {
    return null;
  }
  const isOpen = menuType === MENU && menuType2 === AFK_INFO && isShown === 1;
  return {
    isOpen,
    activity,
    target: (raw.name ?? target)?.replaceAll("_", " ") ?? null,
    numbers: isOpen ? numbersOf(raw) : null,
  };
};
