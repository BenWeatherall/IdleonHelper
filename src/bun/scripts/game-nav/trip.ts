// What every trip by the game's own state shares (ADR 0123): reading until the
// game is ready, closing what is open, and going the planned route.

import type { Game, LiveWhereabouts } from "../../game/game";
import { followRoute, type Move } from "../_shared/route/route";

export type TripDeps = {
  game: Game;
  log: (level: "info" | "warn" | "error", msg: string) => void;
  wait: (ms: number) => Promise<void>;
  now: () => number;
  /** Closes a message from Lava. */
  closeMessage: () => Promise<void>;
  /** Closes what is open over the map. */
  closePanels: () => Promise<unknown>;
};

/** What reading the live whereabouts takes. */
export type Reads = Pick<TripDeps, "wait" | "now"> & {
  game: Pick<Game, "whereabouts">;
};

/** "cannot tell": without the game's debug port, or when it stopped answering;
 *  "failed": the moves did not work. The images may still get there. "barred":
 *  there is no way, and none is to be tried. */
export type TripEnd = "there" | "cannot tell" | "failed" | "barred";

const POLL_MS = 100;
/** Between two maps the game may take long to load. */
const SETTLES_MS = 15_000;
/** No answer at all for this long: the images go on. A guess, longer than one
 *  late answer. */
const SILENT_MS = 5000;

/** Reads until it is so; the last read, or null when it cannot be told, also
 *  when the game stopped answering. */
export const readUntil = async (
  { game, wait, now }: Reads,
  isSo: (at: LiveWhereabouts) => boolean,
  forMs: number
): Promise<LiveWhereabouts | null> => {
  let answeredAt = now();
  for (const end = answeredAt + forMs; ;) {
    const isLast = now() >= end;
    const at = await game.whereabouts();
    if (at !== null) {
      answeredAt = now();
    }
    if (
      isLast ||
      now() - answeredAt >= SILENT_MS ||
      (at !== null && isSo(at))
    ) {
      return at;
    }
    await wait(POLL_MS);
  }
};

/** Reads until the game is ready for a move; null when it does not get so. */
export const readReady = async (
  deps: Reads,
  isReady: (at: LiveWhereabouts) => boolean
): Promise<LiveWhereabouts | null> => {
  const at = await readUntil(deps, isReady, SETTLES_MS);
  return at !== null && isReady(at) ? at : null;
};

export const isOnMap = (at: LiveWhereabouts): boolean =>
  at.screen?.name === "none";

/** With Escape, so only while the game takes keys. */
export const closeWhatIsOpen = (
  { closePanels }: Pick<TripDeps, "closePanels">,
  isInWay: (at: LiveWhereabouts) => boolean
): Move<LiveWhereabouts> => ({
  name: "close what is open",
  cost: (at) => (isInWay(at) && at.takesKeys ? 1 : null),
  after: (at) => ({ ...at, screen: { name: "none" } }),
  make: async () => void (await closePanels()),
});

/** Goes there, a message from Lava closed before each move. */
export const followTrip = async (
  deps: TripDeps,
  trip: {
    isThere: (at: LiveWhereabouts) => boolean;
    /** Whether a move can be made now; it is waited for. */
    isReady: (at: LiveWhereabouts) => boolean;
    moves: readonly Move<LiveWhereabouts>[];
    placeOf: (at: LiveWhereabouts) => string;
    progressOf: (at: LiveWhereabouts) => string;
    /** Says why there is no way from here. */
    onNoWay: (at: LiveWhereabouts) => void;
  }
): Promise<TripEnd> => {
  const { log, closeMessage } = deps;
  const { isThere, isReady, onNoWay, ...plan } = trip;
  const route = await followRoute({
    ...plan,
    isThere,
    read: async () => {
      const at = await readReady(deps, (now) => isThere(now) || isReady(now));
      if (at !== null && !isThere(at)) {
        await closeMessage();
      }
      return at;
    },
    onMove: ({ name }, { map }) => log("info", `${name}, from map ${map}`),
  });
  switch (route.end) {
    case "stuck":
      log("warn", `gave up on "${route.move}": it changed nothing`);
      return "failed";
    case "no way":
      onNoWay(route.at);
      return "barred";
    default:
      return route.end;
  }
};
