// Which screen the game has open, asked of the game itself (ADR 0079). With
// Steam's launch option `--remote-debugging-port=43917` the game's page answers
// on a local debug port; without it every read here is null and the Scripts go
// by the picture alone.
//
// How the port is reached, and the rule that it is only read: debug-port.ts.

import { afkInfoOf, type RawAfkInfo, READ_AFK_INFO } from "./afk-info";
import { alchemyOf, type RawAlchemy, READ_ALCHEMY } from "./alchemy";
import { bagsOf, type RawBags, READ_BAGS } from "./bags";
import { bossOf, READ_BOSS, type RawBoss } from "./boss";
import { cardsOf, type RawCards, READ_CARDS } from "./cards";
import { compassOf, type RawCompass, READ_COMPASS } from "./compass";
import {
  attach,
  DEBUG_PORT,
  LateAnswer,
  type Session,
  within,
} from "./debug-port";
import { emperorOf, READ_EMPEROR, type RawEmperor } from "./emperor";
import { farmingOf, type RawFarming, READ_FARMING } from "./farming";
import type {
  LiveBags,
  LiveBoss,
  LiveSummoning,
  LiveAlchemy,
  LiveAfkInfo,
  LiveCards,
  LiveResearch,
  LiveSushi,
  LiveWeeklyBattle,
  LiveCompass,
  LiveEmperor,
  LiveFarming,
  LiveTraps,
  LiveUpgrades,
  LiveWhereabouts,
  OpenScreen,
  UpgradeSkill,
} from "./game";
import { type RawResearch, READ_RESEARCH, researchOf } from "./research";
import { type RawSummoning, READ_SUMMONING, summoningOf } from "./summoning";
import { type RawSushi, READ_SUSHI, sushiOf } from "./sushi";
import { type RawTraps, READ_TRAPS, trapsOf } from "./traps";
import { type RawUpgrades, readUpgrades, upgradesOf } from "./upgrades";
import {
  type RawWeeklyBattle,
  READ_WEEKLY_BATTLE,
  weeklyBattleOf,
} from "./weekly-battle";
import {
  type RawWhereabouts,
  READ_WHEREABOUTS,
  whereaboutsOf,
} from "./whereabouts";

/** The longest a Script waits for one answer. A read takes about 1 ms on a
 *  quiet map, but up to 227 ms were seen live on a busy one, and a screen that
 *  opens holds the game up for longer. */
const READ_MS = 1000;
/** Late answers in a row after which the game counts as gone. Questions that
 *  wait for the same stall count as one. */
const MOST_LATE = 3;
/** Windows takes seconds to say that a port is closed, so it is asked rarely. */
const RETRY_MS = 30_000;

// ── What the numbers mean ───────────────────────────────────────────────────

/** The game's own fields, as read; docs/game-data/open-screen.md. */
export type ScreenFields = {
  scene: string | null;
  menuType: number | null;
  menuType2: number | null;
  codexTab: number | null;
  constructionTab: number | null;
};

/** The scene of the character list: there no menu is open either. */
const PLAYER_SELECT = "PlayerSelect";
const CODEX = 3;
const CARDS_TAB = 3;
/** Both fields at once: a panel with a screen of its own in it. */
const PANELS = new Map<string, OpenScreen>([
  ["1 0", { name: "items" }],
  ["1 6", { name: "storage" }],
  ["4 0", { name: "map" }],
  ["5 0", { name: "game menu" }],
  ["5 9", { name: "players" }],
  ["6 0", { name: "attacks" }],
  ["0.78 21", { name: "alchemy" }],
  // Opened from the attacks, which stay open below.
  ["6 32", { name: "trap totals" }],
  ["6 71", { name: "grimoire" }],
  ["6 76", { name: "compass" }],
  ["6 81", { name: "tesseract" }],
]);
/** The attacks, which stay open under the screen of a skill. */
const ATTACKS = 6;

const CONSTRUCTION = 28;
const FEATURES = new Map<number, OpenScreen>([
  [25, { name: "traps" }],
  [32, { name: "trap totals" }],
  [52, { name: "weekly battle" }],
  [54, { name: "farming" }],
  [59, { name: "summoning" }],
  [61, { name: "summoning" }],
  [71, { name: "grimoire" }],
  [76, { name: "compass" }],
  [78, { name: "emperor" }],
  [81, { name: "tesseract" }],
  [96, { name: "research" }],
  [97, { name: "minehead" }],
  [102, { name: "sushi station" }],
]);

