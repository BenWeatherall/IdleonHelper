// Collecting crops by the game's own state (ADR 0123). A click on a grown plot
// harvests it, but with a tool chosen in the bag the same click can dig the crop
// up, so nothing is clicked then (docs/game-data/farming.md).

import type { Game, LiveFarming } from "../../../game/game";
import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import { logger } from "../../../utils/logger";

const BAG = { image: "ui/map/world-6/town/farming/compost_bag" };

const IDLE_POLL_MS = 500;
const READY_POLL_MS = 250;
/** How long a click gets to show before it is sent again. */
const SHOWS_MS = 1500;
const MAX_CLICKS = 5;

type Plot = LiveFarming["plots"][number];
type Clicked = {
  at: number;
  clicks: number;
  multiplier: number;
  extraGrowth: number;
};

export type CollectDeps = {
  game: Pick<Game, "farming" | "waitFor" | "click">;
  /** Throws when the Run is cancelled. */
  wait: (ms: number) => Promise<void>;
  now: () => number;
};

/** A harvest takes all of it off; the plot may have grown again since. */
export const isHarvested = (
  plot: Plot,
  clicked: Pick<Clicked, "multiplier" | "extraGrowth">
): boolean =>
  !plot.isRipe ||
  plot.multiplier < clicked.multiplier ||
  (plot.multiplier === clicked.multiplier &&
    plot.extraGrowth < clicked.extraGrowth);

/** Why no plot can be clicked now; null when one can. */
export const whyNot = (farm: LiveFarming | null): string | null => {
  if (farm === null) {
    return "the game does not tell of the plots";
  }
  if (!farm.isOpen) {
    return "Farming is not open";
  }
  if (farm.clickDoes === "use a tool") {
    return "a tool is chosen in the compost bag. Choose none to go on";
  }
  if (farm.clickDoes === "lock") {
    return "the crop info is open. Go back in the bag to go on";
  }
  return null;
};

/** Harvests each plot that has grown to `minMultiplier` or more, until the Run
 *  is stopped. 0 takes every grown plot. */
export const collectByData = async (
  { game, wait, now }: CollectDeps,
  minMultiplier: number
): Promise<never> => {
  const options = getClickOptionsFromPreset("8x");
  const clicked = new Map<number, Clicked>();
  /** Medal plots that say they are grown, but give nothing. */
  const stuck = new Set<number>();
  let lastReason: string | null = null;
  let isSeen = false;

  for (;;) {
    // Asked before each click: the screen or the tool may be another by now.
    const farm = await game.farming();
    const reason = whyNot(farm);
    if (farm === null || reason !== null) {
      if (reason !== lastReason) {
        logger.log(`farming-collect-crops - waiting: ${reason}`);
      }
      lastReason = reason;
      isSeen = farm?.isOpen === true && isSeen;
      clicked.clear();
      await wait(IDLE_POLL_MS);
      continue;
    }
    lastReason = null;
    if (!isSeen) {
      // This also brings the Game window to its size, which the points are for.
      if ((await game.waitFor(BAG)).length === 0) {
        throw new Error("The game has Farming open, but it is not seen");
      }
      isSeen = true;
      continue;
    }

    for (const [index, before] of clicked) {
      const plot = farm.plots[index];
      if (!plot || isHarvested(plot, before)) {
        clicked.delete(index);
        logger.log(
          `farming-collect-crops - collected plot ${index + 1} at ${before.multiplier}x`
        );
      }
    }

    const next = farm.plots.findIndex((plot, index) => {
      if (!plot.isRipe) {
        stuck.delete(index);
      }
      const before = clicked.get(index);
      return (
        plot.isRipe &&
        plot.multiplier >= minMultiplier &&
        !stuck.has(index) &&
        (before === undefined || now() - before.at >= SHOWS_MS)
      );
    });
    const plot = farm.plots[next];
    if (!plot) {
      await wait(READY_POLL_MS);
      continue;
    }

    const clicks = (clicked.get(next)?.clicks ?? 0) + 1;
    if (clicks > MAX_CLICKS) {
      if (!plot.isMedal) {
        throw new Error(
          `Plot ${next + 1} was not collected: ${MAX_CLICKS} clicks did not show`
        );
      }
      logger.warn(
        `farming-collect-crops - leaving Medal plot ${next + 1}: ${MAX_CLICKS} clicks did not show`
      );
      stuck.add(next);
      clicked.delete(next);
      continue;
    }
    await game.click(plot.point, options);
    clicked.set(next, {
      at: now(),
      clicks,
      multiplier: plot.multiplier,
      extraGrowth: plot.extraGrowth,
    });
    // Lets a stop come through between two clicks.
    await wait(0);
  }
};
