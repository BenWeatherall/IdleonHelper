// Measures the added part of drop rate (ADR 0076): two of the player's own
// presets that differ in their drop rate cards, the totals the Cards screen
// shows for each, and the drop rate the player's stats show for each. No card
// is moved, and the preset that was on is on again at the end.

import { PRESET_CONFIGS } from "../../../../parsers/card-presets";
import {
  type AddedPart,
  isClose,
  NO_BONUS,
  type Shown,
  shownBonus,
  shownDropRate,
  solveAddedPart,
  type StatReading,
} from "../../../../shared/cards/drop-rate-model";
import {
  type FarmBonuses,
  type FarmPart,
  type FarmReading,
  farmPartOf,
  type TierStep,
  tierStepOf,
} from "../../../../shared/cards/farm-model";
import { errorMessage } from "../../../../shared/error-message";
import type { CardDropRate } from "../../../../types/scripts";
import type { Game, LiveAfkInfo, Point, Rect } from "../../../game/game";
import { setState } from "../../../state-hub";
import {
  type CancellationToken,
  delay,
} from "../../../utils/cancellation-token";
import { logger } from "../../../utils/index";
import {
  bonusText,
  damageText,
  statText,
  titleText,
} from "../../_shared/game-text";
import { reachState } from "../../_shared/reach-state";
import { always, defineScript } from "../../define-script";
import { codex } from "../../game-nav/codex";
import { openByData } from "../../game-nav/open-by-data";
import { openSetsPanel, pickPreset, readPresets } from "./card-screen";

/** The totals: ten lines at most. */
const TOTALS = { x: 90, y: 154, width: 270, lineHeight: 19, lines: 10 };
/** Where the sets' buttons are once the panel has slid in. */
const PANEL_IS_IN: Rect = { x: 310, y: 340, width: 50, height: 150 };
const TALENTS_BUTTON: Point = { x: 650, y: 538 };
/** The top row of the "Drop Rate:" line. The second one is where the line is
 *  for a class whose stats are left out (N.js, `GrimoireWraith`): not seen. */
const STAT_ROWS = [420, 348];
const LABEL = { x: 190, width: 68 };
const VALUE = { x: 262, width: 150 };
/** The label's font is another one than the titles', but only its "o" differs. */
const LABEL_TEXT = /^Dr.pRate:$/;

const SHOWS_MS = 1500;
const INTERVAL_MS = 100;

const MENU_BUTTON: Point = { x: 920, y: 538 };
const MENU_IS_OPEN = { image: "ui/menu/change_server" };
const AFK_INFO_BUTTON = { image: "ui/menu/afk_info" };
/** The numbers of the AFK info, each by the top row of its digits. */
const AFK_INFO = {
  gains: { x: 388, y: 271, width: 190 },
  multikill: { x: 388, y: 359, width: 186 },
  tier: { x: 425, y: 429, width: 45 },
  damage: { x: 415, y: 389, width: 130 },
  tierStart: { x: 418, y: 444, width: 55 },
  nextTier: { x: 515, y: 444, width: 55 },
};

/** The line of each bonus on the Cards screen, without its spaces. */
const BONUS_LINES: Record<keyof FarmBonuses, string> = {
  dropAdded: "TotalDropRate",
  dropMulti: "DropRateMulti",
  multikill: "Multikillpertier",
  afk: "FightingAFKgainrate",
  damageAdded: "TotalDamage",
  damageMulti: "TotalDamageMulti",
};

type Totals = Record<keyof FarmBonuses, Shown>;

/** Null while the panel is not in its place: no line there is not no bonus. */
const readTotals = async (game: Game): Promise<string[] | null> => {
  const buttons = await game.look({
    image: "ui/codex/cards/card_set_equip",
    region: PANEL_IS_IN,
  });
  if (buttons.length === 0) {
    return null;
  }
  const lines: string[] = [];
  for (let i = 0; i < TOTALS.lines; i++) {
    const { x, y, width, lineHeight } = TOTALS;
    const { text } = await game.readText(
      bonusText({ x, y: y + i * lineHeight, width })
    );
    if (text === "") {
      break;
    }
    lines.push(text);
  }
  return lines;
};

