// Farms a boss by the game's own state (ADR 0123): the game says whether the
// boss is dead, whether Repeat takes a click and how many keys are left. In a
// boss room every click on the strip of Repeat uses up gem kills of the day,
// also one that starts no fight, so none is sent before it can start one.

import type { Box, Game, LiveBoss, Target } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { createFightAuto } from "./fight-auto";

export const REPEAT: Target = { image: "general/repeat" };
const ENTER: Target = { image: "general/boss_enter" };

const TRIES = 3;
const POLL_MS = 100;
const LOAD_MS = 20_000;

export type FarmTimes = {
  /** For the loot to be picked up. */
  lootMs: number;
  /** Without any damage done to the boss. */
  noDamageMs: number;
  /** Long, as a click sent again uses up gem kills once more. */
  clickShowsMs: number;
  silentMs: number;
};
export const FARM_TIMES: FarmTimes = {
  lootMs: 5000,
  noDamageMs: 120_000,
  clickShowsMs: 3000,
  silentMs: 5000,
};

type Room = Extract<LiveBoss, { place: "room" }>;

const isIn = (
  { left, right, top, bottom }: Box,
  { x, y }: { x: number; y: number }
): boolean => x >= left && x <= right && y >= top && y <= bottom;

export const farmByData = async (
  { game, token }: { game: Game; token: CancellationToken },
  total: number,
  onKill: (kills: number) => void,
  { lootMs, noDamageMs, clickShowsMs, silentMs }: FarmTimes = FARM_TIMES
): Promise<void> => {
  let kills = 0;
  const auto = createFightAuto({ game, token });
  const fail = (why: string): Error =>
    new Error(`${why}, after ${kills} of ${total} fights`);

  const readUntil = async (
    isSo: (boss: LiveBoss) => boolean,
    forMs: number
  ): Promise<boolean> => {
    for (const end = Date.now() + forMs; ;) {
      const boss = await game.boss();
      if (boss !== null && isSo(boss)) {
        return true;
      }
      if (Date.now() >= end) {
        return false;
      }
      await delay(POLL_MS, token);
    }
  };

  /** ENTER or Repeat: only while the game takes it and its image is there. */
  const startFight = async (
    name: string,
    image: Target,
    place: "door" | "room"
  ): Promise<void> => {
    for (let i = 0; i < TRIES; i++) {
      const seen = await game.waitFor(image);
      const boss = await game.boss();
      if (boss?.place !== place || (boss.place === "room" && !boss.canRepeat)) {
        throw fail(`${name} is no longer there`);
      }
      const { keys, cost, button } = boss;
      if (keys < cost) {
        throw fail(`Out of boss keys: a fight costs ${cost}, ${keys} are left`);
      }
      if (!seen.some(({ point }) => isIn(button, point))) {
        throw fail(`The ${name} button is not seen where the game has it`);
      }
      await game.click({
        x: Math.round((button.left + button.right) / 2),
        y: Math.round((button.top + button.bottom) / 2),
      });
      const landed = await readUntil(
        (now) => now.place !== place || now.keys < keys,
        clickShowsMs
      );
      if (landed) {
        const isOn = await readUntil(
          (now) => now.place === "room" && !now.isDead,
          LOAD_MS
        );
        if (!isOn) {
          throw fail("The next fight did not start");
        }
        return;
      }
      logger.warn(`${name} did not land`);
    }
    throw fail(`${name} was clicked ${TRIES} times and started no fight`);
  };

  const readRoom = async (): Promise<Room> => {
    for (const end = Date.now() + silentMs; ;) {
      const boss = await game.boss();
      if (boss?.place === "room") {
        return boss;
      }
      if (boss !== null) {
        throw fail("The character is no longer in the boss room");
      }
      if (Date.now() >= end) {
        throw fail("The game no longer tells of the fight");
      }
      await delay(POLL_MS, token);
    }
  };

  const waitForKill = async (): Promise<void> => {
    let last = Number.NaN;
    let hitAt = Date.now();
    for (;;) {
      const { canRepeat, isDead, hp } = await readRoom();
      if (canRepeat) {
        return;
      }
      if (hp !== last) {
        last = hp;
        hitAt = Date.now();
      } else if (Date.now() - hitAt >= noDamageMs) {
        const seconds = Math.round(noDamageMs / 1000);
        throw fail(
          isDead
            ? "The boss is dead, but Repeat does not come up"
            : `The boss took no damage for ${seconds} s`
        );
      }
      await delay(POLL_MS, token);
    }
  };

  if ((await game.boss())?.place === "door") {
    logger.log("Entering from the boss's door...");
    await startFight("ENTER", ENTER, "door");
  }
  for (;;) {
    logger.log(`Fight ${kills + 1}/${total}: waiting for the kill...`);
    if (!(await readRoom()).isDead) {
      await auto.turnOn();
    }
    await waitForKill();
    logger.log("The boss is dead. Waiting for loot...");
    await delay(lootMs, token);
    kills++;
    onKill(kills);
    if (kills >= total) {
      await auto.restore();
      return;
    }
    await startFight("Repeat", REPEAT, "room");
  }
};
