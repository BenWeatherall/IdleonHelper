/** `mister-brightside-card`: the name presets and logs use. */
export const cardNameOf = (name: string): string =>
  `${name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "")}-card`;

/** The card's picture among the assets, without `.png`. */
export const cardImageOf = (name: string): string =>
  `ui/codex/cards/game/${cardNameOf(name).replaceAll("-", "_")}`;