/** What the lines say about farming; null when one of them does not read. */
const totalsIn = (lines: string[] | null): Totals | null => {
  if (
    lines === null ||
    lines.length === TOTALS.lines ||
    lines.some((line) => !/^\+[\d.]+%[^?]+$/.test(line))
  ) {
    return null;
  }
  const of = (name: string): Shown => {
    const digits = lines
      .map((line) => line.match(/^\+([\d.]+)%(.+)$/)!)
      .find(([, , bonus]) => bonus === name)?.[1];
    return digits === undefined ? NO_BONUS : shownBonus(digits);
  };
  return {
    dropAdded: of(BONUS_LINES.dropAdded),
    dropMulti: of(BONUS_LINES.dropMulti),
    multikill: of(BONUS_LINES.multikill),
    afk: of(BONUS_LINES.afk),
    damageAdded: of(BONUS_LINES.damageAdded),
    damageMulti: of(BONUS_LINES.damageMulti),
  };
};

/** Reads until two reads in a row say the same. */
const settled = async <T>(
  read: () => Promise<T | null>,
  token: CancellationToken
): Promise<T | null> => {
  const deadline = Date.now() + SHOWS_MS;
  let last: string | null = null;
  for (;;) {
    token.throwIfCancelled();
    const isLast = Date.now() >= deadline;
    const value = await read();
    const key = value === null ? null : JSON.stringify(value);
    if (key !== null && key === last) {
      return value;
    }
    if (isLast) {
      return null;
    }
    last = key;
    await delay(INTERVAL_MS, token);
  }
};

const openCards = async (
  game: Game,
  token: CancellationToken
): Promise<void> => {
  if (!(await codex.toCards(game))) {
    throw new Error("Failed to navigate to Cards");
  }
  await openSetsPanel(game, token);
};

/** The row the "Drop Rate:" line is on; null while the stats are not open. */
const statRow = async (game: Game): Promise<number | null> => {
  for (const y of STAT_ROWS) {
    const { text } = await game.readText(titleText({ ...LABEL, y }));
    if (LABEL_TEXT.test(text)) {
      return y;
    }
  }
  return null;
};

const readDropRate = async (
  game: Game,
  token: CancellationToken
): Promise<Shown> => {
  const { answer } = await reachState(
    { game, wait: (ms) => delay(ms, token), now: Date.now },
    {
      read: async () => ((await statRow(game)) === null ? "closed" : "open"),
      isThere: (state) => state === "open",
      from: "closed",
      click: TALENTS_BUTTON,
    }
  );
  if (answer !== "there") {
    throw new Error("The player's stats do not show next to the Talents");
  }
  const shown = await settled(async () => {
    const y = await statRow(game);
    return y === null
      ? null
      : shownDropRate((await game.readText(statText({ ...VALUE, y }))).text);
  }, token);
  if (shown === null) {
    throw new Error("The drop rate cannot be read");
  }
  return shown;
};

const middleOf = ({ low, high }: Shown): number => (low + high) / 2;
const words = ({ dropAdded, dropMulti }: Totals): string =>
  `+${dropAdded.low}% and +${dropMulti.low}% multi`;

const UNITS = { "": 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12, Q: 1e15, QQ: 1e18 };

/** A "6.25M"; its bounds are one step of the last digit away. */
const shownDamage = (text: string): Shown | null => {
  const match = text.match(/^\?(\d+)(?:\.(\d+))?([KMBTQ]*)$/);
  const unit = match && UNITS[match[3] as keyof typeof UNITS];
  if (!match || !unit) {
    return null;
  }
  const value = Number(`${match[1]}.${match[2] ?? "0"}`);
  const step = 10 ** -(match[2]?.length ?? 0);
  return { low: (value - step) * unit, high: (value + step) * unit };
};

