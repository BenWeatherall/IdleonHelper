import type { Game, HsvMatcher, Point, Rect } from "../../../game/game";
import { getClickOptionsFromPreset } from "../../../game/game-defaults";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/logger";
import { depsOf, openSetsByData, pickPresetByData } from "./cards-by-data";

/** The scrolling list of cards. The sets panel left of it has the same names. */
export const CARD_LIST: Rect = { x: 398, y: 157, width: 258, height: 350 };
/** The rows of the sets panel, with their card icons and buttons. */
export const CARD_SETS: Rect = { x: 80, y: 340, width: 290, height: 165 };

const QUESTS_TAB: Point = { x: 438, y: 133 };
const CARDS_TAB: Point = { x: 671, y: 133 };

const CARD_SLOTS: Point[] = [363, 453].flatMap((y) =>
  [702, 770, 838, 906].map((x) => ({ x, y }))
);
const SLOT_REGIONS: Rect[] = CARD_SLOTS.map(({ x, y }) => ({
  x: x - 20,
  y: y - 25,
  width: 40,
  height: 45,
}));

const presetPoint = (slot: number): Point => ({
  x: 696 + (slot - 1) * 36,
  y: 267,
});

/** The picked preset's icon and an equipped card have such pixels, a dimmed
 *  icon and an empty slot have none. */
const BRIGHT: HsvMatcher = {
  kind: "hsv",
  lower: { h: 0, s: 0, v: 170 },
  upper: { h: 179, s: 255, v: 255 },
};
/** Seen live: 137 or more when bright even at V 200, and 0 when not. */
const MIN_BRIGHT_PIXELS = 50;

const logTo = (level: "info" | "warn" | "error", msg: string) =>
  logger[level](msg);

const SHOWS_MS = 1500;
const INTERVAL_MS = 50;
const MAX_TRIES = 3;

/** Presets on the screen, the locked ones included. */
const PRESETS = 7;

/** What the right side shows: the presets and equipped cards, or one card. */
type Overview = { isPicked: boolean; equipped: Point[] };

const isBright = (read?: { nonZeroPixels: number }): boolean =>
  read !== undefined && read.nonZeroPixels >= MIN_BRIGHT_PIXELS;

const iconRegion = (slot: number): Rect => {
  const { x, y } = presetPoint(slot);
  return { x: x - 9, y: y - 11, width: 18, height: 22 };
};

const aroundIcon = (slot: number): Rect => {
  const { x, y } = presetPoint(slot);
  return { x: x - 20, y: y - 22, width: 40, height: 44 };
};

/** Null while a card's details cover the presets and the equipped cards. */
const readOverview = async (
  game: Game,
  slot: number
): Promise<Overview | null> => {
  const presets = await game.look({
    image: `ui/codex/cards/card_preset_${slot}`,
  });
  if (presets.length === 0) {
    return null;
  }
  const [icon, ...slots] = await game.classify({
    regions: [iconRegion(slot), ...SLOT_REGIONS],
    templates: [],
    matcher: BRIGHT,
  });
  return {
    isPicked: isBright(icon),
    equipped: CARD_SLOTS.filter((_, i) => isBright(slots[i])),
  };
};

/**
 * The preset that is on, and the others the player has: a locked one has a
 * lock for an icon. Null when none reads as on.
 */
export const readPresets = async (
  game: Game
): Promise<{ picked: number; others: number[] } | null> => {
  const cards = await game.cards();
  if (cards !== null) {
    const { on, count } = cards.presets;
    const slots = Array.from({ length: count }, (_, i) => i + 1);
    return cards.isOpen
      ? { picked: on, others: slots.filter((slot) => slot !== on) }
      : null;
  }
  const all = Array.from({ length: PRESETS }, (_, i) => i + 1);
  const seen = await game.look(
    Object.fromEntries(
      all.map((slot) => [
        String(slot),
        {
          image: `ui/codex/cards/card_preset_${slot}`,
          region: aroundIcon(slot),
        },
      ])
    )
  );
  const slots = all.filter((slot) => (seen[String(slot)] ?? []).length > 0);
  if (slots.length === 0) {
    return null;
  }
  const icons = await game.classify({
    regions: slots.map(iconRegion),
    templates: [],
    matcher: BRIGHT,
  });
  const picked = slots.filter((_, i) => isBright(icons[i]));
  return picked.length === 1
    ? { picked: picked[0]!, others: slots.filter((s) => s !== picked[0]) }
    : null;
};

