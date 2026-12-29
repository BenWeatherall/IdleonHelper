// The whole loop on a stand-in for the castle, the banner and the fight, as the
// game's code has them.

import { expect, test } from "bun:test";
import { emperorOf } from "../../../game/emperor";
import type { LiveWhereabouts, Point } from "../../../game/game";
import { createFakeGame } from "../../_shared/testing/fake-game";
import type { FightDeps } from "./emperor-fight";
import { farmEmperor } from "./farm-emperor";

const AUTO = { x: 443, y: 539 };
const SPOTS: Record<string, Point> = {
  "world6/boss/banner_top": { x: 700, y: 300 },
  "world6/boss/banner_header": { x: 220, y: 90 },
  "world6/boss/banner_reset": { x: 48, y: 478 },
  "world6/boss/attempts_left": { x: 220, y: 440 },
  "world6/boss/reset_again": { x: 220, y: 440 },
  "world6/boss/boss_line": { x: 500, y: 250 },
};

type Slow = {
  hurts: number;
  heals: number;
  /** Second 100 up to here: he heals more than he is hurt. */
  risesUntil?: number;
};

type Options = {
  tries?: number;
  kills?: number;
  /** Clicks, counted from 1, that the game does not take. */
  loses?: number[];
  neverClimbs?: boolean;
  /** He throws the character out instead of dying. */
  losesFight?: boolean;
  /** Health lost each second, of 1000, and how much a hit each 5 s heals. */
  slow?: Slow;
};

const createSim = ({ tries = 5, kills = 85, ...options }: Options = {}) => {
  let t = 1_000_000;
  let map = 264;
  let isOpen = false;
  let isAsking = false;
  let auto: "on" | "off" = "off";
  let loadedAt = 0;
  let y = 400;
  let clicks = 0;
  let killAt = Number.POSITIVE_INFINITY;
  let hp = 1000;
  let seconds = 0;
  const later: { at: number; run: () => void }[] = [];
  const after = (ms: number, run: () => void) =>
    later.push({ at: t + ms, run });
  const log: string[] = [];
  const load = (to: number) => {
    loadedAt = t + 2000;
    after(1900, () => {
      map = to;
      isOpen = false;
      y = 400;
      hp = 1000;
      killAt = Number.POSITIVE_INFINITY;
    });
  };
  const near = (a: Point, b: Point, by: number) =>
    Math.abs(a.x - b.x) <= by && Math.abs(a.y - b.y) <= by;
  const isLoading = () => t < loadedAt;
  const shows = (image: string): boolean => {
    if (isLoading()) return false;
    // The bar at the bottom comes later than the map.
    if (image === `ui/auto/auto_${auto}`) return t >= loadedAt + 800;
    if (map === 266) return image === "world6/boss/boss_line";
    if (!isOpen) return image === "world6/boss/banner_top";
    return (
      image === "world6/boss/banner_header" ||
      image === "world6/boss/banner_reset" ||
      image ===
        (isAsking ? "world6/boss/reset_again" : "world6/boss/attempts_left")
    );
  };
  const strike = (slow: Slow) =>
    after(1000, () => {
      if (auto === "off" || map !== 266) return;
      seconds++;
      const isRising = seconds > 100 && seconds <= (slow.risesUntil ?? 0);
      hp -= isRising ? slow.heals / 5 - 0.5 : slow.hurts;
      if (seconds % 5 === 0) hp = Math.min(1000, hp + slow.heals);
      if (hp <= 0) killAt = t;
      else strike(slow);
    });
  const click = async (p: Point) => {
    clicks++;
    if (options.loses?.includes(clicks) || isLoading()) return;
    if (near(p, AUTO, 25)) {
      auto = auto === "on" ? "off" : "on";
      log.push(`auto ${auto}`);
      if (auto === "on" && map === 266) {
        if (options.losesFight) after(5000, () => load(264));
        else if (options.slow) strike(options.slow);
        else killAt = t + 5000;
      }
      return;
    }
    if (map === 266) {
      if (near(p, SPOTS["world6/boss/boss_line"]!, 5) && !options.neverClimbs) {
        for (let i = 1; i <= 10; i++) after(i * 200, () => (y -= 20));
      }
      if (near(p, { x: 30, y: 420 }, 5)) {
        log.push("left");
        load(264);
      }
      return;
    }
    if (!isOpen) {
      // The walk there.
      if (near(p, SPOTS["world6/boss/banner_top"]!, 5))
        after(4000, () => (isOpen = true));
    } else if (p.x > 20 && p.x < 75 && p.y > 452 && p.y < 503 && kills > 0) {
      if (isAsking) {
        kills--;
        log.push("lowered");
      }
      isAsking = !isAsking;
    } else {
      isAsking = false;
      if (p.x > 123 && p.x < 322 && p.y > 446 && p.y < 494 && tries > 0) {
        tries--;
        log.push("entered");
        load(266);
      }
    }
  };
  const fake = createFakeGame(({ image }) =>
    shows(image) ? [SPOTS[image] ?? AUTO] : []
  );
  const deps: FightDeps = {
    game: {
      ...fake.game,
      click,
      clickWhenSeen: async (target) => {
        const [seen] = await fake.game.waitFor(target);
        if (!seen) return null;
        await click(seen.point);
        return seen;
      },
      whereabouts: async () =>
        ({ auto, bar: { auto: AUTO } }) as unknown as LiveWhereabouts,
      emperor: async () =>
        emperorOf({
          map,
          menuType: 0,
          menuType2: isOpen ? 78 : 0,
          isChanging: isLoading(),
          kills,
          triesUsed: 1 - tries,
          hp,
          x: 500,
          y,
        }),
    },
    asksGame: true,
    now: () => t,
    wait: async (ms) => {
      t += Math.max(ms, 1);
      for (const step of later.filter(({ at }) => at <= t)) {
        later.splice(later.indexOf(step), 1);
        step.run();
      }
      if (t >= killAt) {
        killAt = Number.POSITIVE_INFINITY;
        kills++;
        log.push(`killed at height ${y}`);
      }
    },
  };
  const run = (attempts: number, skipReset = false) =>
    farmEmperor(deps, { skipReset, attempts });
  return {
    run,
    log,
    state: () => ({ kills, tries, map, auto }),
    fought: () => seconds,
  };
};

