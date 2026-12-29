import type { LiveEmperor } from "../../../game/game";
import { logger } from "../../../utils/logger";
import { keepAuto } from "../../game-nav/auto";
import { lowerShowdown, openBannerByData, openBossBanner } from "./banner";
import { FIGHT_POLL_MS, LOOT_MS } from "./constants";
import {
  climbLine,
  enterFight,
  type FightDeps,
  leaveFight,
  StalemateError,
  waitForKill,
} from "./emperor-fight";

export type Phase = "preparing" | "entering" | "fighting" | "exiting";

type Round = { fightSeconds: number; roundSeconds: number };

export const averageOf = (rounds: readonly Round[]): Round => {
  const mean = (read: (round: Round) => number) =>
    rounds.reduce((sum, round) => sum + read(round), 0) / rounds.length;
  return {
    fightSeconds: mean((round) => round.fightSeconds),
    roundSeconds: mean((round) => round.roundSeconds),
  };
};

const LOADS_MS = 12_000;

/** A map that loads tells nothing for a while. */
const askOnceLoaded = async ({
  game,
  wait,
  now,
}: FightDeps): Promise<LiveEmperor> => {
  for (const end = now() + LOADS_MS; ;) {
    const emperor = await game.emperor();
    if (emperor !== null) {
      return emperor;
    }
    if (now() >= end) {
      throw new Error("The game no longer tells of the Emperor");
    }
    await wait(FIGHT_POLL_MS);
  }
};

/** A fight that is not being won is left, and no other one started: it would
 *  only cost another try. */
export const fightToTheEnd = async (
  fight: FightDeps,
  killsBefore: number | null,
  onLeaving: () => void = () => {}
): Promise<number> => {
  try {
    return await waitForKill(fight, killsBefore);
  } catch (error) {
    if (!(error instanceof StalemateError)) {
      throw error;
    }
    logger.warn(`${error.message}. Leaving the fight`);
    onLeaving();
    await keepAuto(fight, "off");
    await leaveFight(fight);
    throw new StalemateError(
      `${error.message}. The fight was left, and no more tries are used. Try stronger cards or a lower Showdown`
    );
  }
};

/** One fight for each attempt, from the castle and back to it. */
export const farmEmperor = async (
  fight: FightDeps,
  {
    skipReset,
    attempts,
    onPhase = () => {},
    onRounds = () => {},
  }: {
    skipReset: boolean;
    attempts: number;
    onPhase?: (phase: Phase, iteration: number) => void;
    /** The mean of the rounds so far. */
    onRounds?: (mean: Round) => void;
  }
): Promise<void> => {
  const { game, wait } = fight;
  let rounds: Round[] = [];
  for (let iteration = 1; iteration <= attempts; iteration++) {
    logger.log(`W6 Boss Farmer: iteration ${iteration}/${attempts}`);

    const roundAt = fight.now();
    onPhase("preparing", iteration);
    if (fight.asksGame) {
      const now = await askOnceLoaded(fight);
      if (now.tries === 0) {
        throw new Error(
          `No tries left today, after ${iteration - 1} of ${attempts} fights`
        );
      }
      await openBannerByData(fight);
    } else if (!(await openBossBanner(game))) {
      throw new Error("Failed to open W6 boss banner");
    }

    if (skipReset) {
      logger.log("Skipping banner reset (push mode)");
    } else {
      const lowered = await lowerShowdown(game, wait, fight.now);
      if (!lowered) {
        throw new Error("The reset did not land; no attempt was used");
      }
    }

    onPhase("entering", iteration);
    await enterFight(fight);
    const killsBefore = fight.asksGame
      ? (await askOnceLoaded(fight)).kills
      : null;
    await keepAuto(fight, "off");
    await climbLine(fight);

    onPhase("fighting", iteration);
    await keepAuto(fight, "on");
    const startedAt = fight.now();
    const diedAt = await fightToTheEnd(fight, killsBefore, () =>
      onPhase("exiting", iteration)
    );
    const fightSeconds = (diedAt - startedAt) / 1000;
    logger.log(`The fight took ${fightSeconds.toFixed(1)} s`);
    await wait(LOOT_MS);
    await keepAuto(fight, "off");

    onPhase("exiting", iteration);
    await leaveFight(fight);

    const roundSeconds = (fight.now() - roundAt) / 1000;
    // Pushing makes each fight longer than the one before.
    rounds = skipReset ? [] : rounds;
    rounds.push({ fightSeconds, roundSeconds });
    onRounds(averageOf(rounds));

    logger.log(`W6 Boss Farmer: iteration ${iteration}/${attempts} complete`);
  }
};
