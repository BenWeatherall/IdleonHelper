// Inside Minehead, outside a game (ADR 0200): its three tabs.

import type { Game } from "../../../game/game";
import type { Inside } from "../../_shared/route/inside";
import { type Tab, TAB_POINTS, tabInFront } from "./tab-numbers";

export const insideMinehead = (game: Game): Inside<{ tab: Tab }> => ({
  read: async () => {
    const tab = await tabInFront(game);
    return tab === null ? null : { tab };
  },
  moves: (Object.keys(TAB_POINTS) as Tab[]).map((tab) => ({
    name: `open the ${tab} tab`,
    from: (at) => at.tab !== tab,
    leads: { tab },
    click: TAB_POINTS[tab],
    options: { holdTime: 80 },
  })),
});
