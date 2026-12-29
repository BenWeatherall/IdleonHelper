import { PRESET_CONFIGS } from "../../../../parsers/card-presets";
import { parseCards } from "../../../../parsers/cards";
import { isFarmGoal, missingFor } from "../../../../shared/cards/farm-goals";
import { type CardGoalId, pickFor } from "../../../../shared/cards/pick-cards";
import type { Game, Point, Target } from "../../../game/game";
import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/index";
import { reachState } from "../../_shared/reach-state";
import { always, defineScript } from "../../define-script";
import { codex } from "../../game-nav/codex";
import { CARD_SETS, openSetsPanel, pickPreset } from "./card-screen";
import { depsOf, turnSetOnByData } from "./cards-by-data";
import { measuredFarming } from "./measured";
import { setOfImage } from "./set-images";

/** How long a page of sets gets to show after a click. */
const PAGE_SHOWS_MS = 600;

const inSets = (image: string): Target => ({
  image: `ui/codex/cards/${image}`,
  region: CARD_SETS,
});

/** Whether the set in this row is on; every row has its button at the same x. */
const readSet = async (game: Game, button: Point) => {
  const seen = await game.look({
    active: inSets("card_set_active"),
    equip: inSets("card_set_equip"),
  });
  const isInRow = ({ point }: { point: Point }) =>
    Math.abs(point.x - button.x) < 30 && Math.abs(point.y - button.y) < 20;
  if (seen.active.some(isInRow)) {
    return "active";
  }
  return seen.equip.some(isInRow) ? "equip" : null;
};

/**
 * Picks a preset and turns its card set on; answers whether the set is on.
 * Leaves the Cards screen open, for the caller to close.
 */
export const selectCardPreset = async (
  slot: number,
  token: CancellationToken,
  game: Game,
  /** The set to turn on instead of the preset's own. */
  goalSetImage?: string
): Promise<boolean> => {
  const config = PRESET_CONFIGS.find((p) => p.slot === slot);
  if (!config) {
    throw new Error(`No preset config for slot ${slot}`);
  }
  const setImage = goalSetImage ?? config.setImage;
  if (!setImage) {
    throw new Error(`No set image defined for preset ${config.name}`);
  }
  logger.log(`Selecting card set for preset: ${config.name}`);

  // Step 1: Navigate to cards
  const navigated = await codex.toCards(game);
  if (!navigated) {
    throw new Error("Failed to navigate to Cards");
  }

  // Step 2: Click the preset slot
  await pickPreset(config.slot, game, token);
  logger.log(`Picked preset slot ${config.slot}`);

  // Step 3: Open card sets panel (it may already be open by default)
  await openSetsPanel(game, token);
  logger.log("Card sets panel open");

  if ((await game.cards()) !== null) {
    const deps = depsOf(game, token, (level, msg) => logger[level](msg));
    const isOn = await turnSetOnByData(deps, setOfImage(setImage), setImage);
    if (isOn) {
      logger.log(`Card set for ${config.name} is on`);
    }
    return isOn;
  }

  // Step 4: Reset to page 1 with 10 fast clicks on prev
  const prevMatches = await game.look({
    image: "ui/codex/cards/cards_set_prev",
  });
  if (prevMatches.length > 0) {
    const extremeClick = getClickOptionsFromPreset("8x");
    for (let i = 0; i < 10; i++) {
      token.throwIfCancelled();
      await game.click(prevMatches[0]!.point, extremeClick);
    }
  }
  logger.log("Reset to page 1");

  // Step 5: Find the target set (loop up to 6 pages)
  let foundPoint: Point | undefined;
  for (let page = 0; page < 6; page++) {
    token.throwIfCancelled();
    const matches = await game.waitFor(
      { image: setImage, region: CARD_SETS },
      { timeoutMs: PAGE_SHOWS_MS }
    );
    if (matches.length > 0) {
      foundPoint = matches[0]!.point;
      logger.log(
        `Found set on page ${page + 1} at (${foundPoint.x}, ${foundPoint.y})`
      );
      break;
    }
    await game.clickWhenSeen({ image: "ui/codex/cards/cards_set_next" });
  }

  if (!foundPoint) {
    logger.error(`The card set for ${config.name} is on no page`);
    return false;
  }

  // Step 6: Turn it on unless it already is
  const button = { x: foundPoint.x + 40, y: foundPoint.y };
  const { answer, clicks } = await reachState(
    { game, wait: (ms) => delay(ms, token), now: Date.now },
    {
      read: () => readSet(game, button),
      isThere: (state) => state === "active",
      from: "equip",
      click: button,
    }
  );
  if (answer !== "there") {
    logger.error(`Failed to activate the card set for ${config.name}`);
    return false;
  }
  logger.log(clicks === 0 ? "Set already active" : "Activated card set");
  logger.log(`Card set for ${config.name} selected`);
  return true;
};

export default defineScript<[slot: number, goal?: CardGoalId | null]>({
  id: "general.cardPresets.select",
  name: "Card Presets - Select Preset",
  startsOver: always,
  // The Cards screen stays open: the player wants to look at the preset.
  run: async ({ token, game, save, args: [slot, goal = null] }) => {
    const latest = goal === null ? null : save.latest();
    const inventory = latest ? parseCards(latest.save) : null;
    const missing =
      goal !== null && isFarmGoal(goal)
        ? missingFor(goal, measuredFarming())
        : null;
    if (missing !== null) {
      throw new Error(`Cannot pick a card set: ${missing}`);
    }
    const set =
      goal !== null && inventory
        ? (pickFor(goal, inventory, [], measuredFarming())?.set ?? null)
        : null;
    if (!(await selectCardPreset(slot, token, game, set?.image))) {
      throw new Error("The preset's card set is not on");
    }
  },
});