const ROUND = [
  "lowered",
  "entered",
  "auto on",
  "killed at height 200",
  "auto off",
  "left",
];

test("two rounds, AUTO's button coming late: each step once, in order", async () => {
  const sim = createSim();
  await sim.run(2);
  expect(sim.log).toEqual([...ROUND, ...ROUND]);
  expect(sim.state()).toEqual({ kills: 85, tries: 3, map: 264, auto: "off" });
});

test("pushing: the Showdown is not lowered", async () => {
  const sim = createSim();
  await sim.run(1, true);
  expect(sim.log).toEqual(ROUND.slice(1));
  expect(sim.state().kills).toBe(86);
});

// Of one round: banner, RESET, RESET, ENTER, the line, AUTO on, AUTO off,
// the way out.
test.each([1, 2, 3, 4, 5, 6, 7, 8, 9])(
  "click %p is lost: the same round, one try and one Showdown",
  async (lost) => {
    const sim = createSim({ loses: [lost] });
    await sim.run(1);
    expect(sim.log).toEqual(ROUND);
    expect(sim.state()).toEqual({ kills: 85, tries: 4, map: 264, auto: "off" });
  }
);

test("fewer tries than asked for: says so, before the Showdown is lowered", async () => {
  const sim = createSim({ tries: 1 });
  await expect(sim.run(3)).rejects.toThrow(
    "No tries left today, after 1 of 3 fights"
  );
  expect(sim.log).toEqual(ROUND);
});

test("the lowest Showdown is fought without lowering it", async () => {
  const sim = createSim({ kills: 0 });
  await sim.run(1);
  expect(sim.log).toEqual(ROUND.slice(1));
});

test("a fight that is lost is no kill", async () => {
  const sim = createSim({ losesFight: true });
  await expect(sim.run(1)).rejects.toThrow("ended without a kill");
});

test("he heals as fast as he is hurt: out by the portal, and no other try", async () => {
  const sim = createSim({ slow: { hurts: 4, heals: 20 } });
  await expect(sim.run(3)).rejects.toThrow("no new low of his health");
  expect(sim.log).toEqual([
    "lowered",
    "entered",
    "auto on",
    "auto off",
    "left",
  ]);
  expect(sim.state()).toEqual({ kills: 84, tries: 4, map: 264, auto: "off" });
  expect(sim.fought()).toBeGreaterThanOrEqual(1800);
  expect(sim.fought()).toBeLessThan(1820);
});

// AUTO off and the portal are the seventh and eighth of the round.
test.each([7, 8, 9])(
  "click %p is lost on the way out of such a fight",
  async (lost) => {
    const sim = createSim({
      slow: { hurts: 4, heals: 20 },
      loses: [lost],
    });
    await expect(sim.run(3)).rejects.toThrow("The fight was left");
    expect(sim.state()).toMatchObject({ tries: 4, map: 264, auto: "off" });
  }
);

test("a slow fight that is being won goes on for as long as it takes", async () => {
  // Down by 1 of 1000 every 5 s.
  const sim = createSim({ slow: { hurts: 4.2, heals: 20 } });
  await sim.run(1);
  expect(sim.log).toEqual(ROUND);
  expect(sim.fought()).toBeGreaterThan(3600);
});

test("twenty minutes without a new low are no reason to leave a fight", async () => {
  const sim = createSim({ slow: { hurts: 6, heals: 20, risesUntil: 1200 } });
  await sim.run(1);
  expect(sim.log).toEqual(ROUND);
});

test("a line that is not reached does not waste the try", async () => {
  const sim = createSim({ neverClimbs: true });
  await sim.run(1);
  expect(sim.log).toContain("killed at height 400");
});
