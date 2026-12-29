// Upgrades bubbles by the game's own state (ADR 0080): it says which page and
// which panel each cauldron shows, and what level each bubble has. The image of
// a bubble and of UPGRADE must be seen where the game has it before a click.
// Only what a read shows did not land is sent again (docs/game-input.md).
//
// With a bubble's panel open, a button at the top of the screen pays with atom
// particles instead: nothing here clicks above the bubbles but the Brewing tab,
// which is far to its left.

import type { Selections } from "@/types/alchemy";
import type { Game, LiveAlchemy, Point } from "../../../game/game";
import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import { logger } from "../../../utils/logger";
import { sendUntil } from "../../_shared/send-until";
import {
  ALCHEMY_BUBBLE_MATCHER,
  ALCHEMY_CLICKS_PER_BUBBLE,
  ALCHEMY_UI_MATCHER,
  ALCHEMY_UPGRADE_BUTTON,
  CAULDRON_ORDER,
  type CauldronKey,
} from "./alchemy-upgrade-constants";
import { nameInGame } from "./bubble-names";

/** One click in 40 ms. The game takes one a frame, and its frame is longer after
 *  an upgrade: at 10 ms it took two of three. */
const CLICKS = getClickOptionsFromPreset("4x");
/** Few enough that a stop is soon, and each lot is read back. */
const LOT = 20;
/** Lots in a row that give no level before it is taken as not payable. */
const IDLE_LOTS = 2;
const POLL_MS = 50;
const SILENT_MS = 5000;
/** A lot's first level shows within this, and its last this long after. */
const SHOWS_MS = 1500;
const STILL_MS = 250;
/** A picture is on its button when seen this near; live it was 6 at most. */
const REACH = 20;
/** Half the box that a bubble is looked for in. */
const LOOKS = 90;

export type UpgradeDeps = {
  game: Pick<Game, "alchemy" | "waitFor" | "click">;
  /** Throws when the Run is cancelled. */
  wait: (ms: number) => Promise<void>;
  now: () => number;
};

type Bubble = { cauldron: number; index: number; name: string; image: string };

const levelOf = (at: LiveAlchemy, bubble: Bubble): number =>
  at.cauldrons[bubble.cauldron]!.bubbles[bubble.index]!.level;

const read = async ({ game, wait, now }: UpgradeDeps): Promise<LiveAlchemy> => {
  for (const end = now() + SILENT_MS; ;) {
    const isLast = now() >= end;
    const at = await game.alchemy();
    if (at !== null) {
      if (!at.isOpen || at.tab !== "brewing") {
        throw new Error("The Brewing tab of Alchemy is no longer open");
      }
      return at;
    }
    if (isLast) {
      throw new Error("The game no longer tells of its Alchemy");
    }
    await wait(POLL_MS);
  }
};

const isNear = (a: Point, b: Point, reach: number): boolean =>
  Math.abs(a.x - b.x) <= reach && Math.abs(a.y - b.y) <= reach;

/** A panel can lie over an arrow or a bubble. */
const closePanel = async (deps: UpgradeDeps): Promise<void> => {
  if (!(await read(deps)).hasPanel) {
    return;
  }
  const isDone = await sendUntil(deps, {
    send: async () => {
      await deps.game.click((await read(deps)).brewingAt);
    },
    isDone: async () => !(await read(deps)).hasPanel,
  });
  if (!isDone) {
    throw new Error("The panel over the bubbles does not close");
  }
};

/** One page a time, so a late click is seen and put right. */
const turnTo = async (deps: UpgradeDeps, bubble: Bubble): Promise<boolean> => {
  const pageOf = (at: LiveAlchemy): number =>
    at.cauldrons[bubble.cauldron]!.page;
  for (;;) {
    const from = (await read(deps)).cauldrons[bubble.cauldron]!;
    const to = from.bubbles[bubble.index]!.page;
    if (from.page === to) {
      return true;
    }
    const isUp = to > from.page;
    if (isUp && !from.canGoUp) {
      return false;
    }
    const isDone = await sendUntil(deps, {
      send: async () => {
        if (pageOf(await read(deps)) === from.page) {
          await deps.game.click(isUp ? from.upAt : from.downAt);
        }
      },
      isDone: async () => pageOf(await read(deps)) !== from.page,
    });
    if (!isDone) {
      return false;
    }
  }
};

const isChosen = ({ chosen }: LiveAlchemy, bubble: Bubble): boolean =>
  chosen?.cauldron === bubble.cauldron && chosen.index === bubble.index;