/** A whole number after a label whose letters do not read. */
const numberAtEnd = (text: string, sign: string): number | null => {
  const digits = text.match(new RegExp(`(?:^|\\?)(\\d+)${sign}$`))?.[1];
  return digits === undefined ? null : Number(digits);
};

type AfkInfo = {
  gains: number;
  multikill: number;
  tier: number;
  damage: Shown;
  tierStart: Shown;
  nextTier: Shown;
  parts?: FarmReading["parts"];
};

const exactly = (value: number): Shown => ({ low: value, high: value });

const infoOf = ({ numbers }: LiveAfkInfo): AfkInfo | null =>
  numbers?.multikill
    ? {
        gains: numbers.gains,
        multikill: numbers.multikill.percent,
        tier: numbers.multikill.tier,
        damage: exactly(numbers.multikill.damage),
        tierStart: exactly(numbers.multikill.tierStart),
        nextTier: exactly(numbers.multikill.nextTier),
        parts: numbers.multikill.parts,
      }
    : null;

/** Throws where the character fights nothing: there is no farming then. */
const mustFight = async (game: Game): Promise<void> => {
  const live = await game.afkInfo();
  if (live?.activity && live.activity !== "FIGHTING") {
    throw new Error(
      `the character does not fight here, its AFK target is ${live.target} (${live.activity.toLowerCase()}): stand on the map of the monster you farm`
    );
  }
};

/** What the AFK info shows; by the game's own state where it can be asked. */
const lookAtAfkInfo = async (
  game: Game
): Promise<{ isOpen: boolean; info: AfkInfo | null; target?: string }> => {
  const live = await game.afkInfo();
  if (live === null) {
    const info = await readAfkInfo(game);
    return { isOpen: info !== null, info };
  }
  return {
    isOpen: live.numbers !== null,
    info: infoOf(live),
    target: live.target ?? "the monster",
  };
};

/** Null while the AFK info is not open, and for one without a multikill. */
const readAfkInfo = async (game: Game): Promise<AfkInfo | null> => {
  const stat = async (at: { x: number; y: number; width: number }) =>
    (await game.readText(statText(at))).text;
  const damage = async (at: { x: number; y: number; width: number }) =>
    shownDamage((await game.readText(damageText(at))).text);
  const info = {
    gains: numberAtEnd(await stat(AFK_INFO.gains), "%"),
    multikill: numberAtEnd(await stat(AFK_INFO.multikill), "%"),
    tier: numberAtEnd(await stat(AFK_INFO.tier), "x"),
    damage: await damage(AFK_INFO.damage),
    tierStart: await damage(AFK_INFO.tierStart),
    nextTier: await damage(AFK_INFO.nextTier),
  };
  return Object.values(info).every((value) => value !== null)
    ? (info as AfkInfo)
    : null;
};

const openAfkInfoByImages = async (
  game: Game,
  token: CancellationToken
): Promise<boolean> => {
  const deps = { game, wait: (ms: number) => delay(ms, token), now: Date.now };
  const menu = await reachState(deps, {
    read: async () =>
      (await game.look(MENU_IS_OPEN)).length > 0 ? "open" : "closed",
    isThere: (state) => state === "open",
    from: "closed",
    click: MENU_BUTTON,
  });
  const [button] =
    menu.answer === "there" ? await game.waitFor(AFK_INFO_BUTTON) : [];
  if (button === undefined) {
    throw new Error("the menu does not open");
  }
  const { answer } = await reachState(deps, {
    read: async () => ((await lookAtAfkInfo(game)).isOpen ? "open" : "closed"),
    isThere: (state) => state === "open",
    from: "closed",
    click: button.point,
  });
  return answer === "there";
};

