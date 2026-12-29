import type { Point } from "../../../game/game";

export type { CardInfo as Card } from "../../../../shared/cards/catalogue";

export type CardCategory = {
  categoryName: string;
  categoryImage: string;
};

export const CARD_CATEGORY_TOP: Point = { x: 410, y: 173 };
export const CARD_CATEGORY_BOTTOM: Point = { x: 410, y: 491 };

/** From the top of the list; a card's `page` in the catalogue is its place. */
export const CARD_CATEGORIES: CardCategory[] = [
  {
    categoryName: "Blunder Hills",
    categoryImage: "ui/codex/cards/cards_blunder_hills",
  },
  {
    categoryName: "Yum-Yum Desert",
    categoryImage: "ui/codex/cards/cards_yum_yum_desert",
  },
  {
    categoryName: "Easy Resources",
    categoryImage: "ui/codex/cards/cards_easy_resources",
  },
  {
    categoryName: "Medium Resources",
    categoryImage: "ui/codex/cards/cards_medium_resources",
  },
  {
    categoryName: "Frostbite Tundra",
    categoryImage: "ui/codex/cards/cards_frostbite_tundra",
  },
  {
    categoryName: "Hard Resources",
    categoryImage: "ui/codex/cards/cards_hard_resources",
  },
  {
    categoryName: "Hyperion Nebula",
    categoryImage: "ui/codex/cards/cards_hyperion_nebula",
  },
  {
    categoryName: "Smolderin' Plateau",
    categoryImage: "ui/codex/cards/cards_smolderin_plateau",
  },
  {
    categoryName: "Spirited Valley",
    categoryImage: "ui/codex/cards/cards_spirited_valley",
  },
  {
    categoryName: "Shimmerfin Deep",
    categoryImage: "ui/codex/cards/cards_shimmerfin_deep",
  },
  {
    categoryName: "Extreme Resources",
    categoryImage: "ui/codex/cards/cards_extreme_resources",
  },
  { categoryName: "Dungeons", categoryImage: "ui/codex/cards/cards_dungeons" },
  {
    categoryName: "Bosses & Nightmares",
    categoryImage: "ui/codex/cards/cards_bosses_and_nightmares",
  },
  { categoryName: "Events", categoryImage: "ui/codex/cards/cards_events" },
];