/** Opens the panel of the bubble; says why when it cannot. */
const choose = async (
  deps: UpgradeDeps,
  bubble: Bubble
): Promise<string | null> => {
  await closePanel(deps);
  if (!(await turnTo(deps, bubble))) {
    return "its page did not come into view";
  }
  const { at } = (await read(deps)).cauldrons[bubble.cauldron]!.bubbles[
    bubble.index
  ]!;
  const seen = await deps.game.waitFor({
    image: bubble.image,
    matcher: ALCHEMY_BUBBLE_MATCHER,
    region: {
      x: Math.max(0, at.x - LOOKS),
      y: Math.max(0, at.y - LOOKS),
      width: 2 * LOOKS,
      height: 2 * LOOKS,
    },
  });
  if (!seen.some(({ point }) => isNear(point, at, REACH))) {
    return `no click: the game has it at ${at.x},${at.y}, but its image is not seen there`;
  }
  const isDone = await sendUntil(deps, {
    // A second click on a bubble closes its panel again.
    send: async () => {
      if (!(await read(deps)).hasPanel) {
        await deps.game.click(at);
      }
    },
    isDone: async () => isChosen(await read(deps), bubble),
  });
  return isDone ? null : "its panel did not open";
};

/** Waits until the lot's levels have come in. */
const levelAfter = async (
  deps: UpgradeDeps,
  bubble: Bubble,
  before: number
): Promise<number> => {
  let level = before;
  let changedAt = deps.now();
  for (;;) {
    const isLast =
      deps.now() - changedAt >= (level > before ? STILL_MS : SHOWS_MS);
    const now = levelOf(await read(deps), bubble);
    if (now !== level) {
      level = now;
      changedAt = deps.now();
    } else if (isLast) {
      return level;
    }
    await deps.wait(POLL_MS);
  }
};

/** The game draws the panel anew after each level, and has none meanwhile. */
const readChosen = async (
  deps: UpgradeDeps,
  bubble: Bubble
): Promise<LiveAlchemy | null> => {
  for (const end = deps.now() + SHOWS_MS; ;) {
    const isLast = deps.now() >= end;
    const at = await read(deps);
    if (isChosen(at, bubble)) {
      return at;
    }
    if (isLast) {
      return null;
    }
    await deps.wait(POLL_MS);
  }
};

/** Clicks UPGRADE in lots; says why when it cannot. */
const buy = async (
  deps: UpgradeDeps,
  bubble: Bubble
): Promise<{ gained: number; clicks: number; problem: string | null }> => {
  let gained = 0;
  let clicks = 0;
  let idle = 0;
  while (clicks < ALCHEMY_CLICKS_PER_BUBBLE && idle < IDLE_LOTS) {
    if ((await readChosen(deps, bubble)) === null) {
      return { gained, clicks, problem: "its panel is no longer open" };
    }
    const seen = await deps.game.waitFor({
      image: ALCHEMY_UPGRADE_BUTTON,
      matcher: ALCHEMY_UI_MATCHER,
    });
    const at = await readChosen(deps, bubble);
    if (at === null) {
      return { gained, clicks, problem: "its panel is no longer open" };
    }
    const { upgradeAt } = at.chosen!;
    if (!seen.some(({ point }) => isNear(point, upgradeAt, REACH))) {
      return {
        gained,
        clicks,
        problem: `no click: the game has UPGRADE at ${upgradeAt.x},${upgradeAt.y}, but it is not seen there`,
      };
    }
    const before = levelOf(at, bubble);
    const times = Math.min(LOT, ALCHEMY_CLICKS_PER_BUBBLE - clicks);
    await deps.game.click(upgradeAt, { ...CLICKS, times });
    clicks += times;
    const level = await levelAfter(deps, bubble, before);
    idle = level > before ? 0 : idle + 1;
    gained += level - before;
  }
  return { gained, clicks, problem: null };
};

const wantedOf = (selections: Selections, at: LiveAlchemy): Bubble[] =>
  CAULDRON_ORDER.flatMap((key: CauldronKey, cauldron) =>
    (selections[key] ?? []).map((image) => {
      const name = nameInGame(key, image);
      const index = at.cauldrons[cauldron]!.bubbles.findIndex(
        (bubble) => bubble.name === name
      );
      if (name === null || index === -1) {
        throw new Error(`The game has no bubble for ${image}`);
      }
      return { cauldron, index, name: name.replaceAll("_", " "), image };
    })
  );

/** On the open Brewing tab. Throws at the end when a bubble could not be
 *  reached; one that cannot be paid for now is only told of. */
export const upgradeByData = async (
  deps: UpgradeDeps,
  selections: Selections
): Promise<void> => {
  const failed: string[] = [];
  for (const bubble of wantedOf(selections, await read(deps))) {
    const from = levelOf(await read(deps), bubble);
    if (from === 0) {
      logger.warn(`alchemy-upgrade - ${bubble.name} is not unlocked yet`);
      continue;
    }
    let problem = await choose(deps, bubble);
    let gained = 0;
    if (problem === null) {
      const bought = await buy(deps, bubble);
      ({ gained, problem } = bought);
      logger.log(
        `alchemy-upgrade - ${bubble.name} ${from} -> ${from + gained} with ${bought.clicks} clicks${gained === 0 && problem === null ? ": it cannot be paid for now" : ""}`
      );
    }
    if (problem !== null) {
      logger.warn(`alchemy-upgrade - ${bubble.name}: ${problem}`);
      failed.push(bubble.name);
    }
  }
  await closePanel(deps);
  if (failed.length > 0) {
    throw new Error(`Alchemy: could not upgrade ${failed.join(", ")}`);
  }
};
