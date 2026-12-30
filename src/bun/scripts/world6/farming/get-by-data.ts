// Taking tickets out of Storage by the game's own state (ADR 0123): each into a
// slot of its own, since a pile is dropped as a whole. Every turn reads the
// game and makes the next step that is missing, so a step that was lost or
// undone is simply made again.

import {
  BAG_PAGE,
  bagSlotAt,
  bagTabAt,
  SPLIT_OK,
  SPLIT_SWITCH,
  STORAGE_PAGE,
  storageSlotAt,
  storageTabAt,
  SWITCHES,
} from "../../../game/bags";
import type { Game, LiveBags } from "../../../game/game";
import { sendUntil } from "../../_shared/send-until";
import { emptySlot, storedTicket, ticketsIn } from "./tickets";

const OK = { image: "ui/codex/quik-ref/storage/storage_ok" };
/** Half the button: its image is on it when seen this near. */
const OK_REACH = { x: 41, y: 23 } as const;

export type GetDeps = {
  game: Pick<Game, "bags" | "waitFor" | "click" | "drag">;
  log: (level: "info" | "warn", msg: string) => void;
  wait: (ms: number) => Promise<void>;
  now: () => number;
};

type Step = {
  name: string;
  send: () => Promise<void>;
  isDone: (bags: LiveBags) => boolean;
};

/** Moves up to `most` tickets; how many it did. Storage has to be open. */
export const getByData = async (
  deps: GetDeps,
  most: number
): Promise<number> => {
  const { game, log } = deps;
  const read = async (): Promise<LiveBags> => {
    const bags = await game.bags();
    if (!bags?.isStorageOpen) {
      throw new Error("Storage is not open");
    }
    if (bags.isLocked) {
      throw new Error("The items are locked in the game. Unlock them first");
    }
    return bags;
  };
  let isOkSeen = false;

  const nextStep = (bags: LiveBags, from: number, to: number): Step => {
    const { bag, storage, split } = bags;
    const bagPage = Math.floor(to / BAG_PAGE);
    const storagePage = Math.floor(from / STORAGE_PAGE);
    if (!storage.asksHowMany) {
      return storage.hasSwitches
        ? {
            name: "turn split stack on",
            send: () => game.click(SPLIT_SWITCH),
            isDone: (next) => next.storage.asksHowMany,
          }
        : {
            name: "open the switches of Storage",
            send: () => game.click(SWITCHES),
            isDone: (next) => next.storage.hasSwitches,
          };
    }
    if (bag.page !== bagPage) {
      return {
        name: `open page ${bagPage + 1} of the bag`,
        send: () => game.click(bagTabAt(bagPage, bag.pages)),
        isDone: (next) => next.bag.page === bagPage,
      };
    }
    if (storage.page !== storagePage) {
      return {
        name: `open page ${storagePage + 1} of Storage`,
        send: () => game.click(storageTabAt(storagePage)),
        isDone: (next) => next.storage.page === storagePage,
      };
    }
    if (split?.slot !== from) {
      return {
        name: "click the tickets in Storage",
        send: () => game.click(storageSlotAt(from, storage.isSmall)),
        isDone: (next) => next.split?.slot === from,
      };
    }
    const had = ticketsIn(bag.slots);
    return {
      name: `take a ticket into slot ${to + 1} of the bag`,
      send: async () => {
        // One that shows late would put a second ticket on the first.
        if (ticketsIn((await read()).bag.slots) === had) {
          await game.drag(SPLIT_OK, bagSlotAt(to), { instant: true });
        }
      },
      isDone: (next) => ticketsIn(next.bag.slots) > had,
    };
  };

  const start = ticketsIn((await read()).bag.slots);
  let got = 0;
  for (;;) {
    const bags = await read();
    const now = ticketsIn(bags.bag.slots) - start;
    if (now > got) {
      log("info", `ticket ${now}/${most}`);
    }
    got = now;
    if (got >= most) {
      return got;
    }
    const from = storedTicket(bags.storage);
    if (from === null) {
      log(got === 0 ? "warn" : "info", "no ticket is left in Storage");
      return got;
    }
    const to = emptySlot(bags.bag);
    if (to === null) {
      log("warn", "no empty slot in the bag, stopping");
      return got;
    }
    if (bags.split?.slot === from) {
      if (bags.split.amount !== 1) {
        throw new Error(
          `Storage would give ${bags.split.amount} tickets at once, not 1`
        );
      }
      if (!isOkSeen) {
        // The second source (ADR 0123). It also brings the window to its size.
        isOkSeen = (await game.waitFor(OK)).some(
          ({ point }) =>
            Math.abs(point.x - SPLIT_OK.x) <= OK_REACH.x &&
            Math.abs(point.y - SPLIT_OK.y) <= OK_REACH.y
        );
        if (!isOkSeen) {
          throw new Error(
            "The game asks how many tickets to take, but its OK is not seen"
          );
        }
        continue;
      }
    }
    const step = nextStep(bags, from, to);
    const isDone = async (): Promise<boolean> => {
      const next = await game.bags();
      return next !== null && step.isDone(next);
    };
    if (!(await sendUntil(deps, { send: step.send, isDone }))) {
      throw new Error(`Could not ${step.name}: it did not show`);
    }
  }
};
