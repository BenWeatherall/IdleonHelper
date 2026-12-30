// Places the traps of every character by the game's own state (ADR 0123).

import { setState } from "../../../state-hub";
import { delay } from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import {
  deleteAll,
  FAST_CLICK,
  press,
  readTraps,
  toCharacter,
  toDrone,
  toPage,
  type TrapDeps,
  until,
} from "./trap-panel";

/** The game's times are off from the ones it shows, by up to 5% seen. */
const TIME_LEEWAY = 0.1;
/** The first click only chooses the time, and each later one places a trap. */
const MOST_ROUNDS = 5;
/** For the last clicks of a round to show. A guess. */
const ROUND_SHOWS_MS = 300;

export type Placing = {
  critterIndex: number;
  critterImage: string;
  trapIndex: number;
  trapImage: string;
  timerIndex: number;
  /** The chosen time. */
  seconds: number;
};

/** Before anything is deleted: what is asked for must be there. */
export const checkCanPlace = async (
  deps: TrapDeps,
  { critterIndex, trapIndex }: Placing
): Promise<void> => {
  const { unlocked, lastPage } = await readTraps(deps);
  if (critterIndex >= unlocked) {
    throw new Error("This critter is not unlocked yet. No trap was deleted");
  }
  if (trapIndex > lastPage) {
    throw new Error(
      "The character in play has no trap box of this kind. No trap was deleted"
    );
  }
};

/** Clicks the time until another round of clicks places no more. */
const fill = async (
  deps: TrapDeps,
  character: number,
  { trapIndex, trapImage, timerIndex }: Placing
): Promise<number> => {
  let placed = (await readTraps(deps)).placed[character]!;
  for (let round = 1; round <= MOST_ROUNDS; round++) {
    await press(
      deps,
      {
        name: "the time",
        image: trapImage,
        box: ({ buttons }) => buttons.timers[timerIndex],
        mayClick: (at) =>
          at.panel === "boxes" &&
          at.page === trapIndex &&
          at.character === character,
      },
      FAST_CLICK
    );
    await delay(ROUND_SHOWS_MS, deps.token);
    const now = (await readTraps(deps)).placed[character]!;
    // One round alone may be lost whole.
    if (now === placed && round > 1) {
      break;
    }
    placed = now;
  }
  return placed;
};

/** All of them, from the first character on. A character that is full already
 *  takes no more, so it can start over. */
export const placeByData = async (
  deps: TrapDeps,
  placing: Placing,
  onDeleted: () => void
): Promise<void> => {
  const { critterIndex, critterImage, trapIndex, timerIndex } = placing;
  await checkCanPlace(deps, placing);
  logger.log("Deleting all traps...");
  await deleteAll(deps);
  onDeleted();

  const characters = (await readTraps(deps)).placed.length;
  const without: number[] = [];
  for (let character = 0; character < characters; character++) {
    setState("placeTraps", { current: character + 1 });
    await toDrone(deps);
    await until(
      deps,
      "choosing the critter",
      ({ critter }) => critter === critterIndex,
      () =>
        press(deps, {
          name: "the critter",
          image: critterImage,
          box: ({ buttons }) => buttons.critters[critterIndex],
        })
    );
    await toCharacter(deps, character);
    await until(
      deps,
      "Place Trap",
      ({ panel }) => panel === "boxes",
      () =>
        press(deps, {
          name: "Place Trap",
          image: "trapping/trapping_place_trap",
          box: ({ buttons }) => buttons.place,
          mayClick: (at) =>
            at.critter === critterIndex && at.character === character,
        })
    );
    await toPage(deps, trapIndex);
    const seconds = (await readTraps(deps)).seconds[timerIndex];
    if (
      seconds === undefined ||
      Math.abs(seconds - placing.seconds) > placing.seconds * TIME_LEEWAY
    ) {
      throw new Error(
        `The game has another time at this place: ${seconds} s, not ${placing.seconds} s`
      );
    }
    const placed = await fill(deps, character, placing);
    logger.log(`Character ${character + 1}: ${placed} traps`);
    if (placed === 0) {
      without.push(character + 1);
    }
  }
  if (without.length === characters) {
    throw new Error("No character has a trap now: none could be placed");
  }
  if (without.length > 0) {
    logger.warn(`No trap could be placed for character ${without.join(", ")}`);
  }
  logger.log(
    `Done! Placed traps for ${characters - without.length} characters.`
  );
};
