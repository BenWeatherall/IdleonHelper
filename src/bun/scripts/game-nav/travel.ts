// The one helper a Script asks where the character is, and to be taken to a
// map (ADR 0118). It only teleports by the world map, never walks, and a map
// it names is one the game itself has it on (ADR 0123), or without its word one
// the world map named: "Current Map: ..." read from the screen, not the Save's
// word.
//
// The Save says what to expect: how many tabs the world map has, which maps
// should be open, and whether a teleport would harm the character. It lags the
// game, so it never says where the character is now.
//
// AUTO is not seen to here: a Script that works on the map does that by
// `goAway` (ADR 0111).

import { mapName } from "../../../shared/world-map/maps";
import {
  canReach,
  NO_TELEPORT_TEXT,
  noTeleportReason,
  openWorlds,
} from "../../../shared/world-map/reach";
import type { Whereabouts } from "../../../types/whereabouts";
import type { LiveWhereabouts } from "../../game/game";
import {
  lookOnMap,
  type OnMap,
  teleportTo,
  type Teleporter,
  type Whereabout,
  whereAmI,
} from "./teleport";
import { readReady, readUntil, type Reads } from "./trip";

export type TravelDeps = Omit<Teleporter, "worlds"> & {
  log: (level: "info" | "warn", msg: string) => void;
};

const isOnAMap = (at: LiveWhereabouts): boolean => !at.isChangingMap;

/** Where the game itself has the character of the Save, a map change waited
 *  for. Null when it does not tell, and while another character is played: the
 *  Save's worlds and kills would not hold for that one. */
export const toldWhereabouts = async (
  deps: Reads,
  { character }: Whereabouts
): Promise<LiveWhereabouts | null> => {
  if (character === undefined) {
    return null;
  }
  const now = await deps.game.whereabouts();
  const live =
    now === null || isOnAMap(now) ? now : await readReady(deps, isOnAMap);
  return live?.character === character ? live : null;
};

/** A TELEPORT may show this late on a slow game: until then it has the
 *  character on the map before. A guess. */
const LANDS_MS = 5000;

/** How a trip to a map ended. Only "here" and "arrived" say the character is
 *  on it. */
export type Arrival =
  /** It stood there already: no TELEPORT was sent. */
  | "here"
  /** Teleported, and the world map then named the map as the current one. */
  | "arrived"
  /** The character must not teleport, and is not there. */
  | "forbidden"
  /** The map cannot be selected on the world map: not open to this character,
   *  or it has no point. */
  | "closed"
  /** The world map did not read before any TELEPORT. */
  | "unread"
  /** TELEPORT did nothing, as with no teleport left. */
  | "stayed"
  /** A TELEPORT was sent, and the world map then had the character elsewhere. */
  | "elsewhere"
  /** A TELEPORT was sent, and the world map did not tell where it ended. */
  | "unconfirmed";

export type Travel = {
  /** The map the character is on, by the game or the world map. */
  whereAmI: () => Promise<Whereabout>;
  /** Whether it is on `map`, by the game or the world map. */
  isOn: (map: number) => Promise<OnMap>;
  /** Whether the Save has `map` open to it, and a teleport allowed. The world
   *  map has the last word: see `goTo`. */
  shouldReach: (map: number) => boolean;
  /** Takes it to `map` with one TELEPORT at most, and looks whether it is
   *  there. */
  goTo: (map: number) => Promise<Arrival>;
};

/**
 * The way around the world for one Run. `whereabouts` is the active
 * character's, by the newest Save.
 */
export const createTravel = (
  deps: TravelDeps,
  whereabouts: Whereabouts
): Travel => {
  const { log } = deps;
  const teleporter: Teleporter = { ...deps, worlds: openWorlds(whereabouts) };
  const forbidden = noTeleportReason(whereabouts);
  /** Where it should be: by the Save until the world map told. */
  let guess = whereabouts.currentMap;

  const toldMap = async (): Promise<number | null> =>
    (await toldWhereabouts(deps, whereabouts))?.map ?? null;

  const where: Travel["whereAmI"] = async () => {
    const at = (await toldMap()) ?? (await whereAmI(teleporter, guess));
    if (typeof at === "number") {
      guess = at;
    }
    return at;
  };

  const isOn: Travel["isOn"] = async (map) => {
    const told = await toldMap();
    const seen =
      told === null
        ? await lookOnMap(teleporter, map)
        : told === map
          ? "here"
          : "elsewhere";
    if (seen === "here") {
      guess = map;
    }
    return seen;
  };

  const goTo: Travel["goTo"] = async (map) => {
    if (forbidden !== null) {
      const seen = await isOn(map);
      if (seen === "elsewhere") {
        log("warn", `no teleport: ${NO_TELEPORT_TEXT[forbidden]}`);
        return "forbidden";
      }
      return seen;
    }
    if (!canReach(whereabouts, map)) {
      log(
        "info",
        `the Save does not have ${mapName(map)} open to the character: the world map says`
      );
    }
    const went = await teleportTo(teleporter, map);
    if (went === "here") {
      guess = map;
    }
    if (went !== "arrived") {
      return went;
    }
    const told = await toldMap();
    if (told !== null && told !== map) {
      await readUntil(deps, (at) => at.map === map && isOnAMap(at), LANDS_MS);
    }
    // The map is loaded anew, so the world map opens with nothing selected.
    const seen = await isOn(map);
    if (seen === "here") {
      return "arrived";
    }
    guess = null;
    log(
      "warn",
      seen === "elsewhere"
        ? `TELEPORT was sent, but the world map does not have the character on ${mapName(map)}`
        : `TELEPORT was sent, but the world map does not tell whether the character is on ${mapName(map)}`
    );
    return seen === "elsewhere" ? "elsewhere" : "unconfirmed";
  };

  return {
    whereAmI: where,
    isOn,
    shouldReach: (map) => forbidden === null && canReach(whereabouts, map),
    goTo,
  };
};
