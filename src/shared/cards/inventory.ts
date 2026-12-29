/** What an account has of the game's cards. */
export type CardInventory = {
  /** Card level by the card's id; a card that is not here is not collected. */
  readonly levels: Readonly<Record<string, number>>;
  /** Card set level by the set's page. */
  readonly setLevels: readonly number[];
  /** How many cards can be equipped; null when the Save does not say. */
  readonly slots: number | null;
  /** What a Legend talent multiplies the bonus of every equipped card by. */
  readonly activeFactor: number;
};