const openAfkInfo = async (
  game: Game,
  token: CancellationToken
): Promise<AfkInfo> => {
  const isThere =
    (await openByData(game, "afkInfo")) === "there" ||
    (await openAfkInfoByImages(game, token));
  const info = isThere
    ? await settled(async () => (await lookAtAfkInfo(game)).info, token)
    : null;
  const { isOpen, target } = await lookAtAfkInfo(game);
  if (info === null && target !== undefined) {
    throw new Error(
      isOpen
        ? `there is no multikill on ${target}: it needs a monster you kill in one hit, with twice the damage and accuracy to spare`
        : "the AFK info does not open"
    );
  }
  if (info === null) {
    throw new Error(
      "the AFK info shows no multikill the Script can read: it needs a monster you kill in one hit, and damage over 1e18"
    );
  }
  return info;
};

type SeenPreset = { slot: number; totals: Totals; info: AfkInfo };

/** The added part of a stat from the two presets that differ the most in it. */
const partFrom = (
  home: SeenPreset,
  others: SeenPreset[],
  read: (preset: SeenPreset) => StatReading
): AddedPart | null => {
  const apart = (other: SeenPreset) =>
    Math.abs(middleOf(read(other).added) - middleOf(read(home).added));
  const other = others.toSorted((a, b) => apart(b) - apart(a))[0];
  if (other === undefined || apart(other) === 0) {
    return null;
  }
  const part = solveAddedPart(read(home), read(other));
  return part !== null && isClose(part) ? part : null;
};

const mustKnowTiers = (info: AfkInfo): TierStep => {
  const step = tierStepOf({
    tier: info.tier,
    tierStart: middleOf(info.tierStart),
    nextTier: middleOf(info.nextTier),
  });
  // World 7 squeezes the parts, so what the picture shows does not tell them.
  if (step === null || (step === 5 && !info.parts)) {
    throw new Error("the multikill tiers of this map cannot be told");
  }
  return step;
};

const farmPart = (home: SeenPreset, others: SeenPreset[]): FarmPart => {
  const readingOf = ({ totals, info }: SeenPreset): FarmReading => ({
    bonuses: {
      dropAdded: middleOf(totals.dropAdded),
      dropMulti: middleOf(totals.dropMulti),
      multikill: middleOf(totals.multikill),
      afk: middleOf(totals.afk),
      damageAdded: middleOf(totals.damageAdded),
      damageMulti: middleOf(totals.damageMulti),
    },
    multikill: info.multikill,
    tier: info.tier,
    damage: middleOf(info.damage),
    tierStart: middleOf(info.tierStart),
    nextTier: middleOf(info.nextTier),
    parts: info.parts,
  });
  const reading = readingOf(home);
  const parts = {
    afk: partFrom(home, others, ({ totals, info }) => ({
      stat: { low: info.gains - 0.5, high: info.gains + 0.5 },
      added: totals.afk,
      multi: NO_BONUS,
    })),
    damage: partFrom(home, others, ({ totals, info }) => ({
      stat: info.damage,
      added: totals.damageAdded,
      multi: totals.damageMulti,
    })),
  };
  const presets = Object.fromEntries(
    [home, ...others].map((preset) => [preset.slot, readingOf(preset).bonuses])
  );
  return farmPartOf(
    reading,
    others.map(readingOf),
    parts,
    presets,
    mustKnowTiers(home.info)
  );
};

const isForDrops = (slot: number): boolean =>
  PRESET_CONFIGS.some((p) => p.slot === slot && p.goal === "drop-rate");

const logFarm = (farm: FarmPart, { multikill, tier }: AfkInfo): void => {
  const known = (part: number | null) => part?.toFixed(1) ?? "not known";
  logger.log(
    `Multikill ${multikill}% on tier ${tier}: ${farm.multikillBase.toFixed(0)}% and ${farm.multikillPerTier.toFixed(0)}% per tier${farm.tierStep === 5 ? " before World 7 squeezes it" : ""}; added part of AFK gains ${known(farm.afkPart)}, of damage ${known(farm.damagePart)}`
  );
};

