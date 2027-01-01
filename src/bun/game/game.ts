// The Game: everything a Script can do to the Game window (see CONTEXT.md and
// ADR 0003). Every adapter (live over stdio, replay from a Recording)
// implements this one interface. A Game is bound to
// a Run, so no call takes a cancellation token.

import type { BattleSetup, BattleState } from "@/shared/weekly-battle/rules";
import type { HsvColor } from "../../types/hsv";

export type Hsv = HsvColor;

export type Point = { x: number; y: number };

/** A rectangle in Game window coordinates. */
export type Rect = { x: number; y: number; width: number; height: number };

export type GrayMatcher = { kind: "gray" };
export type HsvMatcher = { kind: "hsv"; lower: Hsv; upper: Hsv };
export type Matcher = GrayMatcher | HsvMatcher;

/**
 * Something to look for on a Frame. `image` is an asset path relative to the
 * assets folder (".png" optional) or an absolute path. `matcher` defaults to
 * gray, `threshold` to the default in game-defaults, `region` to the whole
 * window.
 */
export type Target = {
  image: string;
  matcher?: Matcher;
  region?: Rect;
  threshold?: number;
};

/** Where a Target was found and how closely it matched (0 to 1). */
export type Sighting = { point: Point; score: number };

/** The named multi-Target form: Targets keyed by a caller-chosen name. */
export type Targets = Record<string, Target>;

/** Sightings by the same names as the Targets they answer. */
export type SightingsOf<T extends Targets> = { [K in keyof T]: Sighting[] };

export type LookOptions = {
  /** Save an annotated Frame; its path is logged to the Run. */
  debug?: boolean;
  /**
   * Save the Frame the look answered on as a PNG at this absolute path (record
   * mode, #196). Off by default: no Frame is written.
   */
  saveFrameTo?: string;
};

export type WaitOptions = LookOptions & {
  timeoutMs?: number;
  intervalMs?: number;
};

export type ClickOptions = {
  times?: number;
  interval?: number;
  holdTime?: number;
};

export type ClickWhenSeenOptions = WaitOptions & { click?: ClickOptions };

export type DragOptions = {
  interval?: number;
  stepSize?: number;
  stepDelay?: number;
  holdTime?: number;
  instant?: boolean;
};

export type DragForOptions = {
  stepSize?: number;
  stepDelay?: number;
  holdTime?: number;
};

export type ScrollOptions = { times?: number; interval?: number };

export type KeyOptions = { holdTime?: number };

export type ClassifyRequest = {
  regions: Rect[];
  /** Template images, as Target images. */
  templates: string[];
  matcher: HsvMatcher;
  threshold?: number;
};

/** One entry per requested region, in the same order. */
export type Classification = {
  /** The best template's name (file name without extension), or null. */
  image: string | null;
  score: number;
  nonZeroPixels: number;
  /** The colour-filtered crop saved when `debug` was set, if any. */
  debugPath?: string;
};

/**
 * A digit glyph of a number label: its value and its mask image (an asset
 * path, as a Target image). The image is gray: 255 must be fill, 0 must be
 * dark, anything else is ignored, with a one-pixel margin round the fill box.
 */
export type Glyph = { value: number; image: string };

/** A glyph is accepted at `maxDistance` or less when the next-best is at least `margin` worse. */
export type GlyphAccept = { maxDistance: number; margin: number };

/**
 * How a right-aligned number label is read: a pixel is fill when its V is at
 * least `fillV`; `anchor` is the offset from a position to the right-most
 * glyph's last fill column (x) and first fill row (y); glyphs sit `gap`
 * columns apart. `last` accepts the right-most glyph, `more` each one to its
 * left (a leading 0 is never read), at most `maxGlyphs` in all.
 */
export type LabelRule = {
  glyphs: Glyph[];
  fillV: number;
  anchor: Point;
  gap: number;
  last: GlyphAccept;
  more: GlyphAccept;
  maxGlyphs: number;
};

/**
 * What one Frame is read for at each position (ADR 0008): its number label,
 * the HSV at `sample` (an offset from the position), and the pixels at V >=
 * `brightV` in the region of that size centred on it.
 */