/** The screen these fields stand for; null for any that is not known. */
export const screenOf = (fields: ScreenFields): OpenScreen | null => {
  const { scene, menuType, menuType2 } = fields;
  if (
    scene === null ||
    scene === PLAYER_SELECT ||
    menuType === null ||
    menuType2 === null
  ) {
    return null;
  }
  if (menuType === CODEX && menuType2 === 0) {
    return {
      name: "codex",
      isQuickRef: fields.codexTab === 2,
      ...(fields.codexTab === CARDS_TAB ? { isCards: true as const } : {}),
    };
  }
  if (menuType !== 0) {
    return PANELS.get(`${menuType} ${menuType2}`) ?? null;
  }
  if (menuType2 === CONSTRUCTION) {
    const tab = fields.constructionTab;
    return tab === 0 || tab === 1
      ? { name: "construction", tab: tab === 0 ? "buildings" : "cogs" }
      : null;
  }
  return menuType2 === 0 ? { name: "none" } : (FEATURES.get(menuType2) ?? null);
};

/** The screen a way may start from; null over the attacks, where the bar has no
 *  buttons, so the images find the way from there. */
export const startOfWay = (fields: ScreenFields): OpenScreen | null =>
  fields.menuType === ATTACKS && fields.menuType2 !== 0
    ? null
    : screenOf(fields);

// ── What runs in the game's page ────────────────────────────────────────────

export const READ_FIELDS = `function () {
  const all = this.engine.gameAttributes.h;
  const number = (read) => {
    try {
      const value = read();
      return typeof value === "number" ? value : null;
    } catch (error) {
      return null;
    }
  };
  const scene = this.engine.scene && this.engine.scene.name;
  return {
    scene: typeof scene === "string" ? scene : null,
    menuType: number(() => all.MenuType),
    menuType2: number(() => all.MenuType2),
    codexTab: number(() => all.OptionsList[12]),
    constructionTab: number(
      () => all.PixelHelperActor[8].behaviors.cache.h.ActorEvents_481.script._GenINFO[3]
    ),
  };
}`;

export type ScreenReader = {
  /** The open screen; null when it cannot be told. Never rejects, and never
   *  takes longer than two waits of `READ_MS`. */
  read: () => Promise<OpenScreen | null>;
  /** Where the character is; else as `read`. */
  readWhereabouts: () => Promise<LiveWhereabouts | null>;
  /** The traps and their panels; else as `read`. */
  readTraps: () => Promise<LiveTraps | null>;
  /** The Emperor; else as `read`. */
  readEmperor: () => Promise<LiveEmperor | null>;
  /** The Farming plots; else as `read`. */
  readFarming: () => Promise<LiveFarming | null>;
  /** Summoning; else as `read`. */
  readSummoning: () => Promise<LiveSummoning | null>;
  /** Research; else as `read`. */
  readResearch: () => Promise<LiveResearch | null>;
  /** The Sushi Station; else as `read`. */
  readSushi: () => Promise<LiveSushi | null>;
  /** The AFK info; else as `read`. */
  readAfkInfo: () => Promise<LiveAfkInfo | null>;
  /** The Cards screen; else as `read`. */
  readCards: () => Promise<LiveCards | null>;
  /** Alchemy; else as `read`. */
  readAlchemy: () => Promise<LiveAlchemy | null>;
  /** The Weekly Battle; else as `read`. */
  readWeeklyBattle: () => Promise<LiveWeeklyBattle | null>;
  /** The bag and Storage; else as `read`. */
  readBags: () => Promise<LiveBags | null>;
  /** The boss fight; else as `read`. */
  readBoss: () => Promise<LiveBoss | null>;
  /** The Compass; else as `read`. */
  readCompass: () => Promise<LiveCompass | null>;
  /** The upgrades of a class skill; else as `read`. */
  readUpgrades: (skill: UpgradeSkill) => Promise<LiveUpgrades | null>;
  close: () => void;
};

/**
 * Reads the open screen over the debug port. It attaches at the first read and
 * stays attached. After a failure it answers null for a while without asking.
 */
