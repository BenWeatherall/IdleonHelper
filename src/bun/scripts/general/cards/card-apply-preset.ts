import {
  type CardPresetConfig,
  PRESET_CONFIGS,
} from "../../../../parsers/card-presets";
import { parseCards } from "../../../../parsers/cards";
import { type CardInfo, cardNamed } from "../../../../shared/cards/catalogue";
import { isFarmGoal, missingFor } from "../../../../shared/cards/farm-goals";
import { givesWords } from "../../../../shared/cards/gives-words";
import {
  type CardGoalId,
  goalLabel,
  pickFor,
} from "../../../../shared/cards/pick-cards";
import type { RunSave } from "../../../save/run-save";
import { logger } from "../../../utils/index";
import { always, defineScript } from "../../define-script";
import { codex } from "../../game-nav/codex";
import { CARD_CATEGORIES } from "./card-categories";
import { navigateToCategory } from "./card-navigation";
import { CARD_LIST, clearPreset, equipCard, pickPreset } from "./card-screen";
import { applyCardsByData, depsOf } from "./cards-by-data";
import { measuredFarming } from "./measured";

const categoryOf = ({ page }: CardInfo): string =>
  CARD_CATEGORIES[page]!.categoryName;

type ApplyArgs = [slot: number, goal?: CardGoalId | null];

/** The cards to equip: picked for the goal, or the preset's fixed ones. */
const cardsFor = (
  { slot, cards = [] }: CardPresetConfig,
  goal: CardGoalId | null,
  save: RunSave
): readonly CardInfo[] => {
  if (goal !== null) {
    const latest = save.latest();
    const inventory = latest ? parseCards(latest.save) : null;
    if (inventory) {
      const picked = pickFor(goal, inventory, cards, measuredFarming());
      if (picked === null) {
        throw new Error(
          `Cannot pick cards for ${goalLabel(goal)}: ${isFarmGoal(goal) ? missingFor(goal, measuredFarming()) : "no cards"}`
        );
      }
      for (const { card, level, gives } of picked.cards) {
        logger.log(`  ${card.name} level ${level}: ${givesWords(gives)}`);
      }
      if (picked.cards.length === 0) {
        throw new Error(`No card you own gives ${goalLabel(goal)}`);
      }
      return picked.cards.map(({ card }) => card);
    }
    logger.log("No cards in the Save: the preset's fixed cards are used");
  }
  if (cards.length === 0) {
    throw new Error(`No cards defined for preset slot ${slot}`);
  }
  return cards.map(cardNamed);
};

export default defineScript<ApplyArgs>({
  id: "general.cardPresets.apply",
  name: "Card Presets - Apply Preset",
  startsOver: always,
  run: async ({ token, game, save, args: [slot, goal = null] }) => {
    const config = PRESET_CONFIGS.find((p) => p.slot === slot);
    if (!config) {
      throw new Error(`No preset config for slot ${slot}`);
    }
    logger.log(`Applying preset: ${config.name} (slot ${config.slot})`);
    const cards = cardsFor(config, goal, save);

    // Step 1: Navigate to cards
    const navigated = await codex.toCards(game);
    if (!navigated) {
      throw new Error("Failed to navigate to Cards");
    }

    if ((await game.cards()) !== null) {
      const missing = await applyCardsByData(
        depsOf(game, token, (level, msg) => logger[level](msg)),
        config.slot,
        cards
      );
      if (missing.length === cards.length) {
        throw new Error(`Preset ${config.name}: no card could be equipped`);
      }
      logger.log(
        `Preset ${config.name}: ${cards.length - missing.length} of ${cards.length} cards are in it${
          missing.length > 0 ? `, missing: ${missing.join(", ")}` : ""
        }`
      );
      return;
    }

    // Step 2: Go to the first card before anything is cleared, so that a list
    // the Script cannot find its way in costs the player no cards
    await navigateToCategory(categoryOf(cards[0]!), game, token);

    // Step 3: Pick the preset slot and clear it
    await pickPreset(config.slot, game, token);
    logger.log(`Picked preset slot ${config.slot}`);
    await clearPreset(config.slot, game, token);
    logger.log("Cleared all card slots");

    // Step 4: For each card, navigate to category, find it, and click twice to equip
    let currentCategoryIndex: number | undefined;
    const equipped: string[] = [];
    for (let i = 0; i < cards.length; i++) {
      token.throwIfCancelled();
      const card = cards[i]!;
      const cardName = card.name;
      const categoryName = categoryOf(card);

      logger.log(
        `Card ${i + 1}/${cards.length}: ${cardName} in ${categoryName}`
      );

      currentCategoryIndex = await navigateToCategory(
        categoryName,
        game,
        token,
        currentCategoryIndex
      );

      // The annotated Frame's path is logged to the Run.
      const matches = await game.waitFor(
        { image: card.image, region: CARD_LIST },
        { debug: true }
      );

      if (matches.length === 0) {
        logger.log("  Not found on screen - skipping");
        continue;
      }

      for (const match of matches) {
        logger.log(
          `  match: (${match.point.x}, ${match.point.y}) similarity=${match.score.toFixed(4)}`
        );
      }

      // Two cards can look alike: the right one is in its own column
      let bestPoint = matches[0]!.point;
      if (matches.length > 1) {
        bestPoint = matches.reduce((best, m) =>
          Math.abs(m.point.x - card.listX) < Math.abs(best.point.x - card.listX)
            ? m
            : best
        ).point;
        logger.log(
          `  ${matches.length} matches - picked (${bestPoint.x}, ${bestPoint.y}) by column x=${card.listX}`
        );
      }

      if (
        await equipCard(bestPoint, config.slot, equipped.length, game, token)
      ) {
        equipped.push(cardName);
        logger.log(`  Equipped ${cardName}`);
      } else {
        logger.error(`  ${cardName} did not go into the preset`);
        // Its details may still cover the presets.
        await pickPreset(config.slot, game, token);
        currentCategoryIndex = undefined;
      }
    }

    if (equipped.length === 0) {
      throw new Error(`Preset ${config.name}: no card could be equipped`);
    }
    const missing = cards
      .map(({ name }) => name)
      .filter((name) => !equipped.includes(name));
    logger.log(
      `Preset ${config.name}: ${equipped.length} of ${cards.length} cards equipped${
        missing.length > 0 ? `, missing: ${missing.join(", ")}` : ""
      }`
    );
  },
});