const measure = async (
  game: Game,
  token: CancellationToken
): Promise<CardDropRate> => {
  await openCards(game, token);
  const presets = await settled(() => readPresets(game), token);
  if (presets === null) {
    throw new Error("Cannot tell which card preset is on");
  }
  const { picked: home } = presets;
  const readCards = async (slot: number): Promise<Totals> => {
    await pickPreset(slot, game, token);
    const totals = await settled(
      async () => totalsIn(await readTotals(game)),
      token
    );
    if (totals === null) {
      throw new Error(`The totals of card preset ${slot} cannot be read`);
    }
    logger.log(`Preset ${slot}: ${words(totals)} drop rate from cards`);
    return totals;
  };

  let isAway = false;
  const goHome = async () => {
    await openCards(game, token);
    await pickPreset(home, game, token);
    isAway = false;
    logger.log(`Preset ${home} is on again`);
  };

  try {
    const atHome = await readCards(home);
    const awayTotals = new Map<number, Totals>();
    let best: { slot: number; totals: Totals; apart: number } | null = null;
    // The drop rate preset is the likeliest one, and the first of equals wins.
    const others = presets.others.toSorted(
      (a, b) => Number(isForDrops(b)) - Number(isForDrops(a))
    );
    for (const slot of others) {
      isAway = true;
      const totals = await readCards(slot);
      awayTotals.set(slot, totals);
      const apart = Math.abs(
        middleOf(totals.dropAdded) - middleOf(atHome.dropAdded)
      );
      if (apart > (best?.apart ?? 0)) {
        best = { slot, totals, apart };
      }
    }
    if (best === null) {
      throw new Error(
        "No other card preset has more or fewer cards with Total Drop Rate: fill one with them first"
      );
    }
    await pickPreset(best.slot, game, token);
    const readingOf = (totals: Totals, stat: Shown): StatReading => ({
      stat,
      added: totals.dropAdded,
      multi: totals.dropMulti,
    });
    const away = readingOf(best.totals, await readDropRate(game, token));
    await goHome();
    const here = readingOf(atHome, await readDropRate(game, token));
    logger.log(
      `Drop rate ${middleOf(here.stat)}x with preset ${home}, ${middleOf(away.stat)}x with preset ${best.slot}`
    );
    const part = solveAddedPart(here, away);
    if (part === null || !isClose(part)) {
      throw new Error(
        "The presets' drop rates are too close to each other to measure with"
      );
    }

    let farm: FarmPart | null = null;
    try {
      await mustFight(game);
      const atHomeInfo = await openAfkInfo(game, token);
      mustKnowTiers(atHomeInfo);
      const others: SeenPreset[] = [];
      for (const [slot, totals] of awayTotals) {
        await openCards(game, token);
        isAway = true;
        await pickPreset(slot, game, token);
        others.push({ slot, totals, info: await openAfkInfo(game, token) });
      }
      await goHome();
      farm = farmPart({ slot: home, totals: atHome, info: atHomeInfo }, others);
      logFarm(farm, atHomeInfo);
    } catch (error) {
      token.throwIfCancelled();
      logger.warn(`Farming is not measured: ${errorMessage(error)}`);
      if (isAway) {
        await goHome();
      }
    }
    return { ...part, farm, at: Date.now() };
  } catch (error) {
    if (isAway && token.isCancelled()) {
      // A cancelled Run's Game takes no input, and a blind click could land on
      // a talent.
      logger.error(`Stopped early: card preset ${home} may not be on again`);
    } else if (isAway) {
      await goHome().catch(() =>
        logger.error(`Failed to turn card preset ${home} on again`)
      );
    }
    throw error;
  }
};

export default defineScript<[], CardDropRate>({
  id: "general.cardPresets.measureDropRate",
  name: "Card Presets - Measure Drop Rate",
  startsOver: always,
  run: async ({ token, game }) => {
    const part = await measure(game, token);
    logger.log(
      `The added part of drop rate is ${part.addedPart.toFixed(1)} (${part.low.toFixed(1)} to ${part.high.toFixed(1)})`
    );
    return part;
  },
  onCompleted: (part) => setState("cardDropRate", part),
  // Gear and talents are a part of it.
  onCharacterBack: (character) => {
    if (character === "other") {
      setState("cardDropRate", null);
      setState("emperorFight", null);
    }
  },
});
