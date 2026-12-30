// Trading crops with Legumulyte by the game's own state (ADR 0123). A trade
// takes all crops in stock for one ticket and gives beans by the root of what
// they are worth, so each plot is harvested and traded on its own. A ticket
// is only dropped when it is seen, crops are in stock and the character stands
// where it is his; docs/game-data/farming.md has the game's rule.

import { BAG_PAGE, bagSlotAt, bagTabAt } from "../../../game/bags";
import type { Game, LiveBags, LiveFarming } from "../../../game/game";
import { sendUntil } from "../../_shared/send-until";
import type { TripEnd } from "../../game-nav/trip";
import { isHarvested, whyNot } from "./collect-by-data";
import { FARMING_GRID, TICKET_DROP_TARGET } from "./farming-constants";
import type { FarmingOpened } from "./open-farming";
import {
  singleTicket,
  singleTickets,
  SLOT_REACH,
  TICKET_IMAGE,
  ticketsIn,
} from "./tickets";

const IDLE_POLL_MS = 500;
const POLL_MS = 100;
const HARVEST_CLICKS = 5;
/** How long a read may stay out before the Script gives up. */
const SILENT_MS = 5000;
/** The ticket falls to the ground before he takes it. A guess. */
const TAKES_MS = 10_000;
/** Goes at the way to him, when the character was moved off his ledge. */
const WAYS = 3;

export type TradeDeps = {
  game: Pick<
    Game,
    "farming" | "bags" | "whereabouts" | "look" | "waitFor" | "click" | "drag"
  >;
  log: (level: "info" | "warn" | "error", msg: string) => void;
  /** Throws when the Run is cancelled. */
  wait: (ms: number) => Promise<void>;
  now: () => number;
  openFarming: () => Promise<FarmingOpened>;
  goToTrader: () => Promise<TripEnd>;
  openItems: () => Promise<boolean>;
};

/** Reads until it is answered; throws when the game stays silent. */
const answered = async <T>(
  { wait, now }: TradeDeps,
  read: () => Promise<T | null>
): Promise<T> => {
  for (const end = now() + SILENT_MS; ;) {
    const answer = await read();
    if (answer !== null) {
      return answer;
    }
    if (now() >= end) {
      throw new Error("The game stopped telling of itself");
    }
    await wait(POLL_MS);
  }
};

/** From the top left on, as they are seen: the game counts from the bottom. */
const nextPlot = (
  { plots }: LiveFarming,
  done: ReadonlySet<number>,
  isMedal: boolean
): number | null => {
  const { COLUMNS } = FARMING_GRID;
  for (let row = Math.ceil(plots.length / COLUMNS) - 1; row >= 0; row--) {
    for (let index = row * COLUMNS; index < (row + 1) * COLUMNS; index++) {
      const plot = plots[index];
      if (plot?.isRipe && plot.isMedal === isMedal && !done.has(index)) {
        return index;
      }
    }
  }
  return null;
};

/** Harvests the next grown plot; false when there is none left. */
const harvestOne = async (
  deps: TradeDeps,
  done: Set<number>,
  { isMedal }: { isMedal: boolean }
): Promise<boolean> => {
  const { game, log, wait } = deps;
  if ((await deps.openFarming()) !== "open") {
    throw new Error("Farming did not open");
  }
  /** Waits while a click would do something else. */
  const ready = async (): Promise<LiveFarming> => {
    for (let last: string | null = null; ;) {
      const farm = await answered(deps, () => game.farming());
      const reason = whyNot(farm);
      if (reason === null) {
        return farm;
      }
      if (!farm.isOpen && last !== null) {
        throw new Error("Farming was closed");
      }
      if (reason !== last) {
        log("info", `waiting: ${reason}`);
        last = reason;
      }
      await wait(IDLE_POLL_MS);
    }
  };
  const farm = await ready();
  const index = nextPlot(farm, done, isMedal);
  if (index === null) {
    return false;
  }
  const before = farm.plots[index]!;
  const isDone = async (): Promise<boolean> => {
    const plot = (await game.farming())?.plots[index];
    return plot !== undefined && isHarvested(plot, before);
  };
  const isTaken = await sendUntil(deps, {
    sends: HARVEST_CLICKS,
    isDone,
    send: async () => {
      // A tool may be chosen meanwhile, or the last click have shown late.
      await ready();
      if (!(await isDone())) {
        await game.click(before.point);
      }
    },
  });
  done.add(index);
  if (!isTaken && isMedal) {
    // One can say it is grown, but give nothing.
    log("warn", `leaving Medal plot ${index + 1}: the clicks did not show`);
    return true;
  }
  if (!isTaken) {
    throw new Error(
      `Plot ${index + 1} was not collected: ${HARVEST_CLICKS} clicks did not show`
    );
  }
  log("info", `collected plot ${index + 1} at ${before.multiplier}x`);
  return true;
};

const bagOf = async (deps: TradeDeps): Promise<LiveBags> =>
  answered(deps, () => deps.game.bags());

