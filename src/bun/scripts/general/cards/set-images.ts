/** The sets that have an image, by their place in the game's list of sets. */
const SETS = new Map([
  ["ui/codex/cards/cards_set_easy", 2],
  ["ui/codex/cards/cards_set_smolderin", 7],
  ["ui/codex/cards/cards_set_spirited", 8],
  ["ui/codex/cards/cards_set_bosses", 12],
  ["ui/codex/cards/cards_set_events", 13],
]);

/** The place of the set with this image, counted from 0. */
export const setOfImage = (image: string): number => {
  const set = SETS.get(image);
  if (set === undefined) {
    throw new Error(`No card set is known for ${image}`);
  }
  return set;
};
