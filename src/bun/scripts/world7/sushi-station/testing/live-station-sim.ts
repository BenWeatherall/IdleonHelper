// The open Sushi Station as the game plays it: clicks and drags change its own
// state by the areas in the game's code (N.js), and the screen and the debug
// port are answered from that state.

import {
  type Board,
  COLUMNS,
  contextFromSave,
  parseBoard,
} from "@/shared/sushi/board";
import { fuelCost } from "@/shared/sushi/optimizer";
import { drag as dragOn, slotMove } from "@/shared/sushi/rules";
import { idAt, SHOP_ROWS } from "@/shared/sushi/upgrades";
import type { RawJson } from "@/types/raw-json";
import type {
  Game,
  LiveSushi,
  Point,
  ReadSlotsRequest,
  SlotsRead,
} from "../../../../game/game";
import type { RecordedLook } from "../../../../game/recording";
import type { SaveSnapshot } from "../../../../save/save-holder";
import { createFakeGame } from "../../../_shared/testing/fake-game";
import { slotPositions } from "../board-reader";
import { firesReadRequest } from "../fires";
import { FUEL_BAR_REQUEST } from "../fuel-bar";
import { FUEL_TEXT_REQUEST } from "../fuel-text";
import { slotsOfLive } from "../live";
import { shakerPanelRequest } from "../shakers";
import { SCROLL_HANDLE, scrollPoint, SHOP_SCROLLBAR } from "../shop";
import {
  GLOVE_REQUEST,
  STATION_TABS,
  type StationTab,
  TAB_POINTS,
  TAB_REQUEST,
  TIER_VISION,
} from "../station";
import {
  bucksTextLook,
  firesLook,
  fireColumnLook,
  fuelBarLook,
  fuelTextLook,
  gloveLook,
  panelLook,
  tabLook,
  TIER_BUTTON,
} from "./sushi-recording";

const PANEL = { h: 64, s: 84, v: 70 };
const TITLE_BAR = 32;
const MAX_TOP_ROW = 40;
const TABS: readonly StationTab[] = ["sushi", "upgrade", "bonus"];

export type StationSimOptions = {
  rows: readonly string[];
  upgrades?: Record<number, number>;
  highestTierEver?: number;
  fires?: readonly number[];
  fuel?: number;
  bucks?: number;
  /** The Cook tier the fuel bar shows. */
  cookTier?: number;
  shakers?: readonly [number, number, number];
  research?: number;
  /** False: the debug port is shut, or the game does not tell. */
  tells?: boolean;
  /** Inputs the game does not take, counted from 1. */
  loses?: readonly number[];
  /** Drags the game does not take, counted from 1 among the drags. */
  losesDrags?: readonly number[];
  /** What the screen shows in place of the Board the game has. */
  shows?: (board: SlotsRead) => SlotsRead;
  /** Changes the station right after input number `n` was sent. */
  after?: (n: number, live: LiveSushi) => void;
};

const resultOf = (look: RecordedLook): SlotsRead => {
  if (look.op !== "readSlots") {
    throw new Error("not a readSlots");
  }
  return look.result;
};

const at = (request: ReadSlotsRequest, of: ReadSlotsRequest): boolean =>
  request.positions.length === of.positions.length &&
  request.positions[0]!.x === of.positions[0]!.x &&
  request.positions[0]!.y === of.positions[0]!.y;