export type ReadSlotsRequest = {
  positions: Point[];
  label: LabelRule;
  sample: Point;
  region: { width: number; height: number; brightV: number };
  /**
   * Wait instead of reading once: poll Frames until a watched position (an
   * index into `positions`) reads differently from `previous`, or
   * `timeoutMs` passes. `compare` "label" (the default): its number, or
   * whether its region has bright pixels; "pixels": which pixels of its
   * region are bright (`mask`), for text that is no Tier label.
   */
  until?: {
    previous: SlotRead[];
    watch: number[];
    timeoutMs: number;
    intervalMs?: number;
    compare?: "label" | "pixels";
  };
};

/**
 * One position's read: the number on its label, null when none was accepted;
 * the right-most glyph place's best and next-best distances and the best
 * glyph's value there (`nearest`, even when rejected); the HSV at the sample
 * point; and the bright pixels in its region.
 */
export type SlotRead = {
  value: number | null;
  best: number;
  nextBest: number;
  nearest: number;
  hsv: Hsv;
  bright: number;
  /** A hash of which pixels of the region are bright; 0 when none (absent in older Recordings). */
  mask?: number;
};

/**
 * Every position's read, in request order; `timedOut` when an `until` ran out
 * unchanged. `frame` is a hash of the whole Frame the read answered on: two
 * reads with the same hash saw byte-identical Frames, which a live game never
 * shows for long (a Frozen Frame). Absent in older Recordings.
 */
export type SlotsRead = {
  slots: SlotRead[];
  timedOut: boolean;
  frame?: string;
};

/** A glyph of a text read: the text it stands for and its mask image (an asset path, as a Target image). */
export type TextGlyph = { text: string; image: string };

/**
 * One line of text read off one Frame (ADR 0041): a pixel is fill when its V
 * is at least `fillV`; every run of columns with a fill pixel in `region`'s
 * rows is one glyph place, matched with its first fill column on the run's
 * first and its top row on `region`'s top. A glyph image is gray like a
 * label glyph's, with a one-pixel margin left and right of its fill.
 */
export type ReadTextRequest = {
  region: Rect;
  glyphs: TextGlyph[];
  fillV: number;
  accept: GlyphAccept;
};

/**
 * One glyph place: its first column and width, the glyph accepted there
 * (`text`, null when none was), the best glyph even when rejected
 * (`nearest`), and the best and next-best distances.
 */
export type TextPlace = {
  x: number;
  width: number;
  text: string | null;
  nearest: string;
  best: number;
  nextBest: number;
};

/**
 * A text read: `text` joins every place's glyph, "?" where none was
 * accepted; `places` lists them left to right. `frame` as in `SlotsRead`.
 */
export type TextRead = { text: string; places: TextPlace[]; frame?: string };

/** Many regions of one Frame, each read as `readText` reads its one. */
export type ReadTextsRequest = Omit<ReadTextRequest, "region"> & {
  regions: Rect[];
};

/** The text of each region, in request order, all off the Frame with this
 *  hash (as in `SlotsRead`). */
export type TextsRead = { texts: string[]; frame?: string };

export type SnapshotOptions = { matcher?: Matcher };

export type Snapshot = { path: string };

/**
 * A screen of the game, as the game's own state names it (ADR 0079). "none" is
 * a map with no menu over it. How sure each one is: docs/game-data/open-screen.md.
 */
export type OpenScreen =
  | {
      name:
        | "none"
        | "items"
        | "map"
        | "players"
        | "game menu"
        | "attacks"
        | "storage"
        | "alchemy"
        | "cards"
        | "afkInfo"
        | "traps"
        | "trap drone"
        | "trap totals"
        | "farming"
        | "summoning"
        | "weekly battle"
        | "emperor"
        | "grimoire"
        | "compass"
        | "tesseract"
        | "research"
        | "minehead"
        | "sushi station";
    }
  | { name: "codex"; isQuickRef: boolean; isCards?: true }
  | { name: "construction"; tab: "buildings" | "cogs" };

