import type { Game } from "../../game/game";
import { navigateTo, openPanel } from "./helpers";

export const ui = {
  toCodex: async (game: Game): Promise<boolean> => {
    return await openPanel("codex", "ui/codex/guild", game, (game) =>
      navigateTo("ui/codex/guild", "ui/codex", undefined, game, "Codex")
    );
  },
  toItems: async (game: Game): Promise<boolean> => {
    return await openPanel("items", "ui/items/lock", game, (game) =>
      navigateTo("ui/items/lock", "ui/items", undefined, game, "Items")
    );
  },
  toMap: async (game: Game): Promise<boolean> => {
    return await openPanel("map", "ui/map/world_1", game, (game) =>
      navigateTo("ui/map/world_1", "ui/map", undefined, game, "Map")
    );
  },
} as const;
