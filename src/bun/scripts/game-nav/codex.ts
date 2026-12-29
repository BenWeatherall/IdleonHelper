import type { Game } from "../../game/game";
import { navigateTo, openPanel } from "./helpers";
import { ui } from "./ui";

export const codex = {
  toQuikRef: async (game: Game): Promise<boolean> => {
    return await openPanel(
      "quick ref",
      "ui/codex/quik-ref/storage/storage",
      game,
      (game) =>
        navigateTo(
          "ui/codex/quik-ref/storage/storage",
          "ui/codex/quik-ref",
          ui.toCodex,
          game,
          "Quick Ref"
        )
    );
  },

  toCards: async (game: Game): Promise<boolean> => {
    return await openPanel("cards", "ui/codex/cards/card_sets", game, (game) =>
      navigateTo(
        "ui/codex/cards/card_sets",
        "ui/codex/cards",
        ui.toCodex,
        game,
        "Cards"
      )
    );
  },
} as const;
