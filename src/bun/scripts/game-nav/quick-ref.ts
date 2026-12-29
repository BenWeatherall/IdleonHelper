import type { Game } from "../../game/game";
import { codex } from "./codex";
import { navigateTo, openPanel } from "./helpers";

export const quickRef = {
  toStorage: async (game: Game): Promise<boolean> => {
    return await openPanel(
      "storage",
      "ui/codex/quik-ref/storage/deposit_cash",
      game,
      (game) =>
        navigateTo(
          "ui/codex/quik-ref/storage/deposit_cash",
          "ui/codex/quik-ref/storage/storage",
          codex.toQuikRef,
          game,
          "Storage"
        )
    );
  },
} as const;
