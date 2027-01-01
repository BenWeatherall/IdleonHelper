// A small world to travel in: the maps, the world map, the World 7 town with
// its camera and the Sushi Station's button that opens to the mouse, and the
// World 6 town with the farm that the character walks to, the Summoning table
// the rope down to it, the weekly boss in the World 2 town, and the panels of the
// bottom bar, the Codex and its Quick Ref. It takes the input as the game does, and can lose some of it.

import { GAME_MAPS, WORLDS, worldOf } from "../../../../shared/world-map/maps";
import type {
  Game,
  LiveSummoning,
  OpenScreen,
  Point,
  LiveWhereabouts,
} from "../../../game/game";
import { BAR, createFakeGame } from "../../_shared/testing/fake-game";
import { Key } from "../../keys";
import { FARM } from "../to-farming";
import { FIGURE_OFF, TABLE } from "../to-summoning";
import { STATION_LABEL } from "../world-7-town";
import { MAP_BUTTON, TELEPORT_BUTTON } from "../world-map";

const TOWN = 300;
/** The middle of the station's button in the town. */
const BUTTON: Point = { x: 1295, y: 545 };
/** The middle of the farm in the World 6 town. */
const FARM_TOWN = 250;
/** The Troll Broodnest: where a click walks to, and where the character comes
 *  in and how far a ticket may lie from the ledge. */
const BROODNEST = 258;
const LEDGE: Point = { x: 150, y: 480 };
const COMES_IN = 550;
/** Where a click brings the character nearer to the ledge. Made up. */
const NEARER: Point = { x: 340, y: 436 };
const FARM_AT: Point = { x: 537, y: 565 };
/** The Summoning table and the rope to its floor, in the same town. */
const TABLE_AT: Point = { x: 519, y: 784 };
const ROPE_X = 609;
/** The weekly boss in the World 2 town. Made up. */
const BOSS_TOWN = 50;
const BOSS_AT: Point = { x: 1180, y: 700 };
/** Mr. Minehead's button, the Research desk, the Emperor's banner and the trap
 *  drone with its rope: across their maps, and where they are in the window. */
const MINEHEAD_BUTTON: Point = { x: 1213, y: 522 };
const DESK: Point = { x: 1002, y: 131 };
const CASTLE = 264;
const BANNER_AT: Point = { x: 645, y: 239 };
const DRONE_TOWN = 100;
const DRONE: Point = { x: 1052, y: 83 };
const DRONE_ROPE_X = 1113;
const AFK_INFO_BUTTON: Point = { x: 300, y: 300 };
/** What lies over the attacks: there the whereabouts name no screen. */
const OVER_ATTACKS: Readonly<Record<number, OpenScreen["name"]>> = {
  196: "grimoire",
  310: "trap totals",
  421: "compass",
  586: "tesseract",
};
const SKILL_IMAGES: Readonly<Record<string, number>> = {
  "ui/attacks/attack_grimoire": 196,
  "ui/attacks/attack_eagle_eye": 310,
  "ui/attacks/attack_compass": 421,
  "ui/attacks/attack_tesseract": 586,
};
const CAMERA_Y = 484;
/** The camera while the character is on the farm's platform. */
const UP_CAMERA_Y = 189;
/** The game shows 960 of the town's 2912 pixels. */
const MOST_CAMERA_X = 1952;
const PX_PER_MS = 0.35;
const TITLE_BAR = 32;

/** Where a screen has a button of its own that closes it. */
const CLOSES: Partial<Record<OpenScreen["name"], Point>> = {
  construction: { x: 732, y: 67 },
  alchemy: { x: 741, y: 70 },
};

const QUICK_REF_OPENS: Readonly<Record<string, OpenScreen>> = {
  "561,208": { name: "storage" },
  "453,316": { name: "alchemy" },
  "777,316": { name: "construction", tab: "buildings" },
};