/** A button of the menu over the paper stack in the World 7 town. */
export type TownMenuButton = {
  /** Its middle; outside the Frame when the camera is elsewhere. */
  at: Point;
  /** Fully drawn. The game draws it only with the mouse near it. */
  isGrown: boolean;
  /** Only to be trusted once it is grown. */
  isUnlocked: boolean;
};

/** Where the character is and what it could do next, by the game's own state
 *  (ADR 0123). Points are on the Frame. */
export type LiveWhereabouts = {
  /** The character in play, by its `<char>` index in the Save; null or not
   *  there when the game does not tell. */
  character?: number | null;
  map: number;
  /** As `openScreen` answers it. */
  screen: OpenScreen | null;
  /** False between two maps, and while the game holds the character still. */
  isSettled: boolean;
  /** Between two maps. */
  isChangingMap: boolean;
  /** False while the game's page has no focus: it drops every key then, until
   *  a click gives it the focus (docs/game-input.md). */
  takesKeys: boolean;
  teleport: {
    left: number;
    /** Companion 30: 1 makes every teleport free, 1.5 needs one but keeps it. */
    companion: number;
    /** From one town to another is free. */
    townsFree: boolean;
    freeMaps: number[];
    /** The character holds the relic that a teleport destroys, which kills it. */
    isDeadly: boolean;
  };
  /** The Sushi Station's button in the World 7 town; null on another map. */
  stationButton: TownMenuButton | null;
  /** Mr. Minehead's, beside it. */
  mineheadButton: TownMenuButton | null;
  /** The desk in the World 7 town, which opens Research at one click from
   *  anywhere in view; null on another map. */
  desk: { at: Point } | null;
  /** The Emperor's banner in front of his castle; null on another map. The
   *  character walks there by itself, and it opens when it arrives. */
  banner: { at: Point; isHeading: boolean } | null;
  /** The trap drone in the upper part of the World 3 town; null on another map.
   *  The character walks there by itself, and its panel opens then. */
  drone: {
    /** The middle of what is in the window of it; else outside the Frame. */
    at: Point;
    isHeading: boolean;
    /** The account has built the Trapper Drone. */
    isBuilt: boolean;
    /** The rope up to its floor: a click sends the character up it, from every
     *  floor below. */
    rope: { at: Point; takesClick: boolean };
  } | null;
  /** The attack bar of the character in play; null when it cannot be told. */
  attackBar: {
    /** The page it shows, from 0. */
    page: number;
    /** The skill in each slot of each page, by the game's own number; null for
     *  an empty slot. */
    pages: (number | null)[][];
  } | null;
  /** The farm in the World 6 town, which opens Farming; null on another map. */
  farm: {
    /** The middle of what takes the click; outside the Frame when the camera
     *  is elsewhere. */
    at: Point;
    /** The character is on its way there, and Farming opens when it arrives. */
    isHeading: boolean;
  } | null;
  /** The Summoning table in the World 6 town, which opens at one click from
   *  anywhere in view; null on another map. */
  summoningTable: {
    /** The middle of what takes the click; outside the Frame when the camera
     *  is elsewhere. */
    at: Point;
    /** The rope between the farm's platform and the floor with the table. A
     *  click on it from above sends the character down. */
    rope: {
      at: Point;
      /** Enough of it is above the bottom bar to be clicked. */
      takesClick: boolean;
    };
  } | null;
  /** The weekly boss in the World 2 town, which opens the Weekly Battle at one
   *  click from anywhere in view; null on another map. */
  weeklyBoss: {
    /** The middle of what takes the click; outside the Frame when the camera
     *  is elsewhere. */
    at: Point;
  } | null;
  /** Legumulyte on his ledge in the Troll Broodnest, who takes the crops for a
   *  ticket; null on another map. */
  trader: {
    /** Where a click sends the character to him; outside the Frame when the
     *  camera is elsewhere. */
    at: Point;
    /** The character stands where a ticket it drops is his. */
    isBy: boolean;
    /** The character is on its way to a ledge. */
    isHeading: boolean;
    /** How far it stands from there along the map, in pixels. */
    away: number;
    /** Where a click sends the character nearer to him; not there while his
     *  ledge takes a click itself, or nothing nearer is in the window. */
    nearer?: Point;
  } | null;
  /** The buttons of the Codex' Quick Ref tab that the game takes a click on,
   *  by its own numbers; null while that tab is not drawn. */
  quickRef: number[] | null;
  /** AUTO, as the game has it. */
  auto: "on" | "off" | null;
  /** The middle of each button of the bottom bar, where the game draws it; null
   *  for one that is not drawn. Something may still lie over it. */
  bar: Record<BarButton, Point | null>;
};

