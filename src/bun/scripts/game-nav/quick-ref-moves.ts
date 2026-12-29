// The Codex and its Quick Ref tab, which opens the screens of many features
// from any map without a teleport.

import type { LiveWhereabouts, Point, Sighting } from "../../game/game";
import type { Move } from "../_shared/route/route";
import { readUntil, type TripDeps } from "./trip";

/** The buttons of the bottom bar. ATTACKS puts the attacks over CODEX while
 *  it is open. */
export const BOTTOM_BAR = {
  codex: { image: "ui/codex" },
  attacks: { image: "ui/attacks/attacks" },
} as const;
/** The third of the Codex' seven tabs; they stand still. */
export const QUICK_REF: Point = { x: 593, y: 132 };

/** The buttons of the Quick Ref tab, by the game's own numbers. */
export const QUICK_REF_BUTTON = {
  storage: 1,
  alchemy: 5,
  construction: 8,
} as const;
const COLUMNS = 5;
/** The middle of the box in which the game takes a click on a button. By its
 *  code: docs/game-data/whereabouts.md. */
export const quickRefPoint = (button: number): Point => ({
  x: 453 + 108 * (button % COLUMNS),
  y: 208 + 108 * Math.floor(button / COLUMNS),
});

/** Longer than a slow game takes to show a click (#292, #314). */
export const SHOWS = { timeoutMs: 3500 } as const;
/** Between the game saying that the Codex is open and the next input. A
 *  guess: how soon the game takes one was not measured. */
export const TAKES_CLICKS_MS = 300;

/** CODEX in the bottom bar, with the attacks closed that cover it; else the
 *  reason. */
export const findCodex = async (
  {
    game,
    log,
  }: Pick<TripDeps, "game"> & {
    log: (level: "info" | "warn", msg: string) => void;
  },
  seen: Record<keyof typeof BOTTOM_BAR, Sighting[]>
): Promise<Point | string> => {
  let [codex] = seen.codex;
  if (codex === undefined) {
    const [attacks] = seen.attacks;
    if (attacks === undefined) {
      return "neither CODEX nor ATTACKS is in view";
    }
    log("info", "close ATTACKS: it covers CODEX");
    await game.click(attacks.point);
    [codex] = await game.waitFor(BOTTOM_BAR.codex, SHOWS);
  }
  return (
    codex?.point ?? "CODEX did not come into view after a click on ATTACKS"
  );
};

const isCodex = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "codex";
const isQuickRef = ({ screen }: LiveWhereabouts): boolean =>
  screen?.name === "codex" && screen.isQuickRef;

const clickCodex = async (
  deps: TripDeps,
  isSo: (at: LiveWhereabouts) => boolean
): Promise<void> => {
  const { game, log } = deps;
  const codex = await findCodex(deps, await game.look(BOTTOM_BAR));
  if (typeof codex === "string") {
    log("warn", codex);
    return;
  }
  await game.click(codex);
  await readUntil(deps, isSo, SHOWS.timeoutMs);
};

/** The Codex takes the place of whatever screen is open (game code). The click
 *  also gives the game's page the focus, so that it takes keys. */
export const openCodex = (
  deps: TripDeps,
  isFrom: (at: LiveWhereabouts) => boolean
): Move<LiveWhereabouts> => ({
  name: "open the Codex",
  cost: (at) => (isFrom(at) && !isCodex(at) ? 1 : null),
  after: (at) => ({
    ...at,
    screen: { name: "codex", isQuickRef: false },
    takesKeys: true,
  }),
  make: async () => {
    await clickCodex(deps, isCodex);
    await deps.wait(TAKES_CLICKS_MS);
  },
});

/** With a click, for while the game takes no keys. */
export const closeCodex = (deps: TripDeps): Move<LiveWhereabouts> => ({
  name: "close the Codex",
  cost: (at) => (isCodex(at) && !at.takesKeys ? 1 : null),
  after: (at) => ({ ...at, screen: { name: "none" }, takesKeys: true }),
  make: () => clickCodex(deps, (at) => !isCodex(at)),
});

/** From any known screen to a feature's, by its button on the Quick Ref tab. */
export const quickRefMoves = (
  deps: TripDeps,
  {
    button,
    name,
    opens,
  }: {
    button: number;
    /** For the log. */
    name: string;
    opens: NonNullable<LiveWhereabouts["screen"]>;
  }
): Move<LiveWhereabouts>[] => {
  const { game, log } = deps;
  return [
    openCodex(
      deps,
      ({ screen }) => screen !== null && screen.name !== opens.name
    ),
    {
      name: "open its Quick Ref tab",
      cost: (at) => (isCodex(at) && !isQuickRef(at) ? 1 : null),
      after: (at) => ({ ...at, screen: { name: "codex", isQuickRef: true } }),
      make: async () => {
        await game.click(QUICK_REF);
        await readUntil(deps, isQuickRef, SHOWS.timeoutMs);
      },
    },
    {
      name: `open ${name}`,
      cost: (at) => (isQuickRef(at) ? 1 : null),
      after: (at) => ({ ...at, screen: opens }),
      make: async () => {
        const takes = ({ quickRef }: LiveWhereabouts) =>
          quickRef?.includes(button) ?? false;
        const at = await readUntil(deps, takes, SHOWS.timeoutMs);
        if (at === null || !takes(at)) {
          log("warn", `no click: the game takes none on ${name} in Quick Ref`);
          return;
        }
        await game.click(quickRefPoint(button));
        await readUntil(
          deps,
          ({ screen }) => screen?.name === opens.name,
          SHOWS.timeoutMs
        );
      },
    },
  ];
};