export const createScreenReader = ({
  port = DEBUG_PORT,
  retryMs = RETRY_MS,
}: { port?: number; retryMs?: number } = {}): ScreenReader => {
  let session: Session | null = null;
  let attaching: Promise<void> | null = null;
  let retryAt = 0;
  let late = 0;
  let lateAt = 0;
  let isClosed = false;

  const lose = (lost: Session): void => {
    if (session === lost) {
      session = null;
      retryAt = Date.now() + retryMs;
    }
    lost.close();
  };

  const start = async (): Promise<void> => {
    try {
      const opened = await attach(port, READ_FIELDS);
      if (isClosed) {
        opened.close();
        return;
      }
      session = opened;
      late = 0;
      void opened.closed.then(() => lose(opened));
    } catch {
      retryAt = Date.now() + retryMs;
    } finally {
      attaching = null;
    }
  };

  const ask = async <T>(
    question: (current: Session) => Promise<T | null>
  ): Promise<T | null> => {
    if (isClosed) {
      return null;
    }
    if (session === null) {
      if (attaching === null && Date.now() < retryAt) {
        return null;
      }
      attaching ??= start();
      await within(READ_MS, attaching).catch(() => {});
    }
    // Set by `start` meanwhile, which the compiler does not see.
    const current = session as Session | null;
    if (current === null) {
      return null;
    }
    const askedAt = performance.now();
    try {
      const answer = await within(READ_MS, question(current));
      late = 0;
      return answer;
    } catch (error) {
      if (!(error instanceof LateAnswer)) {
        lose(current);
      } else if (askedAt >= lateAt) {
        lateAt = performance.now();
        if (++late >= MOST_LATE) {
          lose(current);
        }
      }
      return null;
    }
  };

  const askScreen = async (current: Session) =>
    screenOf(await current.read<ScreenFields>(READ_FIELDS));

  return {
    read: () => ask(askScreen),
    readWhereabouts: () =>
      ask(async (current) => {
        const screen = startOfWay(
          await current.read<ScreenFields>(READ_FIELDS)
        );
        const raw = await current.read<RawWhereabouts>(READ_WHEREABOUTS);
        return whereaboutsOf(raw, screen);
      }),
    readEmperor: () =>
      ask(async (current) =>
        emperorOf(await current.read<RawEmperor>(READ_EMPEROR))
      ),
    readFarming: () =>
      ask(async (current) =>
        farmingOf(await current.read<RawFarming>(READ_FARMING))
      ),
    readSummoning: () =>
      ask(async (current) =>
        summoningOf(await current.read<RawSummoning>(READ_SUMMONING))
      ),
    readResearch: () =>
      ask(async (current) =>
        researchOf(await current.read<RawResearch>(READ_RESEARCH))
      ),
    readSushi: () =>
      ask(async (current) => sushiOf(await current.read<RawSushi>(READ_SUSHI))),
    readAfkInfo: () =>
      ask(async (current) =>
        afkInfoOf(await current.read<RawAfkInfo>(READ_AFK_INFO))
      ),
    readCards: () =>
      ask(async (current) => cardsOf(await current.read<RawCards>(READ_CARDS))),
    readAlchemy: () =>
      ask(async (current) =>
        alchemyOf(await current.read<RawAlchemy>(READ_ALCHEMY))
      ),
    readWeeklyBattle: () =>
      ask(async (current) =>
        weeklyBattleOf(await current.read<RawWeeklyBattle>(READ_WEEKLY_BATTLE))
      ),
    readBags: () =>
      ask(async (current) => bagsOf(await current.read<RawBags>(READ_BAGS))),
    readBoss: () =>
      ask(async (current) => bossOf(await current.read<RawBoss>(READ_BOSS))),
    readCompass: () =>
      ask(async (current) =>
        compassOf(await current.read<RawCompass>(READ_COMPASS))
      ),
    readTraps: () =>
      ask(async (current) => trapsOf(await current.read<RawTraps>(READ_TRAPS))),
    readUpgrades: (skill) =>
      ask(async (current) =>
        upgradesOf(skill, await current.read<RawUpgrades>(readUpgrades(skill)))
      ),
    close: () => {
      isClosed = true;
      session?.close();
      session = null;
    },
  };
};
