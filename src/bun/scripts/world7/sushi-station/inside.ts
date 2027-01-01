// Inside the Sushi Station (ADR 0200): its tabs, and MOVE mode, whose glove is
// on the SUSHI tab only. Both read their clicks back themselves.

import type { Game } from "../../../game/game";
import type { Inside } from "../../_shared/route/inside";
import { askSushi } from "./live";
import {
  type MoveMode,
  readMove,
  type StationLog,
  turnMoveOff,
} from "./move-mode";
import { type StationTab, switchTab, toldTab } from "./station-tabs";

export type StationParts = { tab: StationTab; move: MoveMode };

const TABS = ["sushi", "upgrade", "bonus"] as const;

export const insideStation = (
  game: Game,
  log: StationLog,
  why?: string
): Inside<StationParts> => ({
  read: async (goal) => {
    const { told, seen } = await toldTab(game);
    const tab = told ?? seen;
    // Its icon may be covered: a click on a tab is good from any of them.
    const at: Partial<StationParts> = tab === null ? {} : { tab };
    if ("move" in goal) {
      // Elsewhere only the game itself can say it.
      const live = await askSushi(game);
      const isOn = live?.isOpen ? live.isMoveOn : null;
      if (tab === "sushi") {
        at.move = await readMove(game);
      } else if (isOn !== null) {
        at.move = isOn ? "on" : "off";
      }
    }
    return at;
  },
  moves: [
    ...TABS.map((tab) => ({
      name: `open the ${tab} tab`,
      from: (at: Partial<StationParts>) => at.tab !== tab,
      leads: { tab },
      make: async () => {
        await switchTab(game, tab);
      },
      retriesItself: true as const,
    })),
    {
      name: "turn MOVE off",
      from: ({ tab, move }) => tab === "sushi" && move !== "off",
      leads: { move: "off" },
      make: async () => {
        await turnMoveOff(game, log, why);
      },
      retriesItself: true,
    },
  ],
});
