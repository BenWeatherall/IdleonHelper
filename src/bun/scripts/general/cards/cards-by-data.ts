// The Cards screen by the game's own state (ADR 0123). Each step reads the game
// first, is sent again only while the read shows no change, and does nothing
// where the game would take the click for something else.

import type { CardInfo } from "../../../../shared/cards/catalogue";
import {
  BESIDE_LIST,
  CARDS_TAB_AT,
  FILTERS_OUT_TAB,
  LIST_DRAG,
  LIST_VIEW,
  NEXT_SETS,
  pageOfSet,
  presetAt,
  PREVIOUS_SETS,
  QUESTS_TAB,
  setButtonAt,
  SETS_TAB,
  slotAt,
} from "../../../game/cards";
import type { Game, LiveCards, Point, Target } from "../../../game/game";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { sendUntil } from "../../_shared/send-until";

const PATH = "ui/codex/cards";
/** An image is at a place when seen this near: less than half a card's row. */
const REACH = 20;
/** The most drags for one card; the whole list takes seven. */
const MOST_DRAGS = 20;
/** The first click shows the card and the second equips it; the rest are for
 *  lost ones. */
const MOST_CLICKS = 6;

export type CardsDeps = {
  game: Pick<Game, "cards" | "click" | "drag" | "hover" | "waitFor">;
  log: (level: "info" | "warn" | "error", msg: string) => void;
  /** Throws when the Run is cancelled. */
  wait: (ms: number) => Promise<void>;
  now: () => number;
};

export const depsOf = (
  game: Game,
  token: CancellationToken,
  log: CardsDeps["log"]
): CardsDeps => ({
  game,
  log,
  wait: (ms) => delay(ms, token),
  now: Date.now,
});

const read = async ({ game }: CardsDeps): Promise<LiveCards> => {
  const cards = await game.cards();
  if (!cards?.isOpen) {
    throw new Error("The Cards screen is not open");
  }
  return cards;
};

/** Clicks while `isWanted`, until `isDone`. */
const reach = async (
  deps: CardsDeps,
  name: string,
  isDone: (cards: LiveCards) => boolean,
  click: Point,
  isWanted: (cards: LiveCards) => boolean = () => true
): Promise<void> => {
  const isThere = async () => {
    const cards = await deps.game.cards();
    return cards !== null && isDone(cards);
  };
  const send = async () => {
    const cards = await read(deps);
    if (!isDone(cards) && isWanted(cards)) {
      await deps.game.click(click);
    }
  };
  if (
    !(await isThere()) &&
    !(await sendUntil(deps, { send, isDone: isThere }))
  ) {
    throw new Error(`Could not ${name}: it did not show`);
  }
};

/** The second source (ADR 0123). It also brings the window to its size. */
const isSeenAt = async (
  { game }: CardsDeps,
  image: string,
  at: Point,
  options: Partial<Target> = {}
): Promise<boolean> =>
  (await game.waitFor({ ...options, image })).some(
    ({ point }) =>
      Math.abs(point.x - at.x) <= REACH && Math.abs(point.y - at.y) <= REACH
  );

const mustSee = async (
  deps: CardsDeps,
  name: string,
  image: string,
  at: Point
): Promise<void> => {
  if (!(await isSeenAt(deps, image, at))) {
    throw new Error(
      `The game has ${name} at ${at.x},${at.y}, but it is not seen there`
    );
  }
};

/** Shows the presets and the equipped cards, which a card's details cover. */
const toOverview = async (deps: CardsDeps): Promise<void> => {
  const { game, wait } = deps;
  if ((await read(deps)).hasOverview) {
    return;
  }
  // Details that show for the card below the mouse go when it leaves the list.
  await game.hover({ x: BESIDE_LIST.x - 1, y: BESIDE_LIST.y });
  await game.hover(BESIDE_LIST);
  await wait(200);
  if ((await read(deps)).hasOverview) {
    return;
  }
  const isAway = async () => (await game.cards())?.isOpen === false;
  const isBack = async () => (await game.cards())?.hasOverview === true;
  const left = await sendUntil(deps, {
    send: () => game.click(QUESTS_TAB),
    isDone: isAway,
  });
  const back =
    left &&
    (await sendUntil(deps, {
      send: () => game.click(CARDS_TAB_AT),
      isDone: isBack,
    }));
  if (!back) {
    throw new Error("The presets do not show on the Cards screen");
  }
};

