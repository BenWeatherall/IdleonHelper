// The way out of each Game-node, back to the map it lies over (ADR 0200). By
// the game's code one Escape closes whatever is open, and asks nothing: also a
// game that is not finished, and with a mode left on. So each way out says what
// forbids it, what to put right first, and the node's own button when it has
// one, which works too while the game takes no keys.

import type { LiveWhereabouts, Point } from "../../../game/game";
import { goInside } from "../../_shared/route/inside";
import {
  lookForGame,
  UnfinishedGameStands,
} from "../../_shared/unfinished-game";
import { Key } from "../../keys";
import { EXIT as ALCHEMY_EXIT } from "../../world2/alchemy/alchemy-screen";
import { CLOSE as CONSTRUCTION_CLOSE } from "../../world3/construction/construction-screen";
import { CLOSE_POINT, isScreenOpen } from "../../world7/minehead/opponent-tab";
import { EXIT as RESEARCH_EXIT } from "../../world7/research/research-screen";
import { insideStation } from "../../world7/sushi-station/inside";
import { giveFocus, SHOWS, TAKES_CLICKS_MS } from "../quick-ref-moves";
import { readUntil, type TripDeps } from "../trip";

/** It may not be left now, or that cannot be told: no input is to be sent. */
export class Blocked extends Error {}

/** One try. Nobody takes its word: the Location is read again after it. Throws
 *  `Blocked` before any input. */
export type Exit = (deps: TripDeps, at: LiveWhereabouts) => Promise<void>;

const screenName = ({ screen }: LiveWhereabouts) => screen?.name;

const isLeft = async (deps: TripDeps, from: LiveWhereabouts): Promise<void> => {
  await readUntil(
    deps,
    (at) => screenName(at) !== screenName(from),
    SHOWS.timeoutMs
  );
  await deps.wait(TAKES_CLICKS_MS);
};

/** For any screen, also one that the helper has no name for. */
export const byEscape: Exit = async (deps, at) => {
  if (!at.takesKeys) {
    // Opens the Codex over it, which is left next.
    await giveFocus(deps, at);
    return;
  }
  await deps.game.key(Key.ESCAPE);
  await isLeft(deps, at);
};

const byButton =
  (button: Point): Exit =>
  async (deps, at) => {
    await deps.game.click(button);
    await isLeft(deps, at);
  };

/** A panel of the bottom bar: its button closes it as well. */
const byBar =
  (button: "items" | "codex" | "map" | "players" | "attacks"): Exit =>
  (deps, at) => {
    const to = at.bar[button];
    return (to === null ? byEscape : byButton(to))(deps, at);
  };

const minehead: Exit = async (deps, at) => {
  const stands = await lookForGame(deps);
  if (stands !== false) {
    throw new Blocked(new UnfinishedGameStands(stands === true).message);
  }
  const isXSeen = await isScreenOpen(deps.game);
  await (isXSeen ? byButton(CLOSE_POINT) : byEscape)(deps, at);
};

const summoning: Exit = async (deps, at) => {
  const now = await deps.game.summoning();
  if (now === null) {
    throw new Blocked(
      "it cannot be told whether a Summoning match is on, so no input was sent"
    );
  }
  if (now.screen === "board" && now.phase !== "ready" && now.phase !== "done") {
    throw new Blocked(
      "a Summoning match is on, or its chest waits: finish it first"
    );
  }
  await byEscape(deps, at);
};

const sushiStation: Exit = async (deps, at) => {
  // It stays on while the station is shut, and its glove is on one tab only.
  // The Scripts look for it again.
  const { game, log } = deps;
  const { answer } = await goInside(
    deps,
    insideStation(game, log, "the station is left"),
    { move: ["off", "absent"] }
  );
  if (answer !== "there") {
    log("warn", "MOVE was not seen off in the station that is left");
  }
  await byEscape(deps, at);
};

/** It can stay open on Escape (seen live, #550). */
const research: Exit = async (deps, at) => {
  const [exit] = await deps.game.look(RESEARCH_EXIT);
  await (exit ? byButton(exit.point) : byEscape)(deps, at);
};

export const EXITS = {
  items: byBar("items"),
  map: byBar("map"),
  players: byBar("players"),
  codex: byBar("codex"),
  attacks: byBar("attacks"),
  alchemy: byButton(ALCHEMY_EXIT),
  // The game turns trash off itself when Construction is opened again.
  construction: byButton(CONSTRUCTION_CLOSE),
  minehead,
  summoning,
  "sushi station": sushiStation,
  research,
} as const;

/** The Emperor's fight, a map of its own. */
const EMPERORS_FIGHT = 266;

/** Throws when a teleport from this map would give something up. */
export const mayLeaveMap = async (
  { game }: TripDeps,
  { map }: LiveWhereabouts
): Promise<void> => {
  if (map !== EMPERORS_FIGHT) {
    return;
  }
  const hp = (await game.emperor())?.hp ?? null;
  if (hp === null || hp > 0) {
    throw new Blocked("the Emperor's fight is on: to leave would give it up");
  }
};
