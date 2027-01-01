// The Game-nodes that a thing on a map opens: the farm, the Summoning table, the
// weekly boss, the Research desk, the Emperor's banner and the trap drone (ADR
// 0200). Each takes a click from anywhere in view. The table, the boss and the
// desk open at once; to the others the character walks by itself, and the screen
// opens when it arrives.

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
/** The way up or down a rope: 2 s live from the lowest floor. */
const CLIMBS_MS = 15_000;

type ThingId =
  | "farm"
  | "summoningTable"
  | "weeklyBoss"
  | "desk"
  | "banner"
  | "drone";
type Thing = { at: Point; isHeading?: boolean };

const isAside = ({ x }: Point): boolean => !isInView({ x, y: MIDDLE_Y });

/** Walks until it is in the window, and clicks it. */
const byThing = <Id extends ThingId>({
  id,
  name,
  thing: called = name,
  screen,
  town,
  inMiddle,
  needs = {},
  see,
  check = () => {},
  walksTo = ({ at }) => (isAside(at) ? at : null),
  more = () => [],
}: {
  id: Id;
  /** For the log. */
  name: string;
  /** The same for the thing itself, when it has another name. */
  thing?: string;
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
  /** What a walk brings into the window; null when none helps. */
  walksTo?: (thing: NonNullable<LiveWhereabouts[Id]>) => Point | null;
  more?: (deps: TripDeps) => readonly Step[];
}): WayIn => {
  const thingOf = (at: LiveWhereabouts) => at[id] as Thing | null;
  const isThere = (at: LiveWhereabouts) => at.screen?.name === screen;
  const canClick = (at: LiveWhereabouts): boolean => {
    const thing = thingOf(at);
    return isOnMap(at) && at.isSettled && thing !== null && isInView(thing.at);
  };
  const walkFrom = (at: LiveWhereabouts): Point | null =>
    isOnMap(at) && at[id] !== null ? walksTo(at[id]) : null;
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
        name: `walk towards ${called}`,
        cost: (at) => (walkFrom(at) === null ? null : COST.walk),
        after: (at) => ({ ...at, [id]: inMiddle }),
        make: (at) => walkTowards(deps, walkFrom(at)!),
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
          // Asked last: the camera may have moved, and on an open screen the same
          // click would do something else.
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
              `no click: the game has ${called} at ${to.x},${to.y}, but it is seen elsewhere`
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

const see = (target: Target, reach: Point) => ({
  look: async ({ game }: TripDeps) =>
    (await game.look(target)).map(({ point }) => point),
  reach,
});

const WORLD_6_TOWN = { map: 250, name: "World 6 town" };

/** The trowel, the sack and the sprout. The character hides them when it
 *  stands at the farm, as it does once Farming was closed. */
export const FARM: Target = { image: "ui/map/world-6/town/farming_station" };

export const FARMING = byThing({
  id: "farm",
  name: "Farming",
  thing: "the farm",
  screen: "farming",
  town: WORLD_6_TOWN,
  inMiddle: { at: { x: MIDDLE_X, y: 113 }, isHeading: false },
  walksTo: ({ at }) => (isInView(at) ? null : at),
  // Half the box that takes the click.
  see: see(FARM, { x: 52, y: 60 }),
});

/** The boss is another one each week, so there is no second source. A click
 *  that is wrong only walks somewhere else in the town. */
export const WEEKLY_BATTLE = byThing({
  id: "weeklyBoss",
  name: "the Weekly Battle",
  thing: "the weekly boss",
  screen: "weekly battle",
  town: { map: 50, name: "World 2 town" },
  inMiddle: { at: { x: MIDDLE_X, y: MIDDLE_Y } },
});

export const TABLE: Target = {
  image: "ui/map/world-6/summoning/summoning",
  matcher: {
    kind: "hsv",
    lower: { h: 0, s: 0, v: 128 },
    upper: { h: 192, s: 255, v: 255 },
  },
};
/** The image is of a small figure that hops to the left of the table, where a
 *  click opens nothing: how far it is from the table's middle. */
export const FIGURE_OFF: Point = { x: -57, y: -27 };

/** Where to click for a figure that is seen. */
export const tableBy = (figure: Point): Point => ({
  x: figure.x - FIGURE_OFF.x,
  y: figure.y - FIGURE_OFF.y,
});

type Table = NonNullable<LiveWhereabouts["summoningTable"]>;

/** The table is below the window, so the character is on a platform. */
const isAbove = ({ at }: Table): boolean => at.y > 470;
/** The rope is wide enough in the window to be clicked. */
const isRopeInView = ({ rope: { at, takesClick } }: Table): boolean =>
  takesClick && at.x >= 40 && at.x <= 920;
const canGoDown = (at: LiveWhereabouts): boolean =>
  isOnMap(at) &&
  at.isSettled &&
  at.summoningTable !== null &&
  isAbove(at.summoningTable) &&
  isRopeInView(at.summoningTable);

const TABLE_IN_MIDDLE: Table = {
  at: { x: MIDDLE_X, y: 332 },
  rope: { at: { x: MIDDLE_X, y: 332 }, takesClick: true },
};

/** From the farm's platform the table is below the window: a click on the rope
 *  goes down first. */
export const SUMMONING = byThing({
  id: "summoningTable",
  name: "Summoning",
  thing: "the Summoning table",
  screen: "summoning",
  town: WORLD_6_TOWN,
  inMiddle: TABLE_IN_MIDDLE,
  walksTo: (table) =>
    isAbove(table)
      ? isRopeInView(table)
        ? null
        : table.rope.at
      : isInView(table.at)
        ? null
        : table.at,
  // The figures have stood left of its middle, and right over it (live,
  // 2027-01-01).
  see: see(TABLE, { x: 90, y: 60 }),
  more: (deps) => [
    {
      name: "go down the rope",
      cost: (at) => (canGoDown(at) ? COST.walk : null),
      after: (at) => ({ ...at, summoningTable: TABLE_IN_MIDDLE }),
      make: async () => {
        // Brings the Game window to its size, which the point is for. A click
        // that is wrong here only walks somewhere else.
        await deps.game.look(TABLE);
        const at = await deps.game.whereabouts();
        if (at === null || !canGoDown(at)) {
          return;
        }
        await deps.game.click(at.summoningTable!.rope.at);
        await readUntil(
          deps,
          ({ summoningTable: table }) => table === null || !isAbove(table),
          CLIMBS_MS
        );
      },
    },
  ],
});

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

/** His banner, not the fight: nothing here uses up a try. */
export const EMPEROR = byThing({
  id: "banner",
  name: "the Emperor's banner",
  screen: "emperor",
  town: { map: 264, name: "Emperor's castle" },
  inMiddle: { at: { x: MIDDLE_X, y: 239 }, isHeading: false },
  // There are monsters: with AUTO on the character goes for them.
  needs: { auto: "off" },
  see: see({ image: BANNER_IMAGE, matcher: W6_BOSS_MATCHER }, { x: 82, y: 72 }),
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
