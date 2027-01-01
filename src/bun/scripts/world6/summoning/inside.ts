// Inside Summoning (ADR 0200): the opponents, and the board of the one that is
// chosen. What a match does on the board is match-by-data.ts.

import type { LiveSummoning } from "../../../game/game";
import type { Inside } from "../../_shared/route/inside";

export type SummoningParts = {
  screen: "opponents" | "board" | "closed";
  opponent: "Endless" | "another";
  /** "on" also while its chest waits. */
  match: "on" | "none";
};

const partsOf = ({
  screen,
  isEndless,
  phase,
}: LiveSummoning): SummoningParts => ({
  screen: screen ?? "closed",
  opponent: isEndless ? "Endless" : "another",
  match: screen === "board" && phase !== "ready" ? "on" : "none",
});

export const insideSummoning = (
  read: () => Promise<LiveSummoning>,
  {
    clickEndless,
    clickClose,
  }: {
    /** Clicks Endless among the opponents. */
    clickEndless: () => Promise<void>;
    /** Clicks the board's X. */
    clickClose: () => Promise<void>;
  }
): Inside<SummoningParts> => ({
  read: async () => partsOf(await read()),
  moves: [
    {
      name: "choose Endless",
      from: ({ screen, opponent }) =>
        screen === "opponents" && opponent !== "Endless",
      leads: { opponent: "Endless" },
      make: clickEndless,
    },
    {
      name: "open the board of Endless",
      from: ({ screen, opponent }) =>
        screen === "opponents" && opponent === "Endless",
      leads: { screen: "board" },
      make: clickEndless,
    },
    {
      // A match would be given up by it.
      name: "close the board",
      from: ({ screen, match }) => screen === "board" && match === "none",
      leads: { screen: "closed" },
      isDone: ({ screen }) => screen !== "board",
      make: clickClose,
    },
  ],
});