export const pickPresetByData = async (
  deps: CardsDeps,
  preset: number
): Promise<void> => {
  const { presets } = await read(deps);
  if (preset > presets.count) {
    throw new Error(`Card preset ${preset} is locked in the game`);
  }
  await toOverview(deps);
  if (presets.on === preset) {
    return;
  }
  const at = presetAt(preset);
  await mustSee(deps, `preset ${preset}`, `${PATH}/card_preset_${preset}`, at);
  await reach(
    deps,
    `pick preset ${preset}`,
    (cards) => cards.presets.on === preset,
    at,
    (cards) => cards.hasOverview
  );
};

/** Scrolls the list until a click on the card counts; null for a card that the
 *  game's list does not have. */
const bringIntoView = async (
  deps: CardsDeps,
  id: string
): Promise<Point | null> => {
  const { game, wait, now } = deps;
  const place = async () =>
    (await read(deps)).cards.find((card) => card.id === id)?.at ?? null;
  let at = await place();
  for (let drags = 0; at !== null; drags++) {
    if (at.y >= LIST_VIEW.top && at.y <= LIST_VIEW.bottom) {
      return at;
    }
    if (drags >= MOST_DRAGS) {
      throw new Error("The list of cards does not scroll to the card");
    }
    const most = LIST_DRAG.bottom - LIST_DRAG.top;
    const by = Math.max(-most, Math.min(most, LIST_VIEW.middle - at.y));
    const from = by > 0 ? LIST_DRAG.top : LIST_DRAG.bottom;
    await game.drag(
      { x: LIST_DRAG.x, y: from },
      { x: LIST_DRAG.x, y: from + by },
      { instant: true }
    );
    const before = at.y;
    for (const end = now() + 1500; ;) {
      const isLast = now() >= end;
      at = await place();
      if (at === null || at.y !== before || isLast) {
        break;
      }
      await wait(50);
    }
  }
  return null;
};

/** Equips one card into the first empty slot; false when it cannot be. */
const equip = async (
  deps: CardsDeps,
  { id, name, image }: CardInfo
): Promise<boolean> => {
  const { game, log, wait, now } = deps;
  const isEquipped = ({ equipped }: LiveCards) => equipped.includes(id);
  const card = (await read(deps)).cards.find((one) => one.id === id);
  if (!card?.isOwned) {
    log("warn", `  ${name}: you do not have this card`);
    return false;
  }
  await bringIntoView(deps, id);
  let isSeen = false;
  for (let clicks = 0; clicks <= MOST_CLICKS; clicks++) {
    const cards = await read(deps);
    if (isEquipped(cards)) {
      return true;
    }
    const at = (await bringIntoView(deps, id))!;
    if (!isSeen) {
      isSeen = await isSeenAt(deps, image, at);
      if (!isSeen) {
        log("error", `  ${name} is not seen at ${at.x},${at.y}, no click`);
        return false;
      }
    }
    if (clicks === MOST_CLICKS) {
      break;
    }
    const wasHeld = cards.isHeld && cards.chosen === id;
    await game.click(at);
    for (const end = now() + 1500; ;) {
      const isLast = now() >= end;
      const next = await read(deps);
      if (
        isEquipped(next) ||
        (!wasHeld && next.isHeld && next.chosen === id) ||
        isLast
      ) {
        break;
      }
      await wait(50);
    }
  }
  return false;
};