export type BarButton =
  | "attacks"
  | "auto"
  | "items"
  | "codex"
  | "map"
  | "players";

/** A button on a Frame, by the edges the game itself tests a click against. */
export type Box = { left: number; right: number; top: number; bottom: number };

export type UpgradeSkill = "grimoire" | "tesseract";

/** The upgrade list of a class skill, by the game's own state (ADR 0123). */
export type LiveUpgrades = {
  isOpen: boolean;
  /** The upgrade in the first of the eight rows, counted from 0. */
  topRow: number;
  levels: number[];
  /** The highest level of each. */
  most: number[];
  /** The UPGRADE button of each row in view. */
  rows: Box[];
  /** Where a click on the scrollbar brings each upgrade into the first row. */
  tops: Point[];
};

/** The Emperor of World 6, by the game's own state (ADR 0123). */
export type LiveEmperor = {
  /** In front of his castle, with his banner open or not; or in the fight. */
  place: "castle" | "banner" | "fight" | "elsewhere";
  /** The Showdown is one more. A kill adds one, RESET takes one off. */
  kills: number;
  /** Left now, the days saved up included. */
  tries: number;
  /** His health left, in the fight only; null when it is not told. */
  hp: number | null;
  /** In the map's own pixels. */
  player: Point;
};

/** The Farming plots, by the game's own state (ADR 0123). */
export type LiveFarming = {
  /** The screen is open and takes clicks on the plots. */
  isOpen: boolean;
  /** What a click on a grown plot does: a tool of the bag may dig it up, and
   *  over the crop info a second click locks it. */
  clickDoes: "harvest" | "use a tool" | "lock";
  /** From the bottom left on, nine to a row; empty ones are here too. */
  plots: {
    isMedal: boolean;
    /** Grown, so a click harvests it. */
    isRipe: boolean;
    /** The overgrowth: 1, 2, 4 and so on. */
    multiplier: number;
    /** Grown since it was ripe; back to 0 at the harvest. */
    extraGrowth: number;
    /** In a Frame. */
    point: Point;
  }[];
  /** How many kinds of crop are in stock. A trade takes them all. */
  cropKinds: number;
  /** Magic Beans, which a trade gives. */
  beans: number;
};

/** Summoning, by the game's own state (ADR 0123). */
export type LiveSummoning = {
  /** The panel to choose an opponent on, or the board; null when neither is
   *  open and drawn. */
  screen: "opponents" | "board" | null;
  /** The chosen opponent by the game's own number; null for none. */
  opponent: number | null;
  /** Endless is the chosen opponent. */
  isEndless: boolean;
  hasEndless: boolean;
  /** Endless wins so far. */
  endlessWins: number;
  /** Matches that can be begun; a win gives its one back. Null where a match
   *  takes none. */
  tries: number | null;
  /**
   * How far the match on the board is. "ready": it can be begun. "won": the
   * chest comes. "chest": each click opens it further. "opening": it opens by
   * itself, and other steps between two states. "done": a click goes back.
   */
  phase: "ready" | "fight" | "lost" | "won" | "chest" | "opening" | "done";
  /** Health points left. */
  health: { mine: number; theirs: number };
  /** Where a click on the board places units, from the top to the bottom, in a
   *  Frame. */
  rows: { top: number; bottom: number };
};

