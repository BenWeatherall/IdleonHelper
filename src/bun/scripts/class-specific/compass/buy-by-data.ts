// Buys Compass upgrades by the game's own state (ADR 0123): the game says where
// each upgrade lies, which one is chosen and at what level it is. Only what a
// read shows did not land is sent again (docs/game-input.md).

import type { UpgraderStep } from "@/types/upgrader";
import { COMPASS_VIEW, isIn } from "../../../game/compass";
import type { Game, LiveCompass, Point } from "../../../game/game";
import {
  getClickOptionsFromPreset,
  getDragOptionsFromPreset,
} from "../../../game/game-defaults";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { WHEEL_DELTA } from "./compass-utils";

const CLICK = getClickOptionsFromPreset("2x");
const DRAG = { ...getDragOptionsFromPreset("2x"), instant: true };
/** Few enough that a stop is soon, and each lot is read back. */
const MOST_CLICKS = 25;
/** Inputs in a row that change nothing before it is given up. */
const TRIES = 3;
/** Far more than the way across the whole map takes. */
const MOST_MOVES = 30;
const POLL_MS = 50;
const SHOWS_MS = 1500;
const SILENT_MS = 5000;
/** From 0.4, the smallest, to 1. */
const ZOOM_STEPS = 6;

const MIDDLE: Point = {
  x: Math.round((COMPASS_VIEW.left + COMPASS_VIEW.right) / 2),
  y: Math.round((COMPASS_VIEW.top + COMPASS_VIEW.bottom) / 2),
};
/** The longest drag that starts and ends in the view. */
const FAR = { x: 560, y: 280 };

const within = (value: number, most: number): number =>
  Math.max(-most, Math.min(most, value));

export const buyByData = async (
  steps: readonly UpgraderStep[],
  nameOf: (index: number) => string,
  game: Game,
  token: CancellationToken
): Promise<void> => {
  /** Stops when the game is silent: the images do not show what was bought. */
  const read = async (): Promise<LiveCompass> => {
    for (const end = Date.now() + SILENT_MS; ;) {
      const compass = await game.compass();
      if (compass?.isOpen) {
        return compass;
      }
      if (compass !== null) {
        throw new Error("The Compass is no longer open");
      }
      if (Date.now() >= end) {
        throw new Error("The game no longer tells of its Compass");
      }
      await delay(POLL_MS, token);
    }
  };

  const readUntil = async (
    isSo: (compass: LiveCompass) => boolean
  ): Promise<boolean> => {
    for (const end = Date.now() + SHOWS_MS; ;) {
      if (isSo(await read())) {
        return true;
      }
      if (Date.now() >= end) {
        return false;
      }
      await delay(POLL_MS, token);
    }
  };

  /** One input towards the upgrade being chosen; says whether it landed. */
  const comeCloser = async (
    index: number,
    { zoom, selected, nodes }: LiveCompass
  ): Promise<boolean> => {
    if (zoom !== 1) {
      await game.scroll(MIDDLE, WHEEL_DELTA, { times: ZOOM_STEPS });
      return readUntil((now) => now.zoom !== zoom);
    }
    if (selected !== null) {
      // Its panel can lie over the wanted one, and a drag that starts or ends
      // on the panel can press UPGRADE. A second click on it closes the panel.
      const { at } = nodes[selected]!;
      if (!isIn(COMPASS_VIEW, at)) {
        throw new Error(`Cannot close the panel of ${nameOf(selected)}`);
      }
      await game.click(at);
      return readUntil((now) => now.selected !== selected);
    }
    const { at } = nodes[index]!;
    if (isIn(COMPASS_VIEW, at)) {
      await game.click(at);
      return readUntil((now) => now.selected !== null);
    }
    const x = within(MIDDLE.x - at.x, FAR.x) / 2;
    const y = within(MIDDLE.y - at.y, FAR.y) / 2;
    await game.drag(
      { x: Math.round(MIDDLE.x - x), y: Math.round(MIDDLE.y - y) },
      { x: Math.round(MIDDLE.x + x), y: Math.round(MIDDLE.y + y) },
      DRAG
    );
    return readUntil(({ isHeld, nodes: now }) => {
      const to = now[index]!.at;
      return !isHeld && (to.x !== at.x || to.y !== at.y);
    });
  };

  const choose = async (index: number): Promise<void> => {
    let lost = 0;
    for (let i = 0; i < MOST_MOVES && lost < TRIES; i++) {
      token.throwIfCancelled();
      const compass = await read();
      if (compass.selected === index) {
        return;
      }
      lost = (await comeCloser(index, compass)) ? 0 : lost + 1;
    }
    throw new Error(`Could not open the panel of ${nameOf(index)}`);
  };

  /** One lot of clicks, only while the image of the button is seen where the
   *  game has it. False when the game shows that it cannot be bought now. */
  const buy = async (index: number, target: number): Promise<boolean> => {
    const seen = await game.waitFor({
      upgrade: { image: "compass/compass_upgrade", threshold: 0.995 },
      upgradeOff: { image: "compass/compass_upgrade_off", threshold: 0.995 },
    });
    const { selected, nodes, upgradeButton: button } = await read();
    if (selected !== index || button === null) {
      logger.warn("  No click: the panel has changed");
      return true;
    }
    if (!seen.upgrade.some(({ point }) => isIn(button, point))) {
      const isOff = seen.upgradeOff.some(({ point }) => isIn(button, point));
      logger.warn(
        `  No click: ${isOff ? "it cannot be bought now" : "the button is not seen where the game has it"}`
      );
      return !isOff;
    }
    const { level } = nodes[index]!;
    const times = Math.min(MOST_CLICKS, target - level);
    if (times > 0) {
      await game.click(
        {
          x: Math.round((button.left + button.right) / 2),
          y: Math.round((button.top + button.bottom) / 2),
        },
        { ...CLICK, times }
      );
      await readUntil((now) => now.nodes[index]!.level >= level + times);
    }
    return true;
  };

  const short: string[] = [];
  for (const [i, { index, levels, fromLevel }] of steps.entries()) {
    token.throwIfCancelled();
    const node = (await read()).nodes[index];
    if (node === undefined) {
      throw new Error(`The Compass has no upgrade #${index}`);
    }
    const name = nameOf(index);
    const target = Math.min((fromLevel ?? node.level) + levels, node.most);
    logger.log(`[${i + 1}/${steps.length}] ${name} ${node.level} -> ${target}`);
    if (node.level >= target) {
      logger.log("  Is there already");
      continue;
    }
    if (!node.isUnlocked) {
      logger.warn("  Is still locked");
      short.push(`${name} is locked`);
      continue;
    }
    let reached = node.level;
    for (let idle = 0; reached < target && idle < TRIES;) {
      await choose(index);
      const canGoOn = await buy(index, target);
      const now = (await read()).nodes[index]!.level;
      idle = now > reached ? 0 : idle + 1;
      reached = now;
      if (!canGoOn) {
        break;
      }
    }
    if (reached < target) {
      logger.warn(`  Stays at ${reached}, not ${target}`);
      short.push(`${name} at ${reached} of ${target}`);
    }
  }
  if (short.length > 0) {
    throw new Error(
      `Compass: ${short.length} of ${steps.length} upgrades were not bought in full: ${short.join(", ")}`
    );
  }
};
