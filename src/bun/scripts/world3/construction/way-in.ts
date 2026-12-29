// The way to the Construction screen and out again (ADR 0064): CODEX, Quick
// Ref, Construction, from any map. For every mode of the Construction Script.

import { parseConstructionSave } from "../../../../parsers/construction-save";
import { errorMessage } from "../../../../shared/error-message";
import type { ConstructionSave } from "../../../../types/construction-save";
import type { Game } from "../../../game/game";
import type { RunSave } from "../../../save/run-save";
import { OperationCancelledError } from "../../../utils/cancellation-token";
import { keepOffGiftBar, type OffGiftBar } from "../../_shared/gift-bar";
import {
  type ReachDeps,
  type ReachState,
  reachState,
} from "../../_shared/reach-state";
import {
  BOTTOM_BAR,
  findCodex,
  QUICK_REF_BUTTON,
  quickRefPoint,
  SHOWS,
} from "../../game-nav/quick-ref-moves";
import { goToConstruction } from "../../game-nav/to-construction";
import type { CogMemory } from "./cog-memory";
import {
  CLOSE,
  type ConstructionTab,
  DISPLAY_SWITCH,
  type DisplayMode,
  PAGE_ARROWS,
  readDisplay,
  readPage,
  readSwitch,
  readTab,
  SHELF,
  TAB_POINTS,
  TRASH,
} from "./construction-screen";

export type ConstructionLog = (
  level: "info" | "warn" | "error",
  msg: string
) => void;

export type ScreenDeps = ReachDeps & {
  game: Game;
  log: ConstructionLog;
  /** Closes the message from Lava, if there is one. */
  closeMessage: () => Promise<void>;
  /** Closes whatever panel is open. */
  closePanels: () => Promise<void>;
  /** Fails when one of these points is under the daily gift bar. */
  keepOff?: OffGiftBar["keepOff"];
};

export type ModeDeps = ScreenDeps & { save: RunSave };

/** The Quick Ref tab of the open Codex, and what is only on that tab. */
export const QUICK_REF_TAB = { image: "ui/codex/quik-ref" } as const;
export const QUICK_REF_PAGE = {
  image: "ui/codex/quik-ref/storage/storage",
} as const;

const OPEN_TRIES = 3;
const POLL_MS = 100;

/** Reads until it is so, or a click has had its time to show. */
const comesTrue = async (
  { wait, now }: ScreenDeps,
  isSo: () => Promise<boolean>
): Promise<boolean> => {
  for (const end = now() + SHOWS.timeoutMs; ;) {
    const isLast = now() >= end;
    if (await isSo()) {
      return true;
    }
    if (isLast) {
      return false;
    }
    await wait(POLL_MS);
  }
};

/** To the Quick Ref tab by the picture alone; the reason when it did not get
 *  there. */
const toQuickRefAsSeen = async (deps: ScreenDeps): Promise<string | null> => {
  const { game } = deps;
  const seen = await game.look({ ...BOTTOM_BAR, tab: QUICK_REF_TAB });
  let tab = seen.tab[0];
  if (tab === undefined) {
    const button = await findCodex(deps, seen);
    if (typeof button === "string") {
      return button;
    }
    await game.click(button);
    [tab] = await game.waitFor(QUICK_REF_TAB, SHOWS);
    if (tab === undefined) {
      return "the Codex did not open";
    }
  }
  if ((await game.look(QUICK_REF_PAGE)).length === 0) {
    await game.click(tab.point);
    if ((await game.waitFor(QUICK_REF_PAGE, SHOWS)).length === 0) {
      return "the Quick Ref tab of the Codex did not open";
    }
  }
  return null;
};

/** One try by the picture; the reason when it did not open. */
const tryToOpen = async (deps: ScreenDeps): Promise<string | null> => {
  const { game, closeMessage } = deps;
  await closeMessage();
  const isDrawn = async () => (await readTab(game)) !== null;
  const at = await game.openScreen();
  if (at?.name === "construction") {
    return (await comesTrue(deps, isDrawn))
      ? null
      : "Construction is open, but its tabs are not in view";
  }
  if (await isDrawn()) {
    return null;
  }
  const reason = await toQuickRefAsSeen(deps);
  if (reason !== null) {
    return reason;
  }
  await game.click(quickRefPoint(QUICK_REF_BUTTON.construction));
  return (await comesTrue(deps, isDrawn))
    ? null
    : "Construction did not open from the Quick Ref tab";
};

