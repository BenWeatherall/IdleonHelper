// Inside Research (ADR 0200): the grid, and the shapes mode over it.

import type { Game } from "../../../game/game";
import type { Inside } from "../../_shared/route/inside";
import { ADJUST_SHAPES, readShapePanel } from "./shape-screen";

export const insideResearch = (
  game: Game
): Inside<{ mode: "grid" | "shapes" }> => ({
  // Without the shapes' panel it is the grid: nothing else is told by it.
  read: async () => ({
    mode: (await readShapePanel(game)) === null ? "grid" : "shapes",
  }),
  moves: [
    {
      // One more click would go back to the grid.
      name: "ADJUST SHAPES",
      from: ({ mode }) => mode === "grid",
      leads: { mode: "shapes" },
      click: ADJUST_SHAPES,
    },
  ],
});
