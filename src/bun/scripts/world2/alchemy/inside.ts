// Inside Alchemy (ADR 0200): its tabs. The pages and the panels of the Bubbles
// are turned and opened in way-in.ts.

import type { Game } from "../../../game/game";
import type { Inside } from "../../_shared/route/inside";
import { type AlchemyTab, readAlchemy, TAB_CLICKS } from "./alchemy-screen";

export const insideAlchemy = (game: Game): Inside<{ tab: AlchemyTab }> => ({
  read: async () => {
    const { tab } = await readAlchemy(game);
    return tab === null ? null : { tab };
  },
  moves: (Object.keys(TAB_CLICKS) as AlchemyTab[]).map((tab) => ({
    name: `open the ${tab} tab`,
    from: (at) => at.tab !== tab,
    leads: { tab },
    click: TAB_CLICKS[tab],
  })),
});