/** Opens Construction from wherever the character is: by the game's own state
 *  (ADR 0080), else by the picture, which has the last word on what is open. */
export const openConstruction = async (deps: ScreenDeps): Promise<void> => {
  const trip = await goToConstruction(deps);
  if (trip === "there") {
    await deps.closeMessage();
    if (
      await comesTrue(deps, async () => (await readTab(deps.game)) !== null)
    ) {
      return;
    }
    deps.log(
      "warn",
      "the game says Construction is open, its tabs are not seen"
    );
  } else if (trip === "failed") {
    deps.log("warn", "going by the images instead");
  }
  for (let tries = 1; tries <= OPEN_TRIES; tries++) {
    if (tries > 1) {
      await deps.closePanels();
    }
    const reason = await tryToOpen(deps);
    if (reason === null) {
      return;
    }
    deps.log("warn", `try ${tries} of ${OPEN_TRIES}: ${reason}`);
  }
  throw new Error(`Construction did not open in ${OPEN_TRIES} tries`);
};

/** Brings a state of the screen about, or ends the job with the step's name. */
export const reachOrStop = async <S extends string | number>(
  deps: ReachDeps,
  step: string,
  state: ReachState<S>
): Promise<void> => {
  const { answer, clicks, state: last } = await reachState(deps, state);
  if (answer === "there") {
    return;
  }
  const sent = `${clicks} click${clicks === 1 ? "" : "s"}`;
  if (answer === "unchanged") {
    throw new Error(`${step}: nothing changed after ${sent}`);
  }
  throw new Error(
    clicks === 0
      ? `${step}: the screen reads ${last ?? "nothing known"}, so nothing was clicked`
      : `${step}: what came of ${sent} cannot be told, the screen reads ${last ?? "nothing known"}`
  );
};

/** The open tab in the picture. Null too where the game says otherwise: the
 *  picture is then behind, or of something else. */
const readOpenTab = async (game: Game): Promise<ConstructionTab | null> => {
  const at = await game.openScreen();
  const seen = await readTab(game);
  if (at === null) {
    return seen;
  }
  return at.name === "construction" && at.tab === seen ? seen : null;
};

export const openTab = (
  deps: ScreenDeps,
  tab: ConstructionTab
): Promise<void> =>
  reachOrStop(deps, `open the ${tab === "cogs" ? "Cogs" : "Buildings"} tab`, {
    read: () => readOpenTab(deps.game),
    isThere: (open) => open === tab,
    click: TAB_POINTS[tab],
  });

/** Trash does not read "off": a click there could delete a Cog. */
export class TrashStaysOn extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrashStaysOn";
  }
}

/** The Cogs tab with trash off, before anything else is clicked there, and the
 *  Cog shelf as it is wanted. */
export const openCogs = async (
  deps: ScreenDeps,
  shelf: "open" | "shut" = "shut"
): Promise<void> => {
  const { game } = deps;
  await openTab(deps, "cogs");
  await reachOrStop(deps, "switch trash off", {
    read: () => readSwitch(game, "trash"),
    isThere: (trash) => trash === "off",
    click: TRASH,
  }).catch((error: unknown) => {
    throw error instanceof OperationCancelledError
      ? error
      : new TrashStaysOn(errorMessage(error));
  });
  await switchShelf(deps, shelf);
};

export const switchShelf = (
  deps: ScreenDeps,
  shelf: "open" | "shut"
): Promise<void> =>
  reachOrStop(deps, `have the Cog shelf ${shelf}`, {
    read: () => readSwitch(deps.game, "shelf"),
    isThere: (state) => state === (shelf === "open" ? "on" : "off"),
    click: SHELF,
  });