/**
 * Makes the preset hold these cards, each in its slot. Slots that are right
 * stay as they are. Answers the names of the cards that did not go in.
 */
export const applyCardsByData = async (
  deps: CardsDeps,
  preset: number,
  wanted: readonly CardInfo[]
): Promise<string[]> => {
  const { log } = deps;
  await pickPresetByData(deps, preset);
  const { equipped } = await read(deps);
  const cards = wanted.slice(0, equipped.length);
  const wrong = equipped.flatMap((id, slot) =>
    id !== null && id !== cards[slot]?.id ? [slot] : []
  );
  // Read here, so that a list without the cards costs the player none.
  const known = new Set((await read(deps)).cards.map(({ id }) => id));
  if (!cards.some(({ id }) => known.has(id))) {
    throw new Error("The game's list has none of the cards");
  }
  for (const slot of wrong) {
    await toOverview(deps);
    await reach(
      deps,
      `take the card out of slot ${slot + 1}`,
      (now) => now.equipped[slot] === null,
      slotAt(slot),
      (now) => now.hasOverview && now.presets.on === preset
    );
  }
  if (wrong.length > 0) {
    log("info", `Took ${wrong.length} cards out of preset ${preset}`);
  }
  const missing: string[] = [];
  for (const card of cards) {
    const now = await read(deps);
    if (now.presets.on !== preset) {
      throw new Error(`Card preset ${preset} is no longer on`);
    }
    if (now.equipped.includes(card.id)) {
      continue;
    }
    if (await equip(deps, card)) {
      log("info", `  Equipped ${card.name}`);
    } else {
      missing.push(card.name);
    }
  }
  await toOverview(deps);
  return missing;
};

export const openSetsByData = async (deps: CardsDeps): Promise<void> => {
  const settled = async () => {
    for (let i = 0; i < 30; i++) {
      const { panel } = await read(deps);
      if (panel !== "moving") {
        return panel;
      }
      await deps.wait(50);
    }
    throw new Error("The panel of card sets does not come to rest");
  };
  if ((await settled()) === "filters") {
    await reach(
      deps,
      "close the filters",
      ({ panel }) => panel === "closed",
      FILTERS_OUT_TAB,
      ({ panel }) => panel === "filters"
    );
  }
  if ((await settled()) === "sets") {
    return;
  }
  await mustSee(
    deps,
    "the tab of the card sets",
    `${PATH}/card_sets`,
    SETS_TAB
  );
  await reach(
    deps,
    "open the card sets",
    ({ panel }) => panel === "sets",
    SETS_TAB,
    ({ panel }) => panel === "closed"
  );
};

/** Turns a card set on, counted from 0; false when the player cannot yet. */
export const turnSetOnByData = async (
  deps: CardsDeps,
  set: number,
  image: string
): Promise<boolean> => {
  const { bonus, level } = (await read(deps)).sets[set]!;
  await openSetsByData(deps);
  const isOn = ({ setOn }: LiveCards) => setOn === bonus;
  if (isOn(await read(deps))) {
    return true;
  }
  if (level === 0) {
    deps.log("error", "The card set has no level yet, so it cannot be on");
    return false;
  }
  const page = pageOfSet(set);
  for (;;) {
    const { setsPage } = await read(deps);
    if (setsPage === page) {
      break;
    }
    const next = setsPage + Math.sign(page - setsPage);
    await reach(
      deps,
      "turn the page of the card sets",
      (cards) => cards.setsPage === next,
      page > setsPage ? NEXT_SETS : PREVIOUS_SETS,
      (cards) => cards.setsPage === setsPage
    );
  }
  const button = setButtonAt(set);
  // The set's picture stands left of its button.
  await mustSee(deps, "the card set", image, { x: button.x - 40, y: button.y });
  await reach(
    deps,
    "turn the card set on",
    isOn,
    button,
    (cards) => cards.setsPage === page && !isOn(cards)
  );
  return true;
};