export const NO_MATCH: LiveSummoning = {
  screen: "opponents",
  opponent: null,
  isEndless: false,
  hasEndless: true,
  endlessWins: 0,
  tries: 1,
  phase: "ready",
  health: { mine: 0, theirs: 0 },
  rows: { top: 0, bottom: 0 },
};

export type TownSimOptions = {
  map: number;
  screen?: OpenScreen | null;
  cameraX?: number;
  /** Where the camera is after a teleport into the town. */
  arrivesAt?: number;
  teleport?: Partial<LiveWhereabouts["teleport"]>;
  isUnlocked?: boolean;
  /** False as when another window was used: keys are dropped until a click. */
  takesKeys?: boolean;
  /** How many of each input are lost, from the first. */
  loses?: Partial<Record<"click" | "key" | "hover" | "teleport", number>>;
  /** How long the maps take to change. */
  loadsMs?: number;
  /** Where the label is seen from the button's middle; null when it is not. */
  labelOff?: Point | null;
  /** How long the character walks to the farm. */
  walksMs?: number;
  /** Legumulyte's ledge is out of the window until the character comes nearer. */
  isFar?: boolean;
  /** The character starts on the farm's platform, above the floor. */
  isUp?: boolean;
  /** How far the figure by the table is seen from its place; null when it is
   *  not. */
  tableOff?: Point | null;
  /** Where the farm's image is seen from its middle; null when it is hidden. */
  farmOff?: Point | null;
  /** The clock; by default one that only waits move on. */
  now?: () => number;
  auto?: "on" | "off";
  /** The skills on each page of the attack bar, which shows the last one. */
  skills?: (number | null)[][];
  /** How far a skill's image is from its slot. */
  skillOff?: number;
  /** The character is on a floor below the drone's rope. */
  isLow?: boolean;
  isDroneBuilt?: boolean;
  /** How far the images of the banner are from it. */
  bannerOff?: number;
  isMineheadUnlocked?: boolean;
  /** Summoning; by default its opponents, with no match on. */
  match?: LiveSummoning | null;
  /** The Emperor's health, on the map of his fight. */
  emperorHp?: number | null;
  /** False as without the debug port. */
  says?: boolean;
};

