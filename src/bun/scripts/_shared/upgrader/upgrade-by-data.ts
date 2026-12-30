// Buys upgrades by the game's own state (ADR 0123): the game says which upgrade
// is in which row and at what level, and the level read afterwards says how many
// clicks landed. Only those that did not are sent again (docs/game-input.md).

import type { UpgraderStep } from "@/types/upgrader";
import type { Game, LiveUpgrades } from "../../../game/game";
import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { UPGRADER_UI_MATCHER } from "./upgrader-constants";
import type { UpgraderConfig } from "./upgrader-loop";

const CLICK = getClickOptionsFromPreset("1.25x");
/** Few enough that a stop is soon, and each lot is read back. */
const MOST_CLICKS = 25;
/** Rounds in a row that change nothing before it is given up. */
const TRIES = 3;
const POLL_MS = 50;
const SCROLL_SHOWS_MS = 1500;
/** A click that shows later than this would be sent twice, and buy one level
 *  too many. A guess: a stall of the game can last longer. */
const CLICK_SHOWS_MS = 1500;
const SILENT_MS = 5000;

export const upgradeByData = async (
  steps: readonly UpgraderStep[],
  { upgradeNameOf, logPrefix }: UpgraderConfig,
  { skill, image }: NonNullable<UpgraderConfig["live"]>,
  dryRun: boolean,
  game: Game,
  token: CancellationToken
): Promise<void> => {
  const log = (message: string) => logger.log(`${logPrefix} - ${message}`);

  /** Stops when the game is silent: the images do not show what was bought. */
  const read = async (): Promise<LiveUpgrades> => {
    for (const end = Date.now() + SILENT_MS; ;) {
      const list = await game.upgrades(skill);
      if (list?.isOpen) {
        return list;
      }
      if (list !== null) {
        throw new Error(`${logPrefix}: the panel is no longer open`);
      }
      if (Date.now() >= end) {
        throw new Error(
          `${logPrefix}: the game no longer tells of its upgrades`
        );
      }
      await delay(POLL_MS, token);
    }
  };

  const readUntil = async (
    isSo: (list: LiveUpgrades) => boolean,
    forMs: number
  ): Promise<LiveUpgrades> => {
    for (const end = Date.now() + forMs; ;) {
      const list = await read();
      if (isSo(list) || Date.now() >= end) {
        return list;
      }
      await delay(POLL_MS, token);
    }
  };

  const scrollTo = async (row: number): Promise<void> => {
    let list = await read();
    for (let i = 0; i < TRIES && list.topRow !== row; i++) {
      await game.click(list.tops[row]!);
      list = await readUntil(({ topRow }) => topRow === row, SCROLL_SHOWS_MS);
    }
    if (list.topRow !== row) {
      throw new Error(
        `${logPrefix}: the list did not scroll to ${row}, it is at ${list.topRow}`
      );
    }
  };

  /** Clicks only while the image is seen and the upgrade is still in the row. */
  const buy = async (
    index: number,
    topRow: number,
    target: number
  ): Promise<void> => {
    const seen = await game.waitFor(image);
    const list = await read();
    const row = list.rows[index - topRow]!;
    const isSeen = seen.some(
      ({ point: { x, y } }) =>
        x >= row.left && x <= row.right && y >= row.top && y <= row.bottom
    );
    if (!isSeen || list.topRow !== topRow) {
      logger.warn(
        `${logPrefix} - no click: ${isSeen ? "the list has moved" : "the button is not seen where the game has it"}`
      );
      return;
    }
    const times = Math.min(MOST_CLICKS, target - list.levels[index]!);
    if (times <= 0) {
      return;
    }
    await game.click(
      {
        x: Math.round((row.left + row.right) / 2),
        y: Math.round((row.top + row.bottom) / 2),
      },
      { ...CLICK, times }
    );
    const due = list.levels[index]! + times;
    await readUntil(({ levels }) => levels[index]! >= due, CLICK_SHOWS_MS);
  };

  const short: string[] = [];
  for (const [i, { index, levels, fromLevel }] of steps.entries()) {
    token.throwIfCancelled();
    const start = await read();
    const level = start.levels[index];
    if (level === undefined) {
      throw new Error(`${logPrefix}: the game has no upgrade #${index}`);
    }
    const name = `#${index} ${upgradeNameOf(index)}`;
    const target = Math.min((fromLevel ?? level) + levels, start.most[index]!);
    log(`[${i + 1}/${steps.length}] ${name} ${level} -> ${target}`);
    if (level >= target) {
      log(`${name} is there already`);
      continue;
    }
    const topRow = Math.min(index, start.tops.length - 1);
    await scrollTo(topRow);

    if (dryRun) {
      const { path } = await game.snapshot({ matcher: UPGRADER_UI_MATCHER });
      log(`dry-run would click row ${index - topRow + 1} - screenshot ${path}`);
      continue;
    }

    let reached = level;
    for (let idle = 0; reached < target && idle < TRIES;) {
      await buy(index, topRow, target);
      const now = (await read()).levels[index]!;
      idle = now > reached ? 0 : idle + 1;
      reached = now;
    }
    if (reached < target) {
      logger.warn(`${logPrefix} - ${name} stays at ${reached}, not ${target}`);
      short.push(`${name} at ${reached} of ${target}`);
    }
  }
  if (short.length > 0) {
    throw new Error(
      `${logPrefix}: ${short.length} of ${steps.length} upgrades were not bought in full, perhaps for want of resources: ${short.join(", ")}`
    );
  }
};