/** The Weekly Battle of World 2, by the game's own state (ADR 0123). */
export type LiveWeeklyBattle = {
  isOpen: boolean;
  /** False while the panel or its shop slides: the game takes no click then. */
  takesClicks: boolean;
  characters: number;
  /** Whose turn it is, counted from 0; as many as there are characters when
   *  the battle is over. */
  turn: number;
  isOver: boolean;
  /** No pick was made yet. */
  isNew: boolean;
  /** Only the character whose turn it is may pick now, and another is in
   *  play. */
  needsCharacter: boolean;
  /** The three choices from the top; none when the battle is over. */
  choices: {
    kind: "attack" | "buff" | "misc";
    /** An earlier choice shut this kind for the turn. */
    isBlocked: boolean;
    /** The middle of its SELECT button on the Frame. */
    at: Point;
  }[];
  /** The button that passes a turn on. Only there when all three choices are
   *  blocked. */
  skipAt: Point;
  /** The reset of a battle that is over, one a day. */
  reset: { isUsed: boolean; at: Point };
  /** Difficulties beaten in this battle, the skulls. */
  beaten: number;
  trophies: number;
  /** This week's boss. */
  boss: string | null;
  /** The whole battle for the planner; null when it cannot be read whole. */
  rules: { setup: BattleSetup; state: BattleState } | null;
  /** Changes with every pick, skip and reset. */
  marks: string;
};

/** Research, by the game's own state (ADR 0123). */
export type LiveResearch = {
  /** The screen is open and drawn. */
  isOpen: boolean;
  /** What the left side shows; null while it is not open, or between two. */
  mode: "grid" | "shapes" | "notes" | null;
  /** The selected Grid square; null for none. */
  square: number | null;
  /** The selected Grid shape; null for none. */
  shape: number | null;
  /** The mouse holds a Lens or a Grid shape. */
  isHolding: boolean;
  /** Squares a Grid shape left that the game offers to every shape once more. */
  offeredAgain: number[];
  /** The character's Research level, and its EXP towards the next. */
  level: number;
  exp: number;
  /** Rolls in a row that missed. */
  misses: number;
  /** Observation rolls left today. */
  rollsLeft: number;
  /** The game's own `Research`, which is what the Save's key has. */
  research: unknown[];
  /** The sparkles on this map. The panel shows while the mouse is on them. */
  sparkles: { observation: number; isPanelShown: boolean }[];
  /** The middle of the desk in the World 7 town, which opens the screen at one
   *  click; outside the Frame when the camera is elsewhere, null on another
   *  map. */
  desk: Point | null;
};

/** The Sushi Station, by the game's own state (ADR 0123). What it holds is known
 *  while it is closed too. */
export type LiveSushi = {
  /** The screen is open and drawn. */
  isOpen: boolean;
  /** Null while it is not open. */
  tab: "sushi" | "upgrade" | "bonus" | null;
  /** MOVE mode: a drag moves Slots, not sushi. */
  isMoveOn: boolean;
  /** The mouse holds a sushi or a Slot. */
  isHolding: boolean;
  isTierVisionOn: boolean;
  /** A click on UPGRADE would place a doubler. */
  isDoublerOn: boolean;
  /** The first row the shop shows; null on another tab. */
  topRow: number | null;
  /** The character's Research level, which opens the shop's rows. */
  research: number;
  /** The game's own `Sushi`, which is what the Save's key has. */
  sushi: number[][];
};

/** The AFK info, by the game's own state (ADR 0123). What the character does
 *  is known while it is closed too. */
export type LiveAfkInfo = {
  isOpen: boolean;
  /** The game's word: "FIGHTING", "MINING" and so on. */
  activity: string | null;
  /** The monster, rock or tree. */
  target: string | null;
  /** Null while it is closed or still works them out. */
  numbers: {
    /** In %, as shown. */
    gains: number;
    /** Null when the game gives no multikill. */
    multikill: {
      percent: number;
      tier: number;
      damage: number;
      tierStart: number;
      nextTier: number;
      /** What makes up the percent, base + tier * per tier, as squeezed in
       *  World 7; null when the game's last ones are not of this percent. */
      parts: { base: number; perTier: number } | null;
    } | null;
  } | null;
};

