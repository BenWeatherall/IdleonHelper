// Research as it is in the game now (#420): the newest Save, with all that
// this app did since and no Save shows yet, or what the game itself says once
// it is asked (ADR 0123). Every mode of the Research Script starts from it.

import { parseResearch } from "../../../../parsers/research";
import { parseWhereabouts } from "../../../../parsers/whereabouts";
import { owned, type ResearchAccount } from "../../../../shared/research/rules";
import { savedAccountOf } from "../../../../shared/research/saved-account";
import {
  ownedShapes,
  type Owners,
  withOwners,
} from "../../../../shared/research/shape-job";
import { CLOUD_WRITE_INTERVAL_MS } from "../../../../shared/save-lag";
import type { GridShape, Lens, ResearchData } from "../../../../types/research";
import type { Whereabouts } from "../../../../types/whereabouts";
import type { Game, LiveResearch } from "../../../game/game";
import type { RunSave } from "../../../save/run-save";
import type { SaveSnapshot } from "../../../save/save-holder";
import type { AwayLog } from "../../_shared/away/away";
import { SAVE_TRAVEL_MS } from "../../_shared/save-age";
import type { BuyMemory } from "./buy-memory";
import type { LensMemory } from "./lens-memory";
import { withLive } from "./live";
import type { ResearchTripMemory } from "./memory";
import type { ShapeLayout, ShapeMemory } from "./shape-memory";

/** What the Runs left in the game, kept while the app runs. */
export type Memories = {
  trips: ResearchTripMemory;
  buys: BuyMemory;
  lenses: LensMemory;
  shapes: ShapeMemory;
};

export type Saved = {
  research: ResearchData;
  character: number;
  account: ResearchAccount;
  /** The game's clock, in seconds. */
  clock: number | null;
  lenses: Lens[];
  /** Where the owned Grid shapes lie. */
  shapes: GridShape[];
  whereabouts: Whereabouts;
};

/** What a Save holds, or why it is not enough. A few milliseconds' work: only
 *  Research and the whereabouts keys are parsed. */
export const savedOf = ({ save }: SaveSnapshot): Saved | string => {
  const research = parseResearch(save);
  if (research === null) {
    return "the Save holds no Research";
  }
  const saved = savedAccountOf(research);
  const whereabouts = parseWhereabouts(save);
  if (saved === null || whereabouts === null) {
    return "the Save does not say which character is active, or where";
  }
  return {
    ...saved,
    research,
    lenses: research.lenses,
    shapes: research.shapes.slice(0, ownedShapes(saved.account)),
    whereabouts,
  };
};

const lensesOwned = (account: ResearchAccount): number =>
  Object.values(owned(account).value.lenses).reduce((sum, n) => sum + n, 0);

/** Levels a character may gain between a Save and now. More, or fewer than it
 *  had, is another character. */
const MOST_GAINED = 5;

type ResearchNowDeps = {
  game: Pick<Game, "research">;
  save: RunSave;
  now: () => number;
  log: AwayLog;
  memories: Memories;
};

export type ResearchNow = ReturnType<typeof followResearch>;

