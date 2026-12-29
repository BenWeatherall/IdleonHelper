import type { CardGoalId } from "@/shared/cards/pick-cards";

export type CardPresetConfig = {
  slot: number;
  name: string;
  setImage?: string;
  /** Its fixed cards, in the order they are equipped. */
  cards?: readonly string[];
  /** The stat its cards are picked for unless the player chose otherwise. */
  goal?: CardGoalId;
};

export const PRESET_CONFIGS: CardPresetConfig[] = [
  {
    slot: 1,
    name: "AFK",
    setImage: "ui/codex/cards/cards_set_spirited",
    cards: [
      "chaotic-amarok-card",
      "boop-card",
      "demented-spiritlord-card",
      "blighted-chizoar-card",
      "clammie-card",
      "suggma-card",
      "woodlin-spirit-card",
      "sovereign-emperor-card",
    ],
  },
  {
    slot: 2,
    name: "Skilling",
    setImage: "ui/codex/cards/cards_set_easy",
    cards: [
      "chaotic-amarok-card",
      "mama-troll-card",
      "bunny-card",
      "blighted-chizoar-card",
      "river-spirit-card",
      "tremor-wurm-card",
      "stilted-seeker-card",
      "chaotic-troll-card",
    ],
  },
  {
    slot: 3,
    name: "Crystal",
    setImage: "ui/codex/cards/cards_set_bosses",
    cards: [
      "poop-card",
      "mantaray-card",
      "mister-brightside-card",
      "minichief-spirit-card",
      "king-doot-card",
      "emperor-card",
      "coralcave-guardian-card",
      "demon-genie-card",
    ],
  },
  {
    slot: 4,
    name: "DMG",
    setImage: "ui/codex/cards/cards_set_bosses",
    cards: [
      "chaotic-emperor-card",
      "blitzkrieg-troll-card",
      "dr-defecaus-card",
      "sprout-spirit-card",
      "citringe-card",
      "snowman-card",
      "bloodbone-card",
      "doodlefish-card",
    ],
  },
  {
    slot: 5,
    name: "Drop Rate",
    setImage: "ui/codex/cards/cards_set_events",
    goal: "drop-rate",
    // Used only when the Save has no cards: docs/game-data/cards.md.
    cards: [
      "emperor-card",
      "giftmas-blobulyte-card",
      "mr-blueberry-card",
      "mantaray-card",
      "minichief-spirit-card",
      "mister-brightside-card",
      "bop-box-card",
      "crystal-carrot-card",
    ],
  },
  { slot: 6, name: "6" },
  { slot: 7, name: "7" },
];