/** One card of the list on the Cards screen, and where a click on it goes when
 *  the list has it in view. */
export type LiveCard = { id: string; isOwned: boolean; at: Point };

/** The Cards screen, by the game's own state (ADR 0123). Presets and slots are
 *  counted from 1 and 0, pages of sets from 0. */
export type LiveCards = {
  isOpen: boolean;
  presets: { on: number; count: number };
  /** The slots of the preset that is on; null for an empty one. */
  equipped: (string | null)[];
  /** The presets and the equipped cards show, and not a card's details. */
  hasOverview: boolean;
  /** The card whose details show; `isHeld` when a click chose it, and the next
   *  click on it equips it or takes it out. Else the mouse is over it. */
  chosen: string | null;
  isHeld: boolean;
  /** In the order of the list. */
  cards: LiveCard[];
  /** The panel left of the list. */
  panel: "closed" | "sets" | "filters" | "moving";
  setsPage: number;
  /** The game's text of the set that is on. */
  setOn: string | null;
  /** 0 for a set that cannot be turned on. */
  sets: { bonus: string; level: number }[];
};

/** Alchemy, by the game's own state (ADR 0123). */
export type LiveAlchemy = {
  isOpen: boolean;
  tab: "brewing" | "liquid" | "vials" | "sigils" | null;
  /** The Brewing tab. A click on it also closes any panel. */
  brewingAt: Point;
  /** Power, Quicc, High-IQ and Kazam. */
  cauldrons: {
    /** Counted from 0. */
    page: number;
    canGoUp: boolean;
    upAt: Point;
    downAt: Point;
    /** All bubbles in the game's own order. */
    bubbles: {
      /** By the game, such as ROID_RAGIN. */
      name: string;
      /** 0: not unlocked yet. */
      level: number;
      page: number;
      /** Where a click takes it while its page is in view. */
      at: Point;
    }[];
  }[];
  /** Some panel is open, which can lie over the bubbles. */
  hasPanel: boolean;
  /** The bubble whose panel is drawn; its UPGRADE takes clicks. */
  chosen: { cauldron: number; index: number; upgradeAt: Point } | null;
};

/** An item slot, by the game's own name for the item; "Blank" is empty. */
export type ItemSlot = {
  item: string;
  count: number;
  /** Not to be used: not owned yet, or locked by the player. */
  isLocked: boolean;
};

/** The bag and Storage, by the game's own state (ADR 0123). Pages and slots
 *  are counted from 0, slots over all pages; bags.ts has their places. */
export type LiveBags = {
  /** The bag alone, which can drop an item on the map. */
  isBagOpen: boolean;
  /** Storage, with the bag beside it. */
  isStorageOpen: boolean;
  /** The game moves no items: the player locked them. */
  isLocked: boolean;
  bag: { page: number; pages: number; slots: ItemSlot[] };
  storage: {
    page: number;
    pages: number;
    /** Small slots, so more are in view. */
    isSmall: boolean;
    /** A click on a stack asks how many to take. */
    asksHowMany: boolean;
    /** The panel with the switches is out. */
    hasSwitches: boolean;
    slots: ItemSlot[];
  };
  /** What this character carries and what is stored; the box asks how many. */
  coins: {
    carried: number;
    stored: number;
    box: "deposit" | "withdraw" | null;
  };
  /** The box that asks how many to take, and the slot it is for. */
  split: { slot: number; amount: number } | null;
};

/** A boss fight of worlds 1 to 5, by the game's own state (ADR 0123). */
export type LiveBoss =
  /** Not at a boss; or in the room of King Doot or the Emperor, which work in
   *  another way. */
  | { place: "none" | "other room" }
  /** The panel at the boss's door is open; the button is ENTER. */
  | { place: "door"; keys: number; cost: number; button: Box }
  | {
      place: "room";
      keys: number;
      /** What one more fight costs. */
      cost: number;
      hp: number;
      isDead: boolean;
      /** Repeat has come up and takes a click. */
      canRepeat: boolean;
      button: Box;
    };

