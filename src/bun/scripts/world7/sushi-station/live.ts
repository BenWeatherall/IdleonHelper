// The Sushi Station as the game itself has it (ADR 0080), in the shapes the
// images and the Save give it in. Null when the game does not tell: then the
// images and the Save do, as before.

import { POSITIONS } from "@/shared/sushi/board";
import type { RawJson } from "@/types/raw-json";
import type { Game, Hsv, LiveSushi, SlotsRead } from "../../../game/game";
import type { SaveSnapshot } from "../../../save/save-holder";

export type AsksSushi = Partial<Pick<Game, "sushi">>;

/** Between two questions while something is waited for. */
export const LIVE_POLL_MS = 30;
/** Sends of one input at most, each only after the game shows it did not land. */
export const LIVE_SENDS = 3;

/** Places in the game's `Sushi[4]`. */
export const FUEL = 0;
export const BUCKS = 3;
export const COOK_TIER = 4;
export const SHAKER_USES = { salt: 5, pepper: 6, saffron: 7 } as const;

/** The station as the game has it; null when the game does not tell. A
 *  cleanup's Game cannot ask. */
export const askSushi = async (game: AsksSushi): Promise<LiveSushi | null> =>
  (await game.sushi?.()) ?? null;

/** The station on its SUSHI tab; null when it is not there, or not told. */
export const askBoard = async (game: AsksSushi): Promise<LiveSushi | null> => {
  const live = await askSushi(game);
  return live !== null && live.isOpen && live.tab === "sushi" ? live : null;
};

/**
 * Asks until `isDone`, and answers what the game said last with whether it was
 * done; null once it does not tell.
 */
export const askUntil = async (
  ask: () => Promise<LiveSushi | null>,
  isDone: (live: LiveSushi) => boolean,
  timeoutMs: number
): Promise<{ live: LiveSushi; isDone: boolean } | null> => {
  for (const end = Date.now() + timeoutMs; ;) {
    // Asked before the read, so the last read is never an early one.
    const isLast = Date.now() >= end;
    const live = await ask();
    if (live === null) {
      return null;
    }
    if (isDone(live)) {
      return { live, isDone: true };
    }
    if (isLast) {
      return { live, isDone: false };
    }
    await Bun.sleep(LIVE_POLL_MS);
  }
};

/**
 * What the game says once the screen does not say otherwise, read again until
 * `timeoutMs`; null when the game does not tell or the two never agree. A null
 * from the screen is no word against it.
 */
export const askSeen = async <T>(
  ask: () => Promise<T | null>,
  see: () => Promise<T | null>,
  timeoutMs: number,
  isSame: (told: T, seen: T) => boolean = Object.is
): Promise<{ told: T | null; seen: T | null }> => {
  for (const end = Date.now() + timeoutMs; ;) {
    const isLast = Date.now() >= end;
    const told = await ask();
    if (told === null) {
      return { told, seen: null };
    }
    const seen = await see();
    if (seen === null || isSame(told, seen)) {
      return { told, seen };
    }
    if (isLast) {
      return { told: null, seen };
    }
    await Bun.sleep(LIVE_POLL_MS);
  }
};

/** A number of the game's for a log line. */
export const toldText = (n: number): string =>
  Math.abs(n) >= 1e6 ? n.toExponential(2) : `${Math.round(n)}`;

/** Where a number came from, for a log line. */
export const saysText = ({
  text,
  isTold,
}: {
  text: string;
  isTold?: true;
}): string => `the ${isTold ? "game has" : "screen shows"} ${text}`;

/** The Save with the station as the game has it now. */
export const withLiveSushi = (
  snapshot: SaveSnapshot,
  live: LiveSushi,
  now: number
): SaveSnapshot => {
  const root = snapshot.save as unknown as Record<string, unknown>;
  const isWrapped = typeof root.data === "object" && root.data !== null;
  return {
    ...snapshot,
    save: (isWrapped
      ? { ...root, data: { ...(root.data as object), Sushi: live.sushi } }
      : { ...root, Sushi: live.sushi }) as unknown as RawJson,
    receivedAt: now,
  };
};

/** The newest Save, with the station as the game has it when it tells. */
export const latestWithLive = async (
  game: AsksSushi,
  save: { latest: () => SaveSnapshot | null },
  now: () => number
): Promise<{ snapshot: SaveSnapshot | null; live: LiveSushi | null }> => {
  const saved = save.latest();
  const live = saved === null ? null : await askSushi(game);
  return {
    snapshot:
      saved === null || live === null
        ? saved
        : withLiveSushi(saved, live, now()),
    live,
  };
};

/** A corner colour for each Plate, all far apart, for a Board nobody looked at. */
const PLATE_HSV: readonly Hsv[] = [
  { h: 65, s: 99, v: 49 },
  { h: 175, s: 207, v: 106 },
  { h: 105, s: 207, v: 166 },
  { h: 25, s: 60, v: 200 },
];

/** The game's Board in the form a read of the screen has. */
export const slotsOfLive = (
  { sushi }: LiveSushi,
  panel: Hsv,
  timedOut = false
): SlotsRead => ({
  slots: Array.from({ length: POSITIONS }, (_, at) => {
    const plate = sushi[1]![at]!;
    const tier = sushi[0]![at]! + 1;
    const isSushi = plate >= 0 && tier > 0;
    return {
      value: isSushi ? tier : null,
      best: isSushi ? 0 : 99,
      nextBest: 99,
      nearest: isSushi ? tier % 10 : 0,
      hsv: plate < 0 ? panel : (PLATE_HSV[plate] ?? PLATE_HSV[0]!),
      bright: isSushi ? 500 : 0,
    };
  }),
  timedOut,
});