export const createStationSim = (options: StationSimOptions) => {
  const start = parseBoard(options.rows);
  const owned = start.positions.filter((p) => p.kind === "slot").length;
  const live: LiveSushi = {
    isOpen: true,
    tab: "sushi",
    isMoveOn: false,
    isHolding: false,
    isTierVisionOn: true,
    isDoublerOn: false,
    topRow: null,
    research: options.research ?? 40,
    sushi: [
      [],
      [],
      Array.from({ length: 50 }, (_, id) =>
        id === 0 ? owned - 10 : (options.upgrades?.[id] ?? 0)
      ),
      Array.from({ length: COLUMNS }, (_, c) => options.fires?.[c] ?? 1),
      [
        options.fuel ?? 0,
        0,
        0,
        options.bucks ?? 0,
        (options.cookTier ?? 1) - 1,
        ...(options.shakers ?? [0, 0, 0]),
        0,
      ],
      Array.from({ length: 100 }, (_, t) =>
        t < (options.highestTierEver ?? 1) ? 0 : -1
      ),
      Array.from({ length: 100 }, () => 0),
      Array.from({ length: 100 }, () => 0),
    ],
  };
  const { sushi } = live;
  const board = (): Board => ({
    positions: sushi[1]!.map((plate, i) =>
      plate < 0
        ? { kind: "locked" }
        : {
            kind: "slot",
            plate,
            sushi: sushi[0]![i]! < 0 ? null : sushi[0]![i]! + 1,
          }
    ),
    fires: sushi[3]!,
  });
  const keep = ({ positions }: Board): void => {
    sushi[0] = positions.map((p) =>
      p.kind === "slot" && typeof p.sushi === "number" ? p.sushi - 1 : -1
    );
    sushi[1] = positions.map((p) => (p.kind === "slot" ? p.plate : -1));
  };
  keep(start);
  const context = () =>
    contextFromSave({ upgrades: sushi[2]!, discovery: sushi[5]! }, board());
  /** The game's own scroll: the handle follows the mouse. */
  let topRow = 0;
  const stats = sushi[4]!;

  const press = ({ x, y: frameY }: Point): void => {
    const y = frameY - TITLE_BAR;
    const isIn = (x0: number, x1: number, y0: number, y1: number) =>
      x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const tab = TABS.findIndex((_, i) =>
      isIn(750 + 69 * i, 819 + 69 * i, 0, 48)
    );
    if (tab >= 0) {
      live.tab = TABS[tab]!;
      if (live.tab === "bonus") {
        // One level a pass; the passes here take no time.
        sushi[6]!.fill(0);
      }
      return;
    }
    if (live.tab === "upgrade") {
      if (isIn(81, 157, 5, 39)) {
        live.isDoublerOn = !live.isDoublerOn;
      } else if (isIn(708, 747, 22, 411)) {
        const handle = Math.max(36, Math.min(379, y - SHOP_SCROLLBAR.grab));
        topRow = Math.floor((MAX_TOP_ROW * (handle - 36)) / 343);
      } else {
        const row = [0, 1, 2, 3, 4, 5].findIndex((i) =>
          isIn(606, 711, 38 + 61 * i, 91 + 61 * i)
        );
        if (row >= 0 && topRow + row < SHOP_ROWS && stats[3]! >= 1) {
          sushi[2]![idAt(topRow + row)]! += 1;
          stats[3]! -= 1;
        }
      }
      return;
    }
    const column = Array.from({ length: COLUMNS }, (_, c) => c).find((c) =>
      isIn(26 + 47 * c, 72 + 47 * c, 410, 462)
    );
    const shaker = [0, 1, 2].find((i) =>
      isIn(810 + 48 * i, 857 + 48 * i, 87, 148)
    );
    if (isIn(171, 226, 0, 32)) {
      live.isTierVisionOn = !live.isTierVisionOn;
    } else if (isIn(749, 807, 87, 148)) {
      live.isMoveOn = !live.isMoveOn;
    } else if (isIn(752, 800, 149, 192)) {
      stats[4] = (stats[4]! + 1) % highest();
    } else if (isIn(909, 956, 152, 195)) {
      const free = sushi[1]!.findIndex((p, i) => p >= 0 && sushi[0]![i]! < 0);
      const cost = fuelCost(stats[4]! + 1);
      if (free >= 0 && stats[0]! >= cost) {
        stats[0]! -= cost;
        sushi[0]![free] = stats[4]!;
      }
    } else if (shaker !== undefined && stats[5 + shaker]! >= 1) {
      stats[5 + shaker]! -= 1;
    } else if (column !== undefined && sushi[3]![column]! >= 0) {
      sushi[3]![column] = (sushi[3]![column]! + 1) % (firesOwned() + 1);
    }
  };
  const highest = () => sushi[5]!.filter((d) => d >= 0).length;
  const firesOwned = () => [27].filter((id) => sushi[2]![id]! > 0).length;

  const slotAt = (point: Point): number =>
    slotPositions().findIndex((p) => p.x === point.x && p.y === point.y);
  const pull = (from: number, to: number): void => {
    if (live.tab !== "sushi") {
      return;
    }
    const outcome = live.isMoveOn
      ? slotMove(board(), from, to)
      : dragOn(board(), context(), from, to);
    if (outcome.kind !== "refused") {
      keep(outcome.board);
    }
  };

  const input: string[] = [];
  let drags = 0;
  const send = (what: string, act: () => void): void => {
    input.push(what);
    if (!options.loses?.includes(input.length)) {
      act();
    }
    options.after?.(input.length, live);
  };

  const readSlots = (request: ReadSlotsRequest): SlotsRead => {
    if (at(request, TAB_REQUEST)) {
      return resultOf(tabLook(live.tab));
    }
    if (at(request, GLOVE_REQUEST)) {
      return resultOf(
        gloveLook(sushi[2]![42]! < 1 ? "absent" : live.isMoveOn ? "on" : "off")
      );
    }
    if (at(request, FUEL_BAR_REQUEST)) {
      return resultOf(fuelBarLook(stats[4]! + 1));
    }
    if (at(request, firesReadRequest())) {
      return resultOf(firesLook(sushi[3]!));
    }
    if (at(request, shakerPanelRequest())) {
      return resultOf(panelLook([stats[5]!, stats[6]!, stats[7]!]));
    }
    if (request.positions.length === slotPositions().length) {
      const shown = slotsOfLive(live, PANEL);
      return options.shows?.(shown) ?? shown;
    }
    const column = sushi[3]!.findIndex((_, c) => at(request, firesColumn(c)));
    return resultOf(fireColumnLook(column, sushi[3]![column]!));
  };

  const seen = (point: Point) => [{ point, score: 1 }];
  const look = (target: unknown): object => {
    if (target === STATION_TABS) {
      return { sushiTab: seen(TAB_POINTS.sushi), upgradeTab: [] };
    }
    if (target === TIER_VISION) {
      return live.isTierVisionOn
        ? { tiersOn: seen(TIER_BUTTON), tiersOff: [] }
        : { tiersOn: [], tiersOff: seen(TIER_BUTTON) };
    }
    return target === SCROLL_HANDLE ? seen(scrollPoint(topRow)) : [];
  };

  const { game: inner } = createFakeGame();
  const game: Game = {
    ...inner,
    look: (async (target: unknown) => look(target)) as Game["look"],
    waitFor: (async (target: unknown) => look(target)) as Game["waitFor"],
    readSlots: async (request) => readSlots(request),
    readText: async (request) => {
      const text =
        request === FUEL_TEXT_REQUEST
          ? fuelTextLook(String(Math.floor(stats[0]!)))
          : bucksTextLook(null);
      if (text.op !== "readText") {
        throw new Error("not a readText");
      }
      return text.result;
    },
    click: async (point, clickOptions) => {
      for (let i = 0; i < (clickOptions?.times ?? 1); i++) {
        send(`click ${point.x},${point.y}`, () => press(point));
      }
    },
    drag: async (from, to) => {
      const isLost = options.losesDrags?.includes(++drags) === true;
      send(`drag ${slotAt(from)}>${slotAt(to)}`, () => {
        if (!isLost) {
          pull(slotAt(from), slotAt(to));
        }
      });
    },
    sushi: async () =>
      options.tells === false
        ? null
        : structuredClone({
            ...live,
            topRow: live.tab === "upgrade" ? topRow : null,
          }),
  };

  /** A Save written before anything here happened: other sushi, no fuel. */
  const snapshot = (
    over: Partial<Record<number, unknown>> = {}
  ): SaveSnapshot => ({
    save: {
      data: {
        Sushi: JSON.stringify(sushi.map((part, i) => over[i] ?? part)),
        Lv0_0: JSON.stringify(
          Array.from({ length: 25 }, (_, i) => (i === 20 ? live.research : 0))
        ),
      },
    } as unknown as RawJson,
    lastUpdated: null,
    receivedAt: Date.now() - 60_000,
    fromCache: false,
  });

  return { game, live, input, board, snapshot };
};

const firesColumn = (column: number): ReadSlotsRequest => {
  const look = fireColumnLook(column, 0);
  if (look.op !== "readSlots") {
    throw new Error("not a readSlots");
  }
  return look.request;
};
