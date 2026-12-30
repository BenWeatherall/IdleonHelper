// Storing the bag and the coins by the game's own state (ADR 0123). Each button
// is clicked where the game takes the click, once its image is seen there, and
// the items and coins say whether it worked.

import {
  ALL_COINS,
  CLOSE_BOX,
  DEPOSIT_ALL,
  DEPOSIT_COINS,
  SWITCHES,
} from "../../../game/bags";
import type { Box, Game, ItemSlot, LiveBags, Point } from "../../../game/game";
import { sendUntil } from "../../_shared/send-until";

const PATH = "ui/codex/quik-ref/storage";
/** The items move one by one; as long as nothing moves, all have. */
const STILL_MS = 250;

export type StoreDeps = {
  game: Pick<Game, "bags" | "waitFor" | "click">;
  log: (level: "info" | "warn", msg: string) => void;
  wait: (ms: number) => Promise<void>;
  now: () => number;
};

const middleOf = ({ left, right, top, bottom }: Box): Point => ({
  x: Math.round((left + right) / 2),
  y: Math.round((top + bottom) / 2),
});

const isIn = ({ x, y }: Point, box: Box): boolean =>
  x > box.left && x < box.right && y > box.top && y < box.bottom;

/** What Deposit All moves: it leaves a slot that the player locked. */
const toStore = ({ bag }: LiveBags): ItemSlot[] =>
  bag.slots.filter(({ item, isLocked }) => item !== "Blank" && !isLocked);

/** Stores all items and coins. Storage has to be open. */
export const storeByData = async (deps: StoreDeps): Promise<void> => {
  const { game, log, wait } = deps;
  const read = async (): Promise<LiveBags> => {
    const bags = await game.bags();
    if (!bags?.isStorageOpen) {
      throw new Error("Storage is not open");
    }
    return bags;
  };
  const until = async (
    name: string,
    send: () => Promise<void>,
    done: (bags: LiveBags) => boolean
  ): Promise<void> => {
    const isDone = async () => {
      const bags = await game.bags();
      return bags !== null && done(bags);
    };
    if (!(await sendUntil(deps, { send, isDone }))) {
      throw new Error(`Could not ${name}: it did not show`);
    }
  };
  /** Clicks only while `isWanted`: with no box open, a click there would take
   *  an item out of Storage. */
  const clickWhile = async (
    button: Box | Point,
    isWanted: (bags: LiveBags) => boolean
  ): Promise<void> => {
    if (isWanted(await read())) {
      await game.click("x" in button ? button : middleOf(button));
    }
  };
  /** The second source (ADR 0123). It also brings the window to its size. */
  const see = async (name: string, image: string, button: Box) => {
    const seen = await game.waitFor({ image: `${PATH}/${image}` });
    if (!seen.some(({ point }) => isIn(point, button))) {
      throw new Error(`The game has ${name} open, but its button is not seen`);
    }
  };
  const hasBox = ({ coins, split }: LiveBags) =>
    coins.box !== null || split !== null;

  if (hasBox(await read())) {
    await until(
      "close the box that asks how many",
      () => clickWhile(CLOSE_BOX, hasBox),
      (bags) => !hasBox(bags)
    );
  }

  const before = await read();
  const items = toStore(before);
  if (items.length === 0) {
    log("info", "no item to store");
  } else {
    if (before.isLocked) {
      throw new Error("The items are locked in the game. Unlock them first");
    }
    if (!before.storage.hasSwitches) {
      await until(
        "open the switches of Storage",
        () => clickWhile(SWITCHES, (bags) => !bags.storage.hasSwitches),
        (bags) => bags.storage.hasSwitches
      );
    }
    await see("the switches of Storage", "deposit_all", DEPOSIT_ALL);
    const hasMoved = (bags: LiveBags) => toStore(bags).length < items.length;
    await until(
      "store the items (is Storage full?)",
      () => clickWhile(DEPOSIT_ALL, (bags) => !hasMoved(bags)),
      hasMoved
    );
    let left = toStore(await read()).length;
    for (;;) {
      await wait(STILL_MS);
      const now = toStore(await read()).length;
      if (now === left) {
        break;
      }
      left = now;
    }
    log("info", `stored ${items.length - left} of ${items.length} slots`);
    if (left > 0) {
      log(
        "warn",
        `${left} slots stay in the bag: Storage has no room for them`
      );
    }
  }

  const { carried, stored } = (await read()).coins;
  if (carried <= 0) {
    log("info", "no coins to store");
    return;
  }
  await see("Storage", "deposit_cash", DEPOSIT_COINS);
  await until(
    "ask to deposit coins",
    () => clickWhile(DEPOSIT_COINS, (bags) => !hasBox(bags)),
    ({ coins }) => coins.box === "deposit"
  );
  await see("the box for coins", "deposit_cash_max", ALL_COINS);
  await until(
    "deposit the coins",
    () => clickWhile(ALL_COINS, ({ coins }) => coins.box === "deposit"),
    ({ coins }) =>
      coins.box === null &&
      // A few coins do not show in a very large sum.
      (coins.stored > stored || coins.carried < carried)
  );
  log("info", "stored the coins");
};
