// A stand-in for the traps of the game: its panels, and what a click does at
// each place, as the game's code has it (docs/game-data/trapping.md).

import type {
  ClickOptions,
  Game,
  LiveTraps,
  Point,
  Target,
} from "../../../../game/game";
import { type RawTraps, trapsOf } from "../../../../game/traps";
import { createFakeGame } from "../../../_shared/testing/fake-game";

const KINDS = [
  "froge",
  "crabbo",
  "scorpie",
  "mousey",
  "owlio",
  "pingy",
  "bunny",
  "dung_beat",
  "honker",
  "blobfish",
  "tuttle",
];
const BOXES = [
  "cardboard",
  "silkskin",
  "wooden",
  "natural",
  "steel",
  "meaty",
  "royal",
];
const SECONDS = [
  [1200, 3600, 28800, 72000],
  [1200, 3600, 28800, 72000, 144000],
  [10800, 216000, 432000],
  [28800, 72000, 158000, 518000],
  [10800, 216000, 432000, 72000],
  [3600, 36000, 108000, 720000],
  [1200, 3600, 36000, 144000, 576000, 2419000],
];
const DRONE: Point = { x: 697, y: 187 };

export type SimOptions = {
  /** Traps of each character, and how many fit. */
  placed: number[];
  fits: number[];
  ready?: number;
  unlocked?: number;
  lastPage?: number;
  /** Input number n (from 1) that the game loses. */
  loses?: (n: number) => boolean;
  /** Reads that get no answer. */
  isSilent?: (input: number) => boolean;
  /** Images are found this far off. */
  imagesOff?: number;
  /** Eagle Eye turns to deleting by itself when it opens. */
  opensDeleting?: boolean;
};

export const createTrapSim = (options: SimOptions) => {
  const { placed, fits } = options;
  const raw = {
    menuType: 0,
    menuType2: 0,
    camera: { x: 345, y: 9 },
    origin: { x: 754, y: 101 },
    critter: -1,
    unlocked: options.unlocked ?? 11,
    character: 2,
    page: 1,
    lastPage: options.lastPage ?? 6,
    deletes: 0,
  };
  let ready = options.ready ?? 0;
  let timer = -1;
  let inputs = 0;
  const sent: string[] = [];
  const kinds: string[] = [];
  let deleted = 0;

  const state = (): LiveTraps =>
    trapsOf({
      ...raw,
      seconds: SECONDS[raw.page]!,
      traps: placed.map((n, i) => ({ placed: n, ready: i === 0 ? ready : 0 })),
    } satisfies RawTraps)!;

  const clickOnce = ({ x, y }: Point): void => {
    const { panel, buttons } = state();
    const isOn = (
      box:
        | { left: number; right: number; top: number; bottom: number }
        | undefined
    ) =>
      box !== undefined &&
      x >= box.left &&
      x <= box.right &&
      y >= box.top &&
      y <= box.bottom;
    if (panel === "eagle eye" && isOn(buttons.all)) {
      if (raw.deletes === 1) {
        deleted += placed.reduce((a, b) => a + b, 0);
        placed.fill(0);
        ready = 0;
      } else {
        ready = 0;
      }
      return;
    }
    if (panel === "drone") {
      const critter = buttons.critters.findIndex(isOn);
      if (critter >= 0) raw.critter = critter;
      else if (isOn(buttons.back))
        raw.character = Math.max(0, raw.character - 1);
      else if (isOn(buttons.next))
        raw.character = Math.min(placed.length - 1, raw.character + 1);
      else if (isOn(buttons.place) && raw.critter >= 0) {
        raw.menuType2 = 25;
        timer = -1;
      } else if (isOn(buttons.delete)) {
        raw.menuType2 = 32;
        raw.deletes = 1;
      }
      return;
    }
    if (panel === "boxes") {
      const time = buttons.timers.findIndex(isOn);
      if (time >= 0) {
        if (timer !== time) timer = time;
        else if (placed[raw.character]! < fits[raw.character]!) {
          placed[raw.character]!++;
          kinds.push(
            `${raw.character}: ${KINDS[raw.critter]} ${SECONDS[raw.page]![time]}`
          );
        }
      } else if (isOn(buttons.back)) raw.page = Math.max(0, raw.page - 1);
      else if (isOn(buttons.next))
        raw.page = Math.min(raw.lastPage, raw.page + 1);
      else if (Math.abs(x - DRONE.x) < 20 && Math.abs(y - DRONE.y) < 20)
        raw.menuType2 = 41;
      return;
    }
    if (Math.abs(x - DRONE.x) < 20 && Math.abs(y - DRONE.y) < 20)
      raw.menuType2 = 41;
  };

  const sees = ({ image }: Target): Point[] => {
    const { panel, buttons, character, page } = state();
    const name = image.replace("trapping/trapping_", "");
    const middle = (box?: {
      left: number;
      right: number;
      top: number;
      bottom: number;
    }): Point[] =>
      box
        ? [
            {
              x: (box.left + box.right) / 2 + (options.imagesOff ?? 0),
              y: (box.top + box.bottom) / 2,
            },
          ]
        : [];
    if (name === "drone") return [DRONE];
    if (panel === "eagle eye") {
      return (name === "trash_all" && raw.deletes === 1) ||
        (name === "collect_all" && raw.deletes === 0)
        ? middle(buttons.all)
        : [];
    }
    if (panel === "boxes") {
      if (name === "trap_back" && page > 0) return middle(buttons.back);
      if (name === "trap_next" && page < raw.lastPage)
        return middle(buttons.next);
      return name === `trap_${BOXES[page]}`
        ? buttons.timers.flatMap(middle)
        : [];
    }
    if (panel === "drone") {
      if (name === "char_back" && character > 0) return middle(buttons.back);
      if (name === "char_next" && character < placed.length - 1)
        return middle(buttons.next);
      if (name === "place_trap" && raw.critter >= 0)
        return middle(buttons.place);
      if (name === "delete_trap") return middle(buttons.delete);
      const critter = KINDS.indexOf(name.replace("critter_", ""));
      return critter >= 0 ? middle(buttons.critters[critter]) : [];
    }
    return [];
  };

  const click = async (point: Point, how?: ClickOptions) => {
    inputs++;
    const { panel } = state();
    sent.push(
      `${panel}${raw.deletes === 1 && panel === "eagle eye" ? " deleting" : ""} ${point.x},${point.y}`
    );
    if (options.loses?.(inputs)) return;
    for (let i = 0; i < (how?.times ?? 1); i++) clickOnce(point);
  };
  const base = createFakeGame().game;
  const look = async (target: Target) =>
    sees(target).map((point) => ({ point, score: 1 }));
  const game = {
    ...base,
    look,
    waitFor: look,
    click,
    clickWhenSeen: async (target: Target, how?: { click?: ClickOptions }) => {
      const point = sees(target)[0];
      if (!point) return null;
      await click(point, how?.click);
      return { point, score: 1 };
    },
    key: async () => {
      inputs++;
      sent.push("escape");
      raw.menuType = 0;
      raw.menuType2 = 0;
      raw.deletes = 0;
    },
    traps: async () => (options.isSilent?.(inputs) ? null : state()),
  } as unknown as Game;
  return {
    game,
    raw,
    placed,
    kinds,
    sent,
    openEagleEye: () => {
      raw.menuType = 6;
      raw.menuType2 = 32;
      raw.deletes = options.opensDeleting ? 1 : 0;
    },
    deleted: () => deleted,
    ready: () => ready,
  };
};