/** Research from a Save on; `newer` takes the ones that follow. */
const followResearch = (
  { game, save, now, log, memories }: ResearchNowDeps,
  first: SaveSnapshot,
  start: Saved
) => {
  const { trips, buys, lenses, shapes } = memories;
  const { character } = start;
  trips.belongsTo(character);
  let builtAt = lenses.builtAt(first);
  let snapshot = first;
  /** By the Save alone. */
  let bySave = start;
  /** What the game said last. `at` is as a Save's `builtAt`: one that shows as
   *  much is on its way for `SAVE_TRAVEL_MS`. */
  let live: { screen: LiveResearch; saved: Saved; at: number } | null = null;
  const savedNow = (): Saved => live?.saved ?? bySave;
  const builtNow = (): number => live?.at ?? builtAt;

  const readFrom = (screen: LiveResearch): Saved | null => {
    const read = savedOf({
      ...snapshot,
      save: withLive(snapshot.save, screen),
    });
    return typeof read === "string" ? null : read;
  };

  /** Asks the game itself; false when it does not tell. */
  const sync = async (): Promise<boolean> => {
    const askedAt = now();
    const screen = await game.research();
    const { level } = bySave.account;
    const read =
      screen === null ||
      screen.level < level ||
      screen.level > level + MOST_GAINED
        ? null
        : readFrom(screen);
    if (screen === null || read === null) {
      return false;
    }
    live = { screen, saved: read, at: askedAt + SAVE_TRAVEL_MS + 1 };
    return true;
  };

  /** Takes a Save when it is from after `from`: one built again from the same
   *  game data, or from the cache, shows nothing new (#446). */
  const take = (newer: SaveSnapshot, from: number): boolean => {
    const newerBuiltAt = lenses.builtAt(newer);
    if (newerBuiltAt <= from) {
      return false;
    }
    const read = savedOf(newer);
    if (typeof read === "string") {
      return false;
    }
    if (read.character !== character) {
      throw new Error("another character is active now");
    }
    builtAt = newerBuiltAt;
    snapshot = newer;
    bySave = read;
    if (live !== null) {
      const again = live.at > builtAt ? readFrom(live.screen) : null;
      live = again && { ...live, saved: again };
    }
    return true;
  };

  const lensesNow = (): { lenses: Lens[]; sure: boolean } =>
    lenses.lenses({
      lenses: savedNow().lenses,
      builtAt: builtNow(),
    });
  const layoutNow = (): ShapeLayout & { sure: boolean } =>
    shapes.layout(character, {
      shapes: savedNow().shapes,
      squares: savedNow().account.squares,
      offeredAgain: live?.screen.offeredAgain,
      builtAt: builtNow(),
    });
  const accountWith = (owners: Owners): ResearchAccount => {
    const found = new Set(trips.trip(now()).found);
    const { account: known } = savedNow();
    const { observations } = known;
    const account = buys.withBought(character, known, builtNow());
    return {
      ...account,
      lenses: lensesNow().lenses,
      squares: withOwners(account.squares, owners),
      observations: observations.some((one, o) => !one.found && found.has(o))
        ? observations.map((one, o) =>
            found.has(o) ? { ...one, found: true } : one
          )
        : observations,
    };
  };

  /** Whether the Save, and what this Run saw, say where everything is: not
   *  while an earlier Run sent input that the Save cannot show. */
  const isSure = (): boolean =>
    lensesNow().sure &&
    layoutNow().sure &&
    buys.isSure(character, builtNow()) &&
    trips.isSure(builtNow());
  /** The first time a Save can show all that was done. */
  const shownFrom = (): number =>
    Math.max(
      lenses.shownFrom(),
      shapes.shownFrom(character),
      buys.shownFrom(character),
      trips.shownFrom()
    );
  /** Waits for a Save from after `after`; false when none came. */
  const newer = async (after: number, timeoutMs: number): Promise<boolean> => {
    const deadline = now() + timeoutMs;
    const from = Math.max(after, builtAt);
    for (let since = from; now() < deadline;) {
      const next = await save.waitForNewer(since, {
        timeoutMs: deadline - now(),
      });
      if (next === null) {
        return false;
      }
      since = next.receivedAt;
      if (take(next, from)) {
        return true;
      }
    }
    return false;
  };

  const newerResearch = async (
    after: number,
    timeoutMs: number
  ): Promise<boolean> =>
    ((await sync()) && builtNow() > after) || newer(after, timeoutMs);

  return {
    character,
    /** The Save alone, or with what the game said since. */
    saved: savedNow,
    /** When the game data of that Save first came to the app; 0 for one from
     *  the cache, which shows nothing done since. */
    builtAt: builtNow,
    sync,
    /** Whether `saved` is by the game itself. */
    isLive: (): boolean => live !== null,
    /** When that Save was built, also one from the cache. */
    savedAt: (): number => snapshot.lastUpdated ?? snapshot.receivedAt,
    lenses: lensesNow,
    layout: layoutNow,
    accountWith,
    account: () => accountWith(layoutNow().owners),
    /** Lenses the account has earned and the Save lacks: the game gives them
     *  their kind when the Research screen opens. */
    lensesWaiting: (): number =>
      Math.max(
        0,
        lensesOwned(accountWith(layoutNow().owners)) - savedNow().lenses.length
      ),
    isSure,
    shownFrom,
    /** The newest Save, which alone says where the character is. */
    newer,
    /** Research from after `after`: the game's own word, else a newer Save. */
    newerResearch,
    /** Asks the game, or waits for a Save that shows what earlier Runs did, when
     *  the last one cannot; false when neither came. */
    makeSure: async (): Promise<boolean> => {
      if (isSure()) {
        return true;
      }
      log(
        "info",
        "the last Save is older than what an earlier Run did: ask the game, or wait for a newer one, at most 5 minutes"
      );
      return newerResearch(shownFrom(), CLOUD_WRITE_INTERVAL_MS);
    },
  };
};

/** Research as a new Run finds it, or why the Save does not tell. */
export const researchNow = (deps: ResearchNowDeps): ResearchNow | string => {
  const { trips, buys, lenses, shapes } = deps.memories;
  for (const memory of [trips, buys, lenses, shapes]) {
    memory.newRun();
  }
  const first = deps.save.latest();
  const start =
    first === null ? "no Save yet, sign in to sync one" : savedOf(first);
  return first === null || typeof start === "string"
    ? String(start)
    : followResearch(deps, first, start);
};
