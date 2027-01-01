// Inside Construction (ADR 0200): its two tabs, and trash and the Cog shelf on
// the Cogs tab. The pages of the Spare places and what the Cogs show are turned
// in way-in.ts: there the game can turn twice on one click.

import type { Game } from "../../../game/game";
import type { Inside } from "../../_shared/route/inside";
import {
  type ConstructionTab,
  readSwitch,
  readTab,
  SHELF,
  TAB_POINTS,
  TRASH,
} from "./construction-screen";

export type ConstructionParts = {
  tab: ConstructionTab;
  trash: "on" | "off";
  /** "on": it is open. */
  shelf: "on" | "off";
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

const isCogs = ({ tab }: Partial<ConstructionParts>) => tab === "cogs";

export const insideConstruction = (game: Game): Inside<ConstructionParts> => ({
  read: async (goal) => {
    const tab = await readOpenTab(game);
    if (tab === null) {
      return null;
    }
    const at: Partial<ConstructionParts> = { tab };
    for (const part of ["trash", "shelf"] as const) {
      if (tab === "cogs" && part in goal) {
        const is = await readSwitch(game, part);
        if (is === null) {
          return null;
        }
        at[part] = is;
      }
    }
    return at;
  },
  moves: [
    {
      name: "open the Cogs tab",
      from: (at) => !isCogs(at),
      leads: { tab: "cogs" },
      click: TAB_POINTS.cogs,
    },
    {
      name: "open the Buildings tab",
      from: isCogs,
      leads: { tab: "buildings" },
      click: TAB_POINTS.buildings,
    },
    {
      name: "switch trash off",
      from: (at) => isCogs(at) && at.trash !== "off",
      leads: { trash: "off" },
      click: TRASH,
    },
    {
      name: "open the Cog shelf",
      from: (at) => isCogs(at) && at.shelf !== "on",
      leads: { shelf: "on" },
      click: SHELF,
    },
    {
      name: "shut the Cog shelf",
      from: (at) => isCogs(at) && at.shelf !== "off",
      leads: { shelf: "off" },
      click: SHELF,
    },
  ],
});