export const createTownSim = (options: TownSimOptions) => {
  let waited = 0;
  const clock = (): number => options.now?.() ?? waited;
  const loses = { click: 0, key: 0, hover: 0, teleport: 0, ...options.loses };
  const state = {
    map: options.map,
    screen: options.screen === undefined ? { name: "none" } : options.screen,
    cameraX: options.cameraX ?? 768,
    left: options.teleport?.left ?? 10,
    selected: options.map,
    loadedAt: 0,
    mouse: null as { at: Point; since: number } | null,
  } as {
    map: number;
    screen: OpenScreen | null;
    cameraX: number;
    left: number;
    selected: number;
    loadedAt: number;
    mouse: { at: Point; since: number } | null;
  };
  let takesKeys = options.takesKeys ?? true;
  let takesMove = false;
  const CODEX: Point = { x: 714, y: 537 };
  const input: string[] = [];
  const isLost = (kind: keyof typeof loses): boolean => loses[kind]-- > 0;

  const rules = {
    companion: 0,
    townsFree: false,
    freeMaps: [] as number[],
    isDeadly: false,
    ...options.teleport,
  };
  const isFree = () =>
    rules.companion === 1 || (rules.townsFree && state.map % 50 === 0);
  const isLoading = () => clock() < state.loadedAt;
  const button = (): Point => ({
    x: BUTTON.x - state.cameraX,
    y: BUTTON.y - CAMERA_Y + TITLE_BAR,
  });
  const mineheadButton = (): Point => ({
    x: MINEHEAD_BUTTON.x - state.cameraX,
    y: MINEHEAD_BUTTON.y - CAMERA_Y + TITLE_BAR,
  });
  const across = ({ x, y }: Point): Point => ({ x: x - state.cameraX, y });
  const skills = options.skills ?? [
    [588, 196],
    [421, null],
    [586, 310],
  ];
  let page = skills.length - 1;
  let isLow = options.isLow ?? false;
  /** Under the top of the window from a lower floor. */
  const drone = (): Point => across({ x: DRONE.x, y: isLow ? -50 : DRONE.y });
  const droneRope = (): Point => across({ x: DRONE_ROPE_X, y: 90 });
  /** A walk that opens a panel at its end, or that only goes up the rope. */
  let heading: { to: OpenScreen["name"] | "up"; until: number } | null = null;
  const walkTo = (to: OpenScreen["name"] | "up") => {
    heading ??= { to, until: clock() + (options.walksMs ?? 1500) };
  };
  let isUp = options.isUp ?? false;
  /** When the character is down the rope; null while it is not on it. */
  let downAt: number | null = null;
  const cameraY = () => (isUp ? UP_CAMERA_Y : CAMERA_Y);
  const farm = (): Point => ({
    x: FARM_AT.x - state.cameraX,
    y: FARM_AT.y - cameraY() + TITLE_BAR,
  });
  const table = (): Point => ({
    x: TABLE_AT.x - state.cameraX,
    y: TABLE_AT.y - cameraY() + TITLE_BAR,
  });
  const boss = (): Point => ({
    x: BOSS_AT.x - state.cameraX,
    y: BOSS_AT.y - CAMERA_Y + TITLE_BAR,
  });
  /** What can be clicked of the rope, from the farm's platform. */
  const rope = (): Point => ({ x: ROPE_X - state.cameraX, y: 499 });
  /** When the character gets to the farm; null while it is not on its way. */
  let arrivesAtFarm: number | null = null;
  const walkOn = () => {
    if (heading !== null && clock() >= heading.until) {
      if (heading.to === "up") {
        isLow = false;
      } else {
        state.screen = { name: heading.to } as OpenScreen;
      }
      heading = null;
    }
    if (arrivesAtFarm !== null && clock() >= arrivesAtFarm) {
      arrivesAtFarm = null;
      state.screen = { name: "farming" };
    }
    if (nearerAt !== null && clock() >= nearerAt) {
      nearerAt = null;
      isFar = false;
    }
    if (downAt !== null && clock() >= downAt) {
      downAt = null;
      isUp = false;
    }
  };
  let isFar = options.isFar ?? false;
  /** When the character comes nearer; null while it is not on its way. */
  let nearerAt: number | null = null;
  let auto = options.auto ?? "on";
  /** The walk to the ledge: when it began; null when none did. */
  let walkedAt: number | null = null;
  const away = (): number =>
    walkedAt === null
      ? COMES_IN
      : Math.max(
          0,
          Math.round(
            COMES_IN * (1 - (clock() - walkedAt) / (options.walksMs ?? 1500))
          )
        );
  const isOver = ({ x, y }: Point, at: Point): boolean =>
    Math.abs(x - at.x) <= 50 && Math.abs(y - at.y) <= 30;
  const isGrown = () =>
    state.screen?.name === "none" &&
    state.mouse !== null &&
    (isOver(state.mouse.at, button()) ||
      isOver(state.mouse.at, mineheadButton())) &&
    clock() - state.mouse.since >= 300;

  const travel = () => {
    if (isLost("teleport") || state.selected === state.map) {
      return;
    }
    if (!isFree()) {
      if (state.left < 1) {
        return;
      }
      state.left--;
    }
    state.map = state.selected;
    state.screen = { name: "none" };
    state.mouse = null;
    walkedAt = null;
    heading = null;
    isUp = false;
    state.loadedAt = clock() + (options.loadsMs ?? 1000);
    state.cameraX = options.arrivesAt ?? 768;
  };

  const clicked = (at: Point) => {
    takesKeys = true;
    if (state.screen?.name === "attacks" && at.x > 552) {
      if (at.x > 915) {
        page = (page + skills.length - 1) % skills.length;
        return;
      }
      const skill = skills[page]![Math.floor((at.x - 552) / 61)];
      const opens = OVER_ATTACKS[skill ?? 0];
      if (opens) {
        state.screen = { name: opens } as OpenScreen;
      }
      return;
    }
    if (state.screen?.name === "game menu" && isOver(at, AFK_INFO_BUTTON)) {
      state.screen = { name: "afkInfo" };
      return;
    }
    if (isOver(at, CODEX)) {
      state.screen =
        state.screen?.name === "codex"
          ? { name: "none" }
          : { name: "codex", isQuickRef: false };
      return;
    }
    const close = CLOSES[state.screen?.name ?? "none"];
    if (close && isOver(at, close)) {
      state.screen = { name: "none" };
      return;
    }
    for (const name of ["items", "map", "players", "attacks"] as const) {
      const to = BAR[name]!;
      if (at.x === to.x && at.y === to.y) {
        state.screen = { name: state.screen?.name === name ? "none" : name };
        return;
      }
    }
    if (state.screen?.name === "codex") {
      if (at.y === 132) {
        state.screen =
          at.x === 593
            ? { name: "codex", isQuickRef: true }
            : { name: "codex", isQuickRef: false, isCards: true };
      } else if (state.screen.isQuickRef) {
        state.screen = QUICK_REF_OPENS[`${at.x},${at.y}`] ?? state.screen;
      }
      return;
    }
    if (state.screen?.name === "map") {
      if (isOver(at, TELEPORT_BUTTON)) {
        travel();
      } else if (at.x === 38) {
        const world = WORLDS - (at.y - 86) / 32;
        if (world === worldOf(state.selected)) {
          travel();
        } else {
          state.selected = (world - 1) * 50;
        }
      } else {
        const chosen = [...GAME_MAPS].find(
          ([, { point, world }]) =>
            world === worldOf(state.selected) &&
            point?.x === at.x &&
            point.y === at.y
        );
        if (chosen) {
          state.selected = chosen[0];
        }
      }
      return;
    }
    if (
      state.screen?.name === "none" &&
      state.map === TOWN &&
      isOver(at, button()) &&
      options.isUnlocked !== false
    ) {
      state.screen = { name: "sushi station" };
    }
    if (state.screen?.name === "none") {
      if (state.map === TOWN && isOver(at, across(DESK))) {
        state.screen = { name: "research" };
      } else if (
        state.map === TOWN &&
        isGrown() &&
        isOver(at, mineheadButton()) &&
        options.isMineheadUnlocked !== false
      ) {
        state.screen = { name: "minehead" };
      } else if (state.map === CASTLE && isOver(at, across(BANNER_AT))) {
        walkTo("emperor");
      } else if (
        state.map === DRONE_TOWN &&
        isOver(at, drone()) &&
        options.isDroneBuilt !== false
      ) {
        walkTo("trap drone");
      } else if (state.map === DRONE_TOWN && isLow && isOver(at, droneRope())) {
        walkTo("up");
      }
    }
    if (
      state.screen?.name === "none" &&
      state.map === FARM_TOWN &&
      isOver(at, farm())
    ) {
      arrivesAtFarm = clock() + (options.walksMs ?? 1500);
    }
    if (state.screen?.name === "none" && state.map === FARM_TOWN) {
      if (isOver(at, table())) {
        state.screen = { name: "summoning" };
      } else if (
        isUp &&
        Math.abs(at.x - rope().x) < 25 &&
        Math.abs(at.y - rope().y) < 3
      ) {
        downAt ??= clock() + (options.walksMs ?? 1500);
      }
    }
    if (
      state.screen?.name === "none" &&
      state.map === BOSS_TOWN &&
      isOver(at, boss())
    ) {
      state.screen = { name: "weekly battle" };
    }
    if (state.screen?.name === "none" && isOver(at, BAR.auto!)) {
      auto = auto === "on" ? "off" : "on";
    } else if (
      state.screen?.name === "none" &&
      state.map === BROODNEST &&
      auto === "off" &&
      isOver(at, isFar ? NEARER : LEDGE)
    ) {
      if (isFar) {
        nearerAt ??= clock() + (options.walksMs ?? 1500);
      } else {
        walkedAt ??= clock();
      }
    }
  };

  const farmOff =
    options.farmOff === undefined ? { x: 0, y: 0 } : options.farmOff;
  const isFarmSeen = () =>
    farmOff !== null &&
    state.map === FARM_TOWN &&
    state.screen?.name === "none" &&
    farm().x >= 0;
  const tableOff =
    options.tableOff === undefined ? { x: 0, y: 0 } : options.tableOff;
  const isTableSeen = () =>
    tableOff !== null &&
    state.map === FARM_TOWN &&
    state.screen?.name === "none" &&
    !isUp;
  const labelOff =
    options.labelOff === undefined ? { x: 0, y: 0 } : options.labelOff;
  const isOverBar = () =>
    state.screen?.name === "attacks" ||
    Object.values(OVER_ATTACKS).includes(state.screen?.name ?? "none");
  /** What the newer ways look for; null when it is none of those. */
  const seenOf = (image: string): Point[] | null => {
    const skill = SKILL_IMAGES[image];
    if (skill !== undefined) {
      const slot = skills[page]!.indexOf(skill);
      return state.screen?.name === "attacks" && slot >= 0
        ? [{ x: 583 + 61 * slot + (options.skillOff ?? 0), y: 540 }]
        : [];
    }
    switch (image) {
      case "ui/attacks/attacks":
        return [BAR.attacks!];
      case "ui/menu/afk_info":
        return state.screen?.name === "game menu" ? [AFK_INFO_BUTTON] : [];
      case "world6/boss/banner_top":
        return state.map === CASTLE && state.screen?.name === "none"
          ? [
              across({
                ...BANNER_AT,
                x: BANNER_AT.x + (options.bannerOff ?? 0),
              }),
            ]
          : [];
      default:
        return null;
    }
  };
  const fake = createFakeGame(
    (target) =>
      seenOf(target.image) ??
      (target.image === "ui/codex"
        ? isOverBar()
          ? []
          : [CODEX]
        : /^ui\/(items|map|players)$/.test(target.image)
          ? [BAR[target.image.slice(3) as "items" | "map" | "players"]!]
          : target.image === STATION_LABEL.image &&
              labelOff !== null &&
              isGrown()
            ? [{ x: button().x + labelOff.x, y: button().y + labelOff.y }]
            : target.image === FARM.image && isFarmSeen()
              ? [{ x: farm().x + farmOff!.x, y: farm().y + farmOff!.y }]
              : target.image === TABLE.image && isTableSeen()
                ? [
                    {
                      x: table().x + FIGURE_OFF.x + tableOff!.x,
                      y: table().y + FIGURE_OFF.y + tableOff!.y,
                    },
                  ]
                : target.image === `ui/auto/auto_${auto}` &&
                    state.screen?.name === "none"
                  ? [BAR.auto!]
                  : [])
  );
  const wait = async (ms: number) => {
    waited += ms;
  };
  const click: Game["click"] = async (point) => {
    input.push(`click ${point.x},${point.y}`);
    if (!isLoading() && !isLost("click")) {
      takesMove = true;
      clicked(point);
    }
    waited += 50;
  };
  const game: Game = {
    ...fake.game,
    click,
    clickWhenSeen: (async (target: unknown) => {
      if (JSON.stringify(target) !== JSON.stringify(MAP_BUTTON)) {
        return null;
      }
      input.push("click MAP");
      if (!isLost("click")) {
        takesKeys = true;
        state.screen = { name: "map" };
      }
      return { x: 779, y: 537 };
    }) as Game["clickWhenSeen"],
    hover: async (at) => {
      input.push(`hover ${at.x},${at.y}`);
      // The game takes one mouse move after a click, and no more until the next.
      if (takesMove && !isLost("hover")) {
        takesMove = false;
        state.mouse = { at, since: clock() };
      }
    },
    key: async (key, more) => {
      if (key === Key.ESCAPE) {
        // By the game's code it closes whatever is open.
        input.push("key escape");
        if (takesKeys && !isLost("key")) {
          state.screen = {
            name: state.screen?.name === "none" ? "game menu" : "none",
          };
        }
        return;
      }
      const ms = more?.holdTime ?? 0;
      const way = key === Key.RIGHT ? 1 : -1;
      input.push(`key ${way > 0 ? "right" : "left"}`);
      waited += ms;
      if (takesKeys && !isLost("key")) {
        state.cameraX = Math.max(
          0,
          Math.min(MOST_CAMERA_X, state.cameraX + way * ms * PX_PER_MS)
        );
      }
    },
    readText: async () => ({
      text:
        state.screen?.name === "map"
          ? `${state.selected === state.map ? "Current" : "Selected"}Map:${GAME_MAPS.get(state.selected)!.name.replaceAll(" ", "")}`
          : "",
      places: [],
    }),
    classify: async ({ regions }) =>
      regions.map((_, i) => ({
        image: null,
        score: 0,
        nonZeroPixels: WORLDS - i === worldOf(state.selected) ? 300 : 0,
      })),
    summoning: async () =>
      options.match === undefined ? NO_MATCH : options.match,
    emperor: async () => ({
      place: "fight",
      kills: 0,
      tries: 0,
      hp: options.emperorHp ?? null,
      player: { x: 0, y: 0 },
    }),
    openScreen: async () => {
      walkOn();
      return options.says === false ? null : state.screen;
    },
    whereabouts: async () => {
      walkOn();
      return options.says === false
        ? null
        : {
            map: state.map,
            // As the game's whereabouts: none over the attacks.
            screen: Object.values(OVER_ATTACKS).includes(
              state.screen?.name ?? "none"
            )
              ? null
              : state.screen,
            mineheadButton:
              state.map === TOWN
                ? {
                    at: mineheadButton(),
                    isGrown: isGrown(),
                    isUnlocked:
                      !isGrown() || options.isMineheadUnlocked !== false,
                  }
                : null,
            desk: state.map === TOWN ? { at: across(DESK) } : null,
            banner:
              state.map === CASTLE
                ? { at: across(BANNER_AT), isHeading: heading !== null }
                : null,
            drone:
              state.map === DRONE_TOWN
                ? {
                    at: drone(),
                    isHeading: heading?.to === "trap drone",
                    isBuilt: options.isDroneBuilt !== false,
                    rope: { at: droneRope(), takesClick: true },
                  }
                : null,
            attackBar: { page, pages: skills },
            isSettled: !isLoading(),
            isChangingMap: isLoading(),
            takesKeys,
            quickRef:
              state.screen?.name === "codex" && state.screen.isQuickRef
                ? [1, 5, 8]
                : null,
            auto,
            bar: BAR,
            teleport: { ...rules, left: state.left },
            stationButton:
              state.map === TOWN
                ? {
                    at: button(),
                    isGrown: isGrown(),
                    isUnlocked: !isGrown() || options.isUnlocked !== false,
                  }
                : null,
            farm:
              state.map === FARM_TOWN
                ? { at: farm(), isHeading: arrivesAtFarm !== null }
                : null,
            summoningTable:
              state.map === FARM_TOWN
                ? {
                    at: table(),
                    rope: { at: rope(), takesClick: isUp },
                  }
                : null,
            weeklyBoss: state.map === BOSS_TOWN ? { at: boss() } : null,
            trader:
              state.map === BROODNEST
                ? {
                    at: isFar ? { x: -250, y: 777 } : LEDGE,
                    isBy: away() === 0,
                    isHeading: nearerAt !== null,
                    away: away(),
                    ...(isFar && { nearer: NEARER }),
                  }
                : null,
          };
    },
  };
  const closePanels = async () => {
    input.push("close panels");
    if (takesKeys) {
      state.screen = { name: "none" };
    }
  };
  const log: string[] = [];
  return {
    state,
    input,
    log,
    clock,
    deps: {
      game,
      log: (_level: string, msg: string) => {
        log.push(msg);
      },
      wait,
      now: clock,
      closeMessage: async () => {},
      closePanels,
    },
  };
};