/** Brings the ticket into view; its slot. */
const showTicket = async (deps: TradeDeps): Promise<number> => {
  const { game } = deps;
  const bags = await bagOf(deps);
  if (!bags.isBagOpen) {
    throw new Error("The Items screen is not open");
  }
  if (bags.isLocked) {
    throw new Error("The items are locked in the game. Unlock them to trade");
  }
  const slot = singleTicket(bags.bag);
  if (slot === null) {
    throw new Error("The ticket is gone from the bag");
  }
  const page = Math.floor(slot / BAG_PAGE);
  const isShown = async () => (await game.bags())?.bag.page === page;
  if (
    !(await isShown()) &&
    !(await sendUntil(deps, {
      send: () => game.click(bagTabAt(page, bags.bag.pages)),
      isDone: isShown,
    }))
  ) {
    throw new Error(`Page ${page + 1} of the bag did not open`);
  }
  // The second source (ADR 0123). It also brings the Game window to its size.
  const at = bagSlotAt(slot);
  const seen = await game.waitFor(TICKET_IMAGE);
  if (
    !seen.some(
      ({ point }) =>
        Math.abs(point.x - at.x) <= SLOT_REACH &&
        Math.abs(point.y - at.y) <= SLOT_REACH
    )
  ) {
    throw new Error(
      `The game has a ticket in slot ${slot + 1} of the bag, but it is not seen there`
    );
  }
  return slot;
};

/** Gives one ticket and all crops in stock; the beans it brought. */
const tradeOnce = async (deps: TradeDeps): Promise<number> => {
  const { game, log, wait, now } = deps;
  const had = ticketsIn((await bagOf(deps)).bag.slots);
  const { beans, cropKinds } = await answered(deps, () => game.farming());
  if (cropKinds === 0) {
    throw new Error("No crops are in stock, so no ticket is given");
  }
  const isDropped = async (): Promise<boolean> => {
    const bags = await game.bags();
    return bags !== null && ticketsIn(bags.bag.slots) < had;
  };
  for (let ways = 1; !(await isDropped()); ways++) {
    if (ways > WAYS) {
      throw new Error("The ticket did not leave the bag");
    }
    if ((await deps.goToTrader()) !== "there") {
      throw new Error("Legumulyte was not reached");
    }
    if (!(await deps.openItems())) {
      throw new Error("The Items screen did not open");
    }
    const slot = await showTicket(deps);
    let isMoved = false;
    await sendUntil(deps, {
      isDone: async () => isMoved || (await isDropped()),
      send: async () => {
        // Asked last: anywhere else the ticket would just lie on the ground.
        const bags = await game.bags();
        if (!(await game.whereabouts())?.trader?.isBy) {
          log("warn", "the character was moved away from Legumulyte");
          isMoved = true;
        } else if (
          bags?.isBagOpen &&
          bags.bag.page === Math.floor(slot / BAG_PAGE) &&
          singleTicket(bags.bag) === slot
        ) {
          await game.drag(bagSlotAt(slot), TICKET_DROP_TARGET, {
            instant: true,
          });
        }
      },
    });
  }
  for (const end = now() + TAKES_MS; ;) {
    const after = await game.farming();
    if (after !== null && after.beans > beans) {
      return after.beans - beans;
    }
    if (now() >= end) {
      throw new Error(
        "A ticket was dropped, but no beans came for it. It may lie on the ground by Legumulyte"
      );
    }
    await wait(POLL_MS);
  }
};

/** Trades the stock, then plot by plot, until the tickets or the grown plots
 *  are used up, or after `most` trades. How many it made. */
export const tradeByData = async (
  deps: TradeDeps,
  most: number
): Promise<number> => {
  const { game, log } = deps;
  const { bag } = await bagOf(deps);
  const single = singleTickets(bag);
  const others = ticketsIn(bag.slots) - single;
  if (others > 0) {
    log(
      "warn",
      `${others} tickets lie in a pile or a locked slot and are not used: only single ones are dropped`
    );
  }
  if (single === 0) {
    log("info", "no single tickets found in the bag");
    return 0;
  }
  const trades = Math.min(single, most);
  const { plots } = await answered(deps, () => game.farming());
  const medals = plots.filter(({ isMedal }) => isMedal);
  const done = new Set<number>();
  if (medals.length > 0) {
    log(
      "warn",
      `each trade sets the growth of the ${medals.length} Medal plots back`
    );
  }
  // What is grown on them would be lost with the first trade.
  for (const { isRipe } of medals) {
    if (isRipe) {
      await harvestOne(deps, done, { isMedal: true });
    }
  }
  const isStocked = async (): Promise<boolean> =>
    (await answered(deps, () => game.farming())).cropKinds > 0;
  let made = 0;
  while (made < trades) {
    if (
      !(await isStocked()) &&
      !(await harvestOne(deps, done, { isMedal: false }))
    ) {
      log(
        "info",
        `no grown plot is left, so ${single - made} tickets are kept`
      );
      break;
    }
    const beans = await tradeOnce(deps);
    made++;
    log("info", `trade ${made}/${trades}: ${beans.toPrecision(4)} beans`);
  }
  return made;
};
