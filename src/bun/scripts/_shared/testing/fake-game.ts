// A scripted Game for helper tests: answers looks from a callback and records
// every call, so a test asserts the looks and input a helper sent. The replay
// adapter (#195) answers from a Recording; this one is for small, hand-written
// scenarios.

import type {
  Game,
  LiveWhereabouts,
  Point,
  ReadSlotsRequest,
  ReadTextRequest,
  ReadTextsRequest,
  Sighting,
  SlotsRead,
  Target,
  Targets,
  TextRead,
} from "../../../game/game";
import { namedTargets, perTarget } from "../../../game/game";

/** A bottom bar as the game has it on any map. */
export const BAR: LiveWhereabouts["bar"] = {
  attacks: { x: 508, y: 539 },
  auto: { x: 443, y: 539 },
  items: { x: 584, y: 539 },
  codex: { x: 714, y: 539 },
  map: { x: 779, y: 539 },
  players: { x: 855, y: 539 },
};

export type FakeCall =
  | { op: "look" | "waitFor"; targets: Targets; options?: unknown }
  | { op: "classify"; request: unknown }
  | { op: "readSlots"; request: ReadSlotsRequest; options?: unknown }
  | { op: "readText"; request: ReadTextRequest; options?: unknown }
  | { op: "readTexts"; request: ReadTextsRequest; options?: unknown }
  | { op: "click"; point: Point; options?: unknown }
  | { op: "clickAll"; points: Point[]; options?: unknown }
  | { op: "clickWhenSeen"; target: Target; options?: unknown }
  | { op: "drag" | "dragFor" | "scroll" | "key" | "snapshot"; args: unknown[] }
  | { op: "hover"; point: Point }
  | { op: "sessionLocked" }
  | {
      op:
        | "openScreen"
        | "whereabouts"
        | "traps"
        | "compass"
        | "boss"
        | "farming"
        | "bags"
        | "summoning"
        | "alchemy"
        | "cards"
        | "afkInfo"
        | "research"
        | "sushi"
        | "weeklyBattle"
        | "emperor"
        | "upgrades";
    };

/** Answers one Target: the points it is seen at, or none. */
export type Sees = (target: Target, op: "look" | "waitFor") => Point[];

const sightingsOf = (points: Point[]): Sighting[] =>
  points.map((point) => ({ point, score: 1 }));

/** Answers a readSlots; by default every position reads as a blank panel. */
export type Reads = (request: ReadSlotsRequest) => SlotsRead;

const blankReads: Reads = (request) => ({
  slots: request.positions.map(() => ({
    value: null,
    best: 99,
    nextBest: 99,
    nearest: 0,
    hsv: { h: 64, s: 84, v: 70 },
    bright: 0,
  })),
  timedOut: false,
});

/** Answers a readText, and each region of a readTexts; by default nothing reads. */
export type TextReads = (request: ReadTextRequest) => TextRead;

export const createFakeGame = (
  sees: Sees = () => [],
  reads: Reads = blankReads,
  texts: TextReads = () => ({ text: "", places: [] })
) => {
  const calls: FakeCall[] = [];

  const answer = (
    op: "look" | "waitFor",
    target: Target | Targets,
    options: unknown
  ) => {
    calls.push({ op, targets: namedTargets(target), options });
    return perTarget(target, (t) => sightingsOf(sees(t, op)));
  };

  const game: Game = {
    look: (async (target: Target | Targets, options?: unknown) =>
      answer("look", target, options)) as Game["look"],
    waitFor: (async (target: Target | Targets, options?: unknown) =>
      answer("waitFor", target, options)) as Game["waitFor"],
    classify: async (request) => {
      calls.push({ op: "classify", request });
      return request.regions.map(() => ({
        image: null,
        score: 0,
        nonZeroPixels: 0,
      }));
    },
    readSlots: async (request, options) => {
      calls.push({ op: "readSlots", request, options });
      return reads(request);
    },
    readText: async (request, options) => {
      calls.push({ op: "readText", request, options });
      return texts(request);
    },
    readTexts: async (request, options) => {
      calls.push({ op: "readTexts", request, options });
      const { regions, ...rest } = request;
      return {
        texts: regions.map((region) => texts({ ...rest, region }).text),
        // A live game's picture moves.
        frame: String(calls.length),
      };
    },
    click: async (point, options) => {
      calls.push({ op: "click", point, options });
    },
    clickAll: async (points, options) => {
      calls.push({ op: "clickAll", points, options });
    },
    clickWhenSeen: async (target, options) => {
      calls.push({ op: "clickWhenSeen", target, options });
      const first = sightingsOf(sees(target, "waitFor"))[0];
      return first ?? null;
    },
    drag: async (...args) => {
      calls.push({ op: "drag", args });
    },
    dragFor: async (...args) => {
      calls.push({ op: "dragFor", args });
    },
    scroll: async (...args) => {
      calls.push({ op: "scroll", args });
    },
    hover: async (point) => {
      calls.push({ op: "hover", point });
    },
    key: async (...args) => {
      calls.push({ op: "key", args });
    },
    snapshot: async (...args) => {
      calls.push({ op: "snapshot", args });
      return { path: "C:\\frames\\snapshot.png" };
    },
    sessionLocked: async () => {
      calls.push({ op: "sessionLocked" });
      return false;
    },
    // As without the debug port.
    openScreen: async () => {
      calls.push({ op: "openScreen" });
      return null;
    },
    whereabouts: async () => {
      calls.push({ op: "whereabouts" });
      return null;
    },
    traps: async () => {
      calls.push({ op: "traps" });
      return null;
    },
    emperor: async () => {
      calls.push({ op: "emperor" });
      return null;
    },
    farming: async () => {
      calls.push({ op: "farming" });
      return null;
    },
    bags: async () => {
      calls.push({ op: "bags" });
      return null;
    },
    summoning: async () => {
      calls.push({ op: "summoning" });
      return null;
    },
    alchemy: async () => {
      calls.push({ op: "alchemy" });
      return null;
    },
    cards: async () => {
      calls.push({ op: "cards" });
      return null;
    },
    research: async () => {
      calls.push({ op: "research" });
      return null;
    },
    sushi: async () => {
      calls.push({ op: "sushi" });
      return null;
    },
    afkInfo: async () => {
      calls.push({ op: "afkInfo" });
      return null;
    },
    weeklyBattle: async () => {
      calls.push({ op: "weeklyBattle" });
      return null;
    },
    boss: async () => {
      calls.push({ op: "boss" });
      return null;
    },
    compass: async () => {
      calls.push({ op: "compass" });
      return null;
    },
    upgrades: async () => {
      calls.push({ op: "upgrades" });
      return null;
    },
  };

  /** The ops called, in order, for compact sequence assertions. */
  const ops = () => calls.map((c) => c.op);

  return { game, calls, ops };
};