/** Has the Cogs show this rate, or none. */
export const showDisplay = async (
  deps: ScreenDeps,
  wanted: DisplayMode
): Promise<void> => {
  const { game } = deps;
  let last: DisplayMode | null = null;
  const reach = (isThere: (mode: DisplayMode) => boolean) =>
    reachOrStop(deps, "switch what the Cogs show", {
      read: async () => {
        last = await readDisplay(game);
        return last;
      },
      isThere,
      click: DISPLAY_SWITCH,
    });
  await reach(() => true);
  while (last !== wanted) {
    const from = last;
    await reach((mode) => mode !== from);
  }
};

/** Does a job that switches what the Cogs show, and puts back what the player
 *  had there, also when the job fails. A stopped Run sends no more input, so
 *  the next one that switches it puts it back. */
export const withDisplay = async (
  deps: ScreenDeps & { memory: CogMemory },
  job: () => Promise<void>
): Promise<void> => {
  const { game, log, memory } = deps;
  const players = memory.borrowsDisplay((await readDisplay(game)) ?? "none");
  const putBack = async () => {
    await showDisplay(deps, players);
    memory.returnedDisplay();
  };
  try {
    await job();
  } catch (error) {
    if (!(error instanceof OperationCancelledError)) {
      await putBack().catch((failed: unknown) =>
        log("warn", errorMessage(failed))
      );
    }
    throw error;
  }
  await putBack();
};

/** Turns to a page of the Spare places, 1 to 8, one at a time. */
export const openSparePage = async (
  deps: ScreenDeps,
  wanted: number
): Promise<void> => {
  const { game } = deps;
  let last: number | null = null;
  const reach = (
    direction: "back" | "on",
    isThere: (page: number) => boolean
  ) =>
    reachOrStop(deps, `turn to page ${wanted} of the Spare places`, {
      read: async () => {
        last = await readPage(game);
        return last;
      },
      isThere,
      click: PAGE_ARROWS[direction],
    });
  await reach("on", () => true);
  while (last !== wanted) {
    const from: number = last!;
    await (from < wanted
      ? reach("on", (page) => page > from)
      : reach("back", (page) => page < from));
  }
};

export const closeConstruction = ({ game, ...deps }: ScreenDeps) =>
  reachOrStop({ game, ...deps }, "close Construction", {
    read: async () => {
      const at = await game.openScreen();
      if (at !== null && at.name !== "construction") {
        return "closed";
      }
      if ((await readTab(game)) !== null) {
        return "open";
      }
      if (at !== null) {
        // Open, but covered: CODEX stays in view beside it.
        return null;
      }
      // With no tab in view it may also be covered.
      return (await game.look(BOTTOM_BAR.codex)).length > 0 ? "closed" : null;
    },
    isThere: (state) => state === "closed",
    click: CLOSE,
  });

/** Construction by the latest Save; null, and said why, without one. */
export const savedConstruction = ({
  log,
  save,
}: ModeDeps): ConstructionSave | null => {
  const snapshot = save.latest();
  const saved = snapshot === null ? null : parseConstructionSave(snapshot.save);
  if (saved === null) {
    log(
      "warn",
      snapshot === null
        ? "nothing done: no Save yet, sign in to sync one"
        : "nothing done: the Save holds no Construction"
    );
  }
  return saved;
};

/** Does the job with Construction open, and closes it: also when the job
 *  fails, as that switches trash and Place Flags off. A stopped Run sends no
 *  more input.
 *
 *  The job gets the deps to act with: they keep off the daily gift bar. */
export const inConstruction = async <D extends ScreenDeps>(
  deps: D,
  job: (deps: D) => Promise<void>,
  /** A failure the caller goes on from. */
  {
    isExpected = () => false,
  }: { isExpected?: (error: unknown) => boolean } = {}
): Promise<void> => {
  const { log } = deps;
  // Looked for before anything is opened over it.
  const guarded = { ...deps, ...(await keepOffGiftBar(deps.game)) };
  await openConstruction(deps);
  try {
    await job(guarded);
  } catch (error) {
    if (!(error instanceof OperationCancelledError)) {
      if (!isExpected(error)) {
        log("error", `${errorMessage(error)}. Close Construction`);
      }
      await closeConstruction(deps).catch((failed: unknown) =>
        log("warn", errorMessage(failed))
      );
    }
    throw error;
  }
  await closeConstruction(deps);
};
