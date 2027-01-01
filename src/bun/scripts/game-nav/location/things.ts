// The Game-nodes that a thing on a map opens: the Research desk, the Emperor's
// banner and the trap drone (ADR 0200). Each takes a click from anywhere in
// view. At the desk the screen opens at once; to the other two the character
// walks by itself, and the panel opens when it arrives.

import type {
  LiveWhereabouts,
  OpenScreen,
  Point,
  Target,
} from "../../../game/game";
import {
  W6_BOSS_MATCHER,
  BANNER as BANNER_IMAGE,
} from "../../world6/boss/constants";
import { findDeskByImage } from "../../world7/research/research-screen";
import { COST, isInView, MIDDLE_X, walkTowards } from "../town-moves";
import { isOnMap, readUntil, type TripDeps } from "../trip";
import { Barred, type Needs, type Step, type WayIn } from "./way-in";

/** Longer than a slow game takes to show a click (#292, #314). */
const SHOWS_MS = 3500;
/** The walk to the thing, from the far end of the map. A guess. */
const WALKS_MS = 30_000;
/** Any height in the window, to ask whether a thing is out to a side. */
const MIDDLE_Y = 270;
/** The way up, from the lowest floor: 2 s live. */
const CLIMBS_MS = 15_000;

type ThingId = "desk" | "banner" | "drone";
type Thing = { at: Point; isHeading?: boolean };

const isAside = ({ x }: Point): boolean => !isInView({ x, y: MIDDLE_Y });

/** Walks until it is in the window, and clicks it. */
const byThing = <Id extends ThingId>({
  id,
  name,
  screen,
  town,
  inMiddle,
  needs = {},
  see,
  check = () => {},
  more = () => [],
}: {
  id: Id;
  /** For the log. */
  name: string;
  screen: OpenScreen["name"];
  town: { map: number; name: string };
  /** As it is planned to be after a teleport or a walk. */
  inMiddle: NonNullable<LiveWhereabouts[Id]>;
  needs?: Needs;
  /** The second source (ADR 0123): where its image is seen, if it is, and how
   *  far from its middle that may be. */
  see?: { look: (deps: TripDeps) => Promise<Point[]>; reach: Point };
  /** Throws `Barred` when it cannot open. */
  check?: (thing: NonNullable<LiveWhereabouts[Id]>) => void;
  more?: (deps: TripDeps) => readonly Step[];
}): WayIn => {
  const thingOf = (at: LiveWhereabouts) => at[id] as Thing | null;
  const isThere = (at: LiveWhereabouts) => at.screen?.name === screen;
  const canClick = (at: LiveWhereabouts): boolean => {
    const thing = thingOf(at);
    return isOnMap(at) && at.isSettled && thing !== null && isInView(thing.at);
  };
  return {
    name,
    isThere,
    from: { ...town, shows: { [id]: inMiddle } },
    spotOf: (at) => `${canClick(at)}`,
    progressOf: (at) => {
      const to = thingOf(at)?.at;
      return `${to && Math.round(to.x / 50)} ${to && Math.round(to.y / 20)}`;
    },
    steps: (deps) => [
      {
        name: `walk towards ${name}`,
        cost: (at) => {
          const thing = thingOf(at);
          return isOnMap(at) && thing !== null && isAside(thing.at)
            ? COST.walk
            : null;
        },
        needs: { keys: true },
        after: (at) => ({ ...at, [id]: inMiddle }),
        make: (at) => walkTowards(deps, thingOf(at)!.at),
      },
      ...more(deps),
      {
        name: `open ${name}`,
        cost: (at) => (canClick(at) ? COST.small : null),
        needs,
        after: (at) => ({ ...at, screen: { name: screen } as OpenScreen }),
        make: async () => {
          const { game, log, now } = deps;
          // Any look brings the Game window to its size, which the point is for.
          const seen = see
            ? await see.look(deps)
            : void (await game.look({ image: "ui/codex" }));
          // Asked last: the camera may have moved.
          const at = await game.whereabouts();
          if (at === null || !canClick(at)) {
            return;
          }
          check(at[id]!);
          const to = thingOf(at)!.at;
          const isElsewhere =
            see !== undefined &&
            seen !== undefined &&
            seen.length > 0 &&
            !seen.some(
              ({ x, y }) =>
                Math.abs(x - to.x) <= see.reach.x &&
                Math.abs(y - to.y) <= see.reach.y
            );
          if (isElsewhere) {
            log(
              "warn",
              `no click: the game has ${name} at ${to.x},${to.y}, but it is seen elsewhere`
            );
            return;
          }
          await game.click(to);
          // As long as the character is on its way, the click landed.
          let headedAt = now();
          await readUntil(
            deps,
            (next) => {
              if (thingOf(next)?.isHeading) {
                headedAt = now();
              }
              return isThere(next) || now() - headedAt >= SHOWS_MS;
            },
            WALKS_MS
          );
        },
      },
    ],
  };
};

export const RESEARCH = byThing({
  id: "desk",
  name: "the Research desk",
  screen: "research",
  town: { map: 300, name: "World 7 town" },
  inMiddle: { at: { x: MIDDLE_X, y: 131 } },
  see: {
    look: async ({ game }) => {
      const desk = await findDeskByImage(game);
      return desk === null ? [] : [desk];
    },
    reach: { x: 90, y: 90 },
  },
});

const BANNER: Target = { image: BANNER_IMAGE, matcher: W6_BOSS_MATCHER };

/** His banner, not the fight: nothing here uses up a try. */
export const EMPEROR = byThing({
  id: "banner",
  name: "the Emperor's banner",
  screen: "emperor",
  town: { map: 264, name: "Emperor's castle" },
  inMiddle: { at: { x: MIDDLE_X, y: 239 }, isHeading: false },
  // There are monsters: with AUTO on the character goes for them.
  needs: { auto: "off" },
  see: {
    look: async ({ game }) =>
      (await game.look(BANNER)).map(({ point }) => point),
    reach: { x: 82, y: 72 },
  },
});

const canClimb = (at: LiveWhereabouts): boolean =>
  isOnMap(at) &&
  at.isSettled &&
  at.drone !== null &&
  !isAside(at.drone.at) &&
  !isInView(at.drone.at) &&
  at.drone.rope.takesClick &&
  !isAside(at.drone.rope.at);

const DRONE: NonNullable<LiveWhereabouts["drone"]> = {
  at: { x: MIDDLE_X, y: 83 },
  isHeading: false,
  isBuilt: true,
  rope: { at: { x: MIDDLE_X, y: 400 }, takesClick: true },
};

/** Its own image is under the top of the window where the character comes in,
 *  so there is no second source. A click that is wrong here only walks. */
export const TRAP_DRONE = byThing({
  id: "drone",
  name: "the trap drone",
  screen: "trap drone",
  town: { map: 100, name: "World 3 town" },
  inMiddle: DRONE,
  check: ({ isBuilt }) => {
    if (!isBuilt) {
      throw new Barred("the Trapper Drone is not built");
    }
  },
  more: (deps) => [
    {
      name: "go up the rope to the trap drone",
      cost: (at) => (canClimb(at) ? COST.walk : null),
      after: (at) => ({ ...at, drone: DRONE }),
      make: async () => {
        await deps.game.look({ image: "ui/codex" });
        const at = await deps.game.whereabouts();
        if (at === null || !canClimb(at)) {
          return;
        }
        await deps.game.click(at.drone!.rope.at);
        await readUntil(deps, (next) => !canClimb(next), CLIMBS_MS);
      },
    },
  ],
});