export type LiveCompassNode = {
  level: number;
  /** The highest level. */
  most: number;
  isUnlocked: boolean;
  /** Its middle; far outside the window when the map lies elsewhere. */
  at: Point;
};

/** The Compass, by the game's own state (ADR 0123). */
export type LiveCompass = {
  isOpen: boolean;
  /** A press or a drag on the map is under way. */
  isHeld: boolean;
  /** 1 is the closest. */
  zoom: number;
  /** The upgrade whose panel is open. */
  selected: number | null;
  nodes: LiveCompassNode[];
  /** UPGRADE on the open panel; null without one, or when not known. */
  upgradeButton: Box | null;
};

/** The traps and their panels, by the game's own state (ADR 0123). */
export type LiveTraps = {
  /** The drone's panel, the trap boxes with their times, or Eagle Eye. */
  panel: "none" | "drone" | "boxes" | "eagle eye" | "other";
  /** The critter chosen on the drone's panel, counted from 0. */
  critter: number | null;
  /** How many critters can be chosen. */
  unlocked: number;
  /** The character the drone's panel is on, counted from 0. */
  character: number;
  /** The kind of trap box, counted from 0, and the last the character in play
   *  can turn to. */
  page: number;
  lastPage: number;
  /** The times of this kind of box. */
  seconds: number[];
  /** Eagle Eye deletes: its button for all traps is then Trash All, at the
   *  very place of Collect All. */
  isDeleting: boolean;
  /** For each character, how many traps it has. */
  placed: number[];
  /** Traps of all characters that can be collected. */
  ready: number;
  /** Those of the open panel. */
  buttons: {
    back?: Box;
    next?: Box;
    place?: Box;
    delete?: Box;
    /** Collect All or Trash All, see `isDeleting`. */
    all?: Box;
    critters: Box[];
    timers: Box[];
  };
};

