import { cardLevel } from "@/shared/cards/card-level";
import { CARD_SETS, CARDS } from "@/shared/cards/catalogue";
import type { CardInventory } from "@/shared/cards/inventory";
import type { RawJson } from "@/types/raw-json";
import { openSave, readArray, readNumber, readRecord } from "./save-values";

/** OptLacc: cards raised to at least 6 and to at least 7, by id. */
const AT_LEAST_6_INDEX = 155;
const AT_LEAST_7_INDEX = 603;
const FIVE_STAR_RIFT = 45;
const EXTRA_SLOTS_INDEX = 63;
/** Spelunk[18]: the level of the Legend talent "Flopping a Full House". */
const LEGEND_TALENTS = 18;
const FULL_HOUSE_INDEX = 21;
const FULL_HOUSE_PERCENT = 15;
const FIRST_SLOTS = 4;
const MOST_SLOTS = 8;

const idsIn = (value: unknown): Set<string> =>
  new Set(typeof value === "string" ? value.split(",") : []);

/** The account's cards, or null when the Save has no card counts. */
export const parseCards = (save: RawJson): CardInventory | null => {
  const root = openSave(save)?.root;
  const counts = readRecord(root?.Cards0);
  if (!root || !counts) {
    return null;
  }
  const options = readArray(root.OptLacc) ?? [];
  const atLeast6 = idsIn(options[AT_LEAST_6_INDEX]);
  const atLeast7 = idsIn(options[AT_LEAST_7_INDEX]);
  const rift = readNumber(readArray(root.Rift)?.[0]) ?? 0;
  const spelunk = readArray(root.Spelunk);
  const lore = readNumber(readArray(spelunk?.[0])?.[2]);
  const fullHouse = readNumber(
    readArray(spelunk?.[LEGEND_TALENTS])?.[FULL_HOUSE_INDEX]
  );
  const starSteps =
    4 + (rift >= FIVE_STAR_RIFT ? 1 : 0) + ((lore ?? 0) >= 1 ? 1 : 0);

  const levels: Record<string, number> = {};
  for (const card of CARDS) {
    const level = Math.max(
      cardLevel(card, readNumber(counts[card.id]) ?? 0, starSteps),
      atLeast6.has(card.id) ? 6 : 0,
      atLeast7.has(card.id) ? 7 : 0
    );
    if (level > 0) {
      levels[card.id] = level;
    }
  }

  const extraSlots = readNumber(
    readArray(root.GemItemsPurchased)?.[EXTRA_SLOTS_INDEX]
  );
  return {
    levels,
    setLevels: CARD_SETS.map(({ page }) => {
      const cards = CARDS.filter((card) => card.page === page);
      const sum = cards.reduce((all, { id }) => all + (levels[id] ?? 0), 0);
      return Math.floor(sum / cards.length);
    }),
    slots:
      extraSlots === null
        ? null
        : Math.min(MOST_SLOTS, FIRST_SLOTS + Math.round(extraSlots)),
    activeFactor: 1 + ((fullHouse ?? 0) * FULL_HOUSE_PERCENT) / 100,
  };
};