/** Reads until `isDone` or the time is over; answers the last read. */
const readUntil = async (
  game: Game,
  token: CancellationToken,
  slot: number,
  isDone: (overview: Overview | null) => boolean
): Promise<Overview | null> => {
  const deadline = Date.now() + SHOWS_MS;
  for (;;) {
    token.throwIfCancelled();
    // Asked before the read, so the last read is never an early one.
    const isLast = Date.now() >= deadline;
    const overview = await readOverview(game, slot);
    if (isDone(overview) || isLast) {
      return overview;
    }
    await delay(INTERVAL_MS, token);
  }
};

/**
 * Picks a preset and reads that it is highlighted, so that nothing is ever
 * cleared from another one. A card's details can cover the presets; going to
 * another tab and back closes them, the Cards tab alone does not always.
 */
export const pickPreset = async (
  slot: number,
  game: Game,
  token: CancellationToken
): Promise<void> => {
  if ((await game.cards()) !== null) {
    await pickPresetByData(depsOf(game, token, logTo), slot);
    return;
  }
  let overview = await readUntil(game, token, slot, (o) => o !== null);
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    if (overview?.isPicked) {
      return;
    }
    if (overview === null) {
      await game.click(QUESTS_TAB);
      await delay(INTERVAL_MS * 4, token);
      await game.click(CARDS_TAB);
      overview = await readUntil(game, token, slot, (o) => o !== null);
      if (overview === null || overview.isPicked) {
        continue;
      }
    }
    await game.click(presetPoint(slot));
    overview = await readUntil(game, token, slot, (o) => o?.isPicked === true);
  }
  if (!overview?.isPicked) {
    throw new Error(`Failed to pick preset slot ${slot}`);
  }
};

/** Opens the panel left of the list, with the cards' totals and the sets; it
 *  may already be open. */
export const openSetsPanel = async (
  game: Game,
  token: CancellationToken
): Promise<void> => {
  if ((await game.cards()) !== null) {
    await openSetsByData(depsOf(game, token, logTo));
    return;
  }
  const alreadyOpen = await game.look({
    image: "ui/codex/cards/card_set_equip",
  });
  if (alreadyOpen.length > 0) {
    return;
  }
  const setsClicked = await game.clickWhenSeen({
    image: "ui/codex/cards/card_sets",
  });
  if (setsClicked === null) {
    throw new Error("Failed to click card sets tab");
  }
  const setsOpen = await game.waitFor({
    image: "ui/codex/cards/card_set_equip",
  });
  if (setsOpen.length === 0) {
    throw new Error("Card sets panel did not open");
  }
};

/** Takes every card out of the picked preset and reads that it is empty. */
export const clearPreset = async (
  slot: number,
  game: Game,
  token: CancellationToken
): Promise<void> => {
  const fastClick = getClickOptionsFromPreset("2x");
  let overview = await readOverview(game, slot);
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    // Never click blind: a card's details have a button next to a slot that
    // uses up a cardifier.
    if (!overview?.isPicked || overview.equipped.length === 0) {
      break;
    }
    for (const point of overview.equipped) {
      token.throwIfCancelled();
      await game.click(point, fastClick);
    }
    overview = await readUntil(
      game,
      token,
      slot,
      (o) => o?.equipped.length === 0
    );
  }
  if (!overview?.isPicked || overview.equipped.length > 0) {
    throw new Error(`Failed to clear preset slot ${slot}`);
  }
};

/**
 * Equips the card at a point of the list: the first click shows its details,
 * the second one equips it and brings the equipped cards back. Answers
 * whether `equippedBefore` went up by one.
 */
export const equipCard = async (
  point: Point,
  slot: number,
  equippedBefore: number,
  game: Game,
  token: CancellationToken
): Promise<boolean> => {
  // Two clicks do it; each lost one costs one more.
  for (let clicks = 0; clicks < 2 * MAX_TRIES; clicks++) {
    const before = await readOverview(game, slot);
    await game.click(point);
    const after = await readUntil(
      game,
      token,
      slot,
      (o) => (o === null) !== (before === null)
    );
    if (after !== null) {
      const equipped = await readUntil(
        game,
        token,
        slot,
        (o) => o === null || o.equipped.length > equippedBefore
      );
      if (equipped !== null && equipped.equipped.length > equippedBefore) {
        return true;
      }
    }
  }
  return false;
};
