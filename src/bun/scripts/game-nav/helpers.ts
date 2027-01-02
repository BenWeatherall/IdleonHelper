import type { Game, Hsv, Matcher, Target } from "../../game/game";
import { logger } from "../../utils/logger";
import type { Destination } from "./location/graph";
import { openByData } from "./open-by-data";

/** Opens a screen; true once it is open. */
export type Navigate = (game: Game) => Promise<boolean>;

const navigate = async (
  confirmation: Target,
  button: Target,
  fallback: Navigate | undefined,
  game: Game,
  screenName: string
): Promise<boolean> => {
  logger.log(`Navigating to ${screenName}...`);

  const initial = await game.look({ confirmation, button });

  if (initial.confirmation.length > 0) {
    logger.log(`${screenName} already opened`);
    return true;
  }

  if (initial.button.length === 0) {
    if (!fallback) {
      logger.error(`${screenName} button not found and no fallback available`);
      return false;
    }

    logger.log(`${screenName} button not found, falling back...`);
    const fallbackResult = await fallback(game);
    if (!fallbackResult) {
      return false;
    }

    const postFallbackCheck = await game.look(confirmation);
    if (postFallbackCheck.length > 0) {
      logger.log(`${screenName} already opened after fallback`);
      return true;
    }
  }

  const clicked = await game.clickWhenSeen(button);
  if (clicked === null) {
    logger.error(`${screenName} button not found, navigation failed`);
    return false;
  }

  const confirmationResult = await game.waitFor(confirmation);
  if (confirmationResult.length > 0) {
    logger.log(`${screenName} opened successfully`);
    return true;
  }

  logger.error(
    `Failed to navigate to ${screenName} - ${confirmation.image} not visible after clicking`
  );
  return false;
};

/**
 * Opens a panel as the game's data leads (ADR 0123), and by the images when it
 * cannot. The images keep the last word: a panel the game has open is waited
 * for and never clicked again, as a second click on its button would close it.
 */
export const openPanel = async (
  panel: Destination,
  confirmationImage: string,
  game: Game,
  byImages: Navigate
): Promise<boolean> => {
  if ((await openByData(game, panel)) !== "there") {
    return byImages(game);
  }
  if ((await game.waitFor({ image: confirmationImage })).length > 0) {
    return true;
  }
  logger.error(
    `The game has ${panel} open, but ${confirmationImage} is not in view`
  );
  return false;
};

export const navigateTo = (
  confirmationImage: string,
  buttonImage: string,
  fallback: Navigate | undefined,
  game: Game,
  screenName = "target screen"
): Promise<boolean> =>
  navigate(
    { image: confirmationImage },
    { image: buttonImage },
    fallback,
    game,
    screenName
  );

export const navigateToHSV = (
  confirmationImage: string,
  buttonImage: string,
  hsvBounds: { hsvLower: Hsv; hsvUpper: Hsv },
  fallback: Navigate | undefined,
  game: Game,
  screenName = "target screen"
): Promise<boolean> => {
  const matcher: Matcher = {
    kind: "hsv",
    lower: hsvBounds.hsvLower,
    upper: hsvBounds.hsvUpper,
  };
  return navigate(
    { image: confirmationImage, matcher },
    { image: buttonImage, matcher },
    fallback,
    game,
    screenName
  );
};
