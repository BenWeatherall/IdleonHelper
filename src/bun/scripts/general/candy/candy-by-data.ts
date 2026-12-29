// Using candy by the game's own state (ADR 0080): the slots of the bag say where
// it is and whether one was used, on every page of the bag.

import { BAG_PAGE, bagSlotAt, bagTabAt } from "../../../game/bags";
import type { Game, LiveBags } from "../../../game/game";
import { sendUntil } from "../../_shared/send-until";

/** The game's names of the candies the app offers (N.js). */
const ITEMS = new Map([
  ["1h", "Timecandy1"],
  ["2h", "Timecandy2"],
  ["4h", "Timecandy3"],
  ["12h", "Timecandy4"],
  ["24h", "Timecandy5"],
]);
/** Holding for 200 ms uses it (N.js). */
const HOLD = { holdTime: 300 } as const;
/** Half a slot: the image is in it when seen this near. */
const REACH = 37;
/** The character may be walking, when the game does nothing. */
const SENDS = 6;

export type CandyByDataDeps = {
  game: Pick<Game, "bags" | "waitFor" | "click">;
  log: (level: "info" | "warn", msg: string) => void;
  wait: (ms: number) => Promise<void>;
  now: () => number;
  candyType: string;
  /** Opens the Items screen; the game closes it with each candy. */
  openItems: () => Promise<boolean>;
};

/** Uses every candy of the kind in the bag; how many it did. */
export const candyByData = async (deps: CandyByDataDeps): Promise<number> => {
  const { game, log, candyType, openItems } = deps;
  const item = ITEMS.get(candyType);
  if (item === undefined) {
    throw new Error(`No candy of ${candyType} is known`);
  }
  const countIn = ({ bag }: LiveBags): number =>
    bag.slots.reduce((n, slot) => n + (slot.item === item ? slot.count : 0), 0);
  const read = async (): Promise<LiveBags> => {
    const bags = await game.bags();
    if (bags === null) {
      throw new Error("The game stopped answering");
    }
    return bags;
  };
  const start = countIn(await read());
  let seenAt: number | null = null;

  for (;;) {
    const bags = await read();
    const had = countIn(bags);
    if (had === 0) {
      log("info", `used ${start}, no candy of ${candyType} is left in the bag`);
      return start;
    }
    if (!(bags.isBagOpen || (await openItems()))) {
      throw new Error("The Items screen did not open");
    }
    const at = bags.bag.slots.findIndex(
      (slot) => slot.item === item && slot.count > 0
    );
    const page = Math.floor(at / BAG_PAGE);
    const isOnPage = async () => {
      const now = await game.bags();
      return now?.isBagOpen === true && now.bag.page === page;
    };
    if (!(await isOnPage())) {
      const send = async () => {
        if ((await read()).isBagOpen) {
          await game.click(bagTabAt(page, bags.bag.pages));
        }
      };
      if (!(await sendUntil(deps, { send, isDone: isOnPage }))) {
        throw new Error(`Page ${page + 1} of the bag did not open`);
      }
    }
    const to = bagSlotAt(at);
    if (seenAt !== at) {
      // The second source (ADR 0080). It also brings the window to its size.
      const seen = await game.waitFor({
        image: `items/candy_${candyType}`,
        threshold: 0.96,
      });
      if (
        !seen.some(
          ({ point }) =>
            Math.abs(point.x - to.x) <= REACH &&
            Math.abs(point.y - to.y) <= REACH
        )
      ) {
        throw new Error(
          `The game has the candy in slot ${at + 1}, but it is not seen there`
        );
      }
      seenAt = at;
    }
    const isUsed = await sendUntil(deps, {
      sends: SENDS,
      send: async () => {
        const now = await read();
        // Late, or the bag closed: a click now would land elsewhere.
        if (
          now.isBagOpen &&
          now.bag.page === page &&
          now.bag.slots[at]?.item === item &&
          countIn(now) === had
        ) {
          await game.click(to, HOLD);
        }
      },
      isDone: async () => {
        const now = await game.bags();
        return now !== null && countIn(now) < had;
      },
    });
    if (!isUsed) {
      throw new Error(
        "The game did not take the candy. It needs a map with AFK gains, and a character that stands still at its monster or skill"
      );
    }
    log("info", `used ${start - had + 1} of ${start}`);
  }
};
