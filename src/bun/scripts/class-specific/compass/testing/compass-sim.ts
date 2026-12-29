// A stand-in for the Compass that follows the game's code: where a press and
// its release are decides what is chosen, moved or bought, whatever the Script
// meant to do. All places in here are the game's own 960x540.

import { compassOf, type RawCompass } from "../../../../game/compass";
import type { ClickOptions, Game, Point } from "../../../../game/game";
import { createFakeGame } from "../../../_shared/testing/fake-game";
import { COMPASS_PLACES } from "./compass-places";

export type CompassSimOptions = {
  pan?: [number, number];
  zoom?: number;
  selected?: number;
  locked?: number[];
  most?: Record<number, number>;
  /** Levels that can still be paid for. */
  budget?: number;
  /** Inputs, counted from 1, that the game does not take. */
  loses?: (input: number) => boolean;
  /** Drags the game sees only the press and the release of. */
  dragsWithoutMove?: (input: number) => boolean;
  /** Only this many of a lot of clicks land. */
  lands?: (times: number, input: number) => number;
  imagesOff?: number;
  closesAfter?: number;
  silentAfter?: number;
};

const has = (l: number, r: number, t: number, b: number, { x, y }: Point) =>
  x >= l && x <= r && y >= t && y <= b;
const clamp = (low: number, value: number, high: number) =>
  Math.max(low, Math.min(high, value));

export const createCompassSim = (options: CompassSimOptions = {}) => {
  const levels = COMPASS_PLACES.map((_, i) => i);
  const most = levels.map((_, i) => options.most?.[i] ?? 9999);
  const unlocked = levels.filter((i) => !options.locked?.includes(i));
  let [panX, panY] = options.pan ?? [-186, -329];
  let zoom = options.zoom ?? 1;
  let selected = options.selected ?? -1;
  let budget = options.budget ?? 1000;
  let isOpen = true;
  let inputs = 0;
  const bought: number[] = [];

  const corner = (i: number) => ({
    x: Math.round(panX + COMPASS_PLACES[i]![0] * zoom),
    y: Math.round(panY + COMPASS_PLACES[i]![1] * zoom),
  });
  const edge = () => 28 * (1 - zoom);
  const shown = (i: number) => {
    const { x, y } = corner(i);
    const at = {
      x: clamp(185 - edge(), x, 835 + edge()),
      y: clamp(44 - edge(), y, 407 + edge()),
    };
    return { ...at, off: Math.abs(at.x - x) + Math.abs(at.y - y) };
  };
  const panel = () => {
    if (selected < 0) return null;
    // The game goes by the middle of the picture here (seen live).
    const x = shown(selected).x + 28;
    const y = shown(selected).y + 28;
    const right = x + 31 * zoom + 5;
    return {
      x: right > 573 ? x + 31 * (1 - zoom) - 355 : right,
      y: clamp(43, y - 82, 300),
    };
  };
  const onPanel = (p: Point) => {
    const at = panel();
    return at !== null && has(at.x, at.x + 319, at.y, at.y + 164, p);
  };
  const press = (p: Point) => has(186, 891, 10, 464, p) && !onPanel(p);
  const release = (p: Point, wasPressed: boolean) => {
    const at = panel();
    if (!has(175, 905, 0, 540, p)) {
      isOpen = wasPressed;
    } else if (at !== null && onPanel(p)) {
      if (
        has(at.x + 200, at.x + 312, at.y + 110, at.y + 160, p) &&
        budget > 0 &&
        levels[selected]! < most[selected]!
      ) {
        budget--;
        levels[selected]!++;
        bought.push(selected);
      }
    } else if (wasPressed) {
      if (has(864, 902, 0, 32, p)) {
        isOpen = false;
        return;
      }
      const old = selected;
      const hit = unlocked.find((i) => {
        const { x, y, off } = shown(i);
        const r = 33 * zoom;
        return (
          off < 18 && has(x + 28 - r, x + 28 + r, y + 28 - r, y + 28 + r, p)
        );
      });
      selected = hit === undefined || hit === old ? -1 : hit;
    }
  };
  const own = ({ x, y }: Point) => ({ x, y: y - 32 });

  const state = () => {
    const raw: RawCompass = {
      menuType: 6,
      menuType2: isOpen && inputs < (options.closesAfter ?? Infinity) ? 76 : 0,
      selected,
      zoom,
      mouse: 0,
      pan: [panX, panY],
      drag: [0, 0],
      unlocked,
      levels: [...levels],
      most,
      x: COMPASS_PLACES.map(([x]) => x),
      y: COMPASS_PLACES.map(([, y]) => y),
    };
    return compassOf(raw)!;
  };
  /** False when the game does not take this input. */
  const takes = () => {
    inputs++;
    return !options.loses?.(inputs);
  };

  const fake = createFakeGame((target) => {
    const at = panel();
    const isOff =
      selected >= 0 && (budget <= 0 || levels[selected]! >= most[selected]!);
    const image = isOff
      ? "compass/compass_upgrade_off"
      : "compass/compass_upgrade";
    return at !== null && target.image === image
      ? [{ x: at.x + 256 + (options.imagesOff ?? 0), y: at.y + 135 + 32 }]
      : [];
  });
  const game: Game = {
    ...fake.game,
    compass: async () =>
      inputs >= (options.silentAfter ?? Infinity) ? null : state(),
    click: async (point: Point, how?: ClickOptions) => {
      if (!takes()) return;
      const times = how?.times ?? 1;
      for (let i = 0; i < (options.lands?.(times, inputs) ?? times); i++) {
        release(own(point), press(own(point)));
      }
    },
    drag: async (from: Point, to: Point) => {
      if (!takes()) return;
      const wasPressed = press(own(from));
      if (wasPressed && !options.dragsWithoutMove?.(inputs)) {
        selected = -1;
        panX = clamp(-3000, panX + to.x - from.x, 900);
        panY = clamp(-1380, panY + to.y - from.y, 490);
        return;
      }
      release(own(to), wasPressed);
    },
    scroll: async (_, delta, how) => {
      if (!takes()) return;
      zoom = clamp(
        0.4,
        Math.round(10 * zoom + (how?.times ?? 1) * Math.sign(delta)) / 10,
        1
      );
      selected = -1;
    },
  };
  return { game, levels, bought, state, inputs: () => inputs };
};
