// Steps on the panels of the traps, each led by the game's own state (ADR
// 0123): the game says what is open and where a button is, the button's image
// must be seen on it before a click, and the state read afterwards says whether
// the click landed. Only what did not land is done again (docs/game-input.md).

import type { Box, ClickOptions, Game, LiveTraps } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { openByData } from "../../game-nav/open-by-data";
import { closeMenu } from "../../keys";

const POLL_MS = 100;
/** The longest a click takes to show; a guess, as the game can stall. */
const SHOWS_MS = 2500;
/** No answer at all for this long: the images go on. A guess. */
const SILENT_MS = 5000;
const TRIES = 4;
/** Clicks sent one after another, on a button that takes many. */
export const FAST_CLICK = { times: 10, interval: 30, holdTime: 15 };

/** The game no longer tells of its traps. */
export class NoAnswer extends Error {}

export type TrapDeps = { game: Game; token: CancellationToken };

export const readTraps = async ({
  game,
  token,
}: TrapDeps): Promise<LiveTraps> => {
  for (const end = Date.now() + SILENT_MS; ;) {
    const traps = await game.traps();
    if (traps !== null) {
      return traps;
    }
    if (Date.now() >= end) {
      throw new NoAnswer("The game no longer tells of its traps");
    }
    await delay(POLL_MS, token);
  }
};

/** Acts until it is so, and reads after each time; throws when it never is. */
export const until = async (
  deps: TrapDeps,
  what: string,
  isSo: (at: LiveTraps) => boolean,
  act: (at: LiveTraps) => Promise<void>
): Promise<LiveTraps> => {
  let at = await readTraps(deps);
  for (let i = 0; i < TRIES && !isSo(at); i++) {
    if (i > 0) {
      logger.log(`${what}: not seen to land, once more`);
    }
    await act(at);
    for (const end = Date.now() + SHOWS_MS; ;) {
      at = await readTraps(deps);
      if (isSo(at) || Date.now() >= end) {
        break;
      }
      await delay(POLL_MS, deps.token);
    }
  }
  if (!isSo(at)) {
    throw new Error(`Traps: ${what} did not work`);
  }
  return at;
};

export type Button = {
  name: string;
  image: string;
  box: (at: LiveTraps) => Box | undefined;
  /** Read together with the button's place, right before the click. */
  mayClick?: (at: LiveTraps) => boolean;
};

const isOn = (box: Box, { x, y }: { x: number; y: number }): boolean =>
  x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

/** Clicks the button when the game has it and its image is seen on it; else
 *  clicks nothing and says so. */
export const press = async (
  deps: TrapDeps,
  { name, image, box: boxOf, mayClick }: Button,
  click?: ClickOptions
): Promise<void> => {
  const seen = await deps.game.waitFor({ image });
  const at = await readTraps(deps);
  const box = boxOf(at);
  if (box === undefined || mayClick?.(at) === false) {
    logger.warn(`no click on ${name}: the game does not take it now`);
    return;
  }
  if (!seen.some(({ point }) => isOn(box, point))) {
    logger.warn(
      `no click on ${name}: its image is not seen where the game has it`
    );
    return;
  }
  await deps.game.click(
    {
      x: Math.round((box.left + box.right) / 2),
      y: Math.round((box.top + box.bottom) / 2),
    },
    click
  );
};

/** Turns one by one to `target`; every click is read back. */
const stepTo = async (
  deps: TrapDeps,
  what: string,
  target: number,
  numberOf: (at: LiveTraps) => number,
  panel: LiveTraps["panel"],
  images: { back: string; next: string }
): Promise<void> => {
  const mayClick = (at: LiveTraps) => at.panel === panel;
  for (;;) {
    const from = numberOf(await readTraps(deps));
    if (from === target) {
      return;
    }
    const side = from < target ? "next" : "back";
    await until(
      deps,
      `${side} from ${what} ${from + 1}`,
      (at) => numberOf(at) !== from,
      () =>
        press(deps, {
          name: `${side} ${what}`,
          image: images[side],
          box: ({ buttons }) => buttons[side],
          mayClick,
        })
    );
  }
};

export const toCharacter = (deps: TrapDeps, target: number): Promise<void> =>
  stepTo(deps, "character", target, (at) => at.character, "drone", {
    back: "trapping/trapping_char_back",
    next: "trapping/trapping_char_next",
  });

export const toPage = (deps: TrapDeps, target: number): Promise<void> =>
  stepTo(deps, "trap box", target, (at) => at.page, "boxes", {
    back: "trapping/trapping_trap_back",
    next: "trapping/trapping_trap_next",
  });

/** By the way to it (ADR 0200), which uses no teleport up. From the trap boxes,
 *  and when the way is not known, by its image on the map. */
export const toDrone = async (deps: TrapDeps): Promise<void> => {
  const { game, token } = deps;
  const { panel: open } = await readTraps(deps);
  if (
    open !== "drone" &&
    open !== "boxes" &&
    (await openByData(game, "trap drone", { mayUse: 0 })) === "barred"
  ) {
    throw new Error("Traps: there is no way to the trap drone from here");
  }
  await until(
    deps,
    "opening the drone's panel",
    ({ panel }) => panel === "drone",
    async ({ panel }) => {
      if (panel === "eagle eye" || panel === "other") {
        await closeMenu(game, token);
      }
      await game.clickWhenSeen({ image: "trapping/trapping_drone" });
    }
  );
};

const hasNone = ({ placed }: LiveTraps): boolean =>
  placed.every((n) => n === 0);
const canDelete = ({ panel, isDeleting }: LiveTraps): boolean =>
  panel === "eagle eye" && isDeleting;

/** Deletes every trap of every character. */
export const deleteAll = async (deps: TrapDeps): Promise<void> => {
  if (hasNone(await readTraps(deps))) {
    logger.log("There are no traps to delete");
    return;
  }
  await toDrone(deps);
  await until(deps, "opening Delete Trap", canDelete, ({ panel }) =>
    panel === "drone"
      ? press(deps, {
          name: "Delete Trap",
          image: "trapping/trapping_delete_trap",
          box: ({ buttons }) => buttons.delete,
        })
      : toDrone(deps)
  );
  await until(deps, "Trash All", hasNone, () =>
    press(deps, {
      name: "Trash All",
      image: "trapping/trapping_trash_all",
      box: ({ buttons }) => buttons.all,
      mayClick: canDelete,
    })
  );
};

/** Collects every full trap. False when none was full. Never clicks while Eagle
 *  Eye deletes: Trash All is then at the same place. */
export const collectAll = async (deps: TrapDeps): Promise<boolean> => {
  const { ready: before } = await until(
    deps,
    "opening Eagle Eye",
    (at) => at.panel === "eagle eye",
    async () => {}
  );
  if (before === 0) {
    return false;
  }
  logger.log(`${before} traps are full`);
  await until(
    deps,
    "Collect All",
    ({ ready }) => ready < before,
    () =>
      press(deps, {
        name: "Collect All",
        image: "trapping/trapping_collect_all",
        box: ({ buttons }) => buttons.all,
        mayClick: ({ isDeleting }) => !isDeleting,
      })
  );
  return true;
};
