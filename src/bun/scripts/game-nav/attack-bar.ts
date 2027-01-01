import type { Game } from "../../game/game";
import { logger } from "../../utils/logger";
import { openByData } from "./open-by-data";

const ATTACKS_ICON = "ui/attacks/attacks";
const ARROW_DOWN = "ui/attacks/attack_arrow_down";
const MAX_ATTEMPTS = 12;

// Opens the attack bar if collapsed, scrolls down through pages until the
// target skill image is visible, then clicks it. Returns true if clicked.
export const findAttackSkill = async (
  skillImage: string,
  game: Game,
  skillName = "skill"
): Promise<boolean> => {
  logger.log(`Looking for ${skillName} on attack bar...`);

  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const visible = await game.look({
      target: { image: skillImage },
      arrowDown: { image: ARROW_DOWN },
      attacks: { image: ATTACKS_ICON },
    });

    const skill = visible.target[0];
    if (skill) {
      await game.click(skill.point);
      return true;
    }
    const arrowDown = visible.arrowDown[0];
    if (arrowDown) {
      await game.click(arrowDown.point);
      continue;
    }
    const attacks = visible.attacks[0];
    if (attacks) {
      logger.log("Attacks bar collapsed, opening...");
      await game.click(attacks.point);
      continue;
    }
    break;
  }

  return false;
};

/** Opens the screen of a skill: by the game's own state (ADR 0200), else by the
 *  images. False when the character does not have the skill there. */
export const openSkill = async (
  screen: "grimoire" | "compass" | "tesseract" | "trap totals",
  skillImage: string,
  game: Game,
  skillName: string
): Promise<boolean> => {
  const trip = await openByData(game, screen);
  return trip === "there" || trip === "barred"
    ? trip === "there"
    : findAttackSkill(skillImage, game, skillName);
};