export type Game = {
  /** Look once at the current Frame, no waiting. */
  look(target: Target, options?: LookOptions): Promise<Sighting[]>;
  look<T extends Targets>(
    targets: T,
    options?: LookOptions
  ): Promise<SightingsOf<T>>;
  /** Look until any Target has a Sighting or the timeout passes. */
  waitFor(target: Target, options?: WaitOptions): Promise<Sighting[]>;
  waitFor<T extends Targets>(
    targets: T,
    options?: WaitOptions
  ): Promise<SightingsOf<T>>;
  classify(
    request: ClassifyRequest,
    options?: LookOptions
  ): Promise<Classification[]>;
  /** Read number labels, a sample colour and bright pixels at positions of one Frame. */
  readSlots(
    request: ReadSlotsRequest,
    options?: LookOptions
  ): Promise<SlotsRead>;
  /** Read one line of text in a region of one Frame (ADR 0041). */
  readText(request: ReadTextRequest, options?: LookOptions): Promise<TextRead>;
  /** Read many regions of one Frame, one line of text in each (ADR 0081). */
  readTexts(
    request: ReadTextsRequest,
    options?: LookOptions
  ): Promise<TextsRead>;
  /**
   * Returns when the click is sent, not when it landed: a stalled game can
   * show it late or lose it. Read the result (docs/game-input.md).
   */
  click(point: Point, options?: ClickOptions): Promise<void>;
  clickAll(
    points: Point[],
    options?: Omit<ClickOptions, "times">
  ): Promise<void>;
  /** Wait for the Target, then click its first Sighting. */
  clickWhenSeen(
    target: Target,
    options?: ClickWhenSeenOptions
  ): Promise<Sighting | null>;
  /**
   * Returns when the drag is sent, not when it landed: the game loses drags
   * when it stalls. Read the result and send again what did not land
   * (docs/game-input.md, ADR 0070).
   */
  drag(start: Point, end: Point, options?: DragOptions): Promise<void>;
  /** Drag back and forth between two points for a duration. */
  dragFor(
    start: Point,
    end: Point,
    durationMs: number,
    options?: DragForOptions
  ): Promise<void>;
  scroll(point: Point, delta: number, options?: ScrollOptions): Promise<void>;
  /**
   * Put the mouse over a point; no button is pressed or released. The game
   * goes by the move before the last one (seen live, #411): send one to a
   * point a pixel beside it first, or the panel there opens only by chance.
   * The same point twice does not count. Without a click before it a move is
   * mostly ignored: docs/game-input.md.
   */
  hover(point: Point): Promise<void>;
  /** Press a key by its virtual-key code. */
  key(key: number, options?: KeyOptions): Promise<void>;
  /** Take a Frame of the Game window, optionally colour-filtered. */
  snapshot(options?: SnapshotOptions): Promise<Snapshot>;
  /**
   * Whether the Windows session is locked or its RDP client disconnected. For
   * the log: Frames come from PrintWindow and stay fresh either way, so it
   * does not end a Cycle (ADR 0016). Cheap: no Frame is taken.
   */
  sessionLocked(): Promise<boolean>;
  /**
   * Which screen the game says is open; null when that cannot be told, always
   * so without the game's debug port: go by the picture then (ADR 0079). It
   * says nothing of what is drawn already or lies over the screen, so look
   * before you click on something there. No Frame is taken.
   */
  openScreen(): Promise<OpenScreen | null>;
  /**
   * Where the character is; null when that cannot be told, always so without
   * the game's debug port (ADR 0123). No Frame is taken.
   */
  whereabouts(): Promise<LiveWhereabouts | null>;
  /** The traps and their panels; null as `whereabouts`. */
  traps(): Promise<LiveTraps | null>;
  /** The Emperor; null as `whereabouts`, and while a map loads. */
  emperor(): Promise<LiveEmperor | null>;
  /** The Farming plots; null as `whereabouts`, or while a map loads. */
  farming(): Promise<LiveFarming | null>;
  /** Summoning; null as `whereabouts`. */
  summoning(): Promise<LiveSummoning | null>;
  /** The AFK info; null as `whereabouts`. */
  afkInfo(): Promise<LiveAfkInfo | null>;
  /** Research; null as `whereabouts`. */
  research(): Promise<LiveResearch | null>;
  /** The Sushi Station; null as `whereabouts`. */
  sushi(): Promise<LiveSushi | null>;
  /** The Cards screen; null as `whereabouts`. */
  cards(): Promise<LiveCards | null>;
  /** Alchemy; null as `whereabouts`. */
  alchemy(): Promise<LiveAlchemy | null>;
  /** The Weekly Battle; null as `whereabouts`. */
  weeklyBattle(): Promise<LiveWeeklyBattle | null>;
  /** The bag and Storage; null as `whereabouts`. */
  bags(): Promise<LiveBags | null>;
  /** The boss fight; null as `whereabouts`, or while a map loads. */
  boss(): Promise<LiveBoss | null>;
  /** The Compass and its upgrades; null as `whereabouts`. */
  compass(): Promise<LiveCompass | null>;
  /** The upgrade list of a class skill; null as `whereabouts`. */
  upgrades(skill: UpgradeSkill): Promise<LiveUpgrades | null>;
};

/** Tells the single-Target form from the named multi-Target form. */
export const isTarget = (value: Target | Targets): value is Target =>
  typeof (value as Target).image === "string";

/** The name a single Target goes by in the named form. */
export const SINGLE_TARGET = "target";

/**
 * Answers either Target form from one per-name function: a single Target is
 * handled as the name `target` and answered unwrapped, named Targets are
 * answered by the same names.
 */
export const perTarget = <R>(
  target: Target | Targets,
  answer: (target: Target, name: string) => R
): R | Record<string, R> =>
  isTarget(target)
    ? answer(target, SINGLE_TARGET)
    : Object.fromEntries(
        Object.entries(target).map(([name, t]) => [name, answer(t, name)])
      );

/** Both Target forms as named Targets; a single Target is named `target`. */
export const namedTargets = (target: Target | Targets): Targets =>
  isTarget(target) ? { [SINGLE_TARGET]: target } : target;
