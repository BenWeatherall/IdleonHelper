import { expect, test } from "bun:test";
import { bossOf } from "../../../game/boss";
import type { Game, LiveWhereabouts, Point } from "../../../game/game";
import { createCancellationToken } from "../../../utils/cancellation-token";
import { createFakeGame } from "../../_shared/testing/fake-game";
import { farmByData } from "./farm-by-data";
import { farmByImages } from "./farm-by-images";

const TIMES = { lootMs: 10, noDamageMs: 400, clickShowsMs: 500, silentMs: 400 };
const FIGHT_MS = 150;
const LOAD_MS = 120;

const AUTO = { x: 443, y: 539 };

type Options = {
  at?: "door" | "room";
  keys?: number;
  /** Clicks, counted from 1, that the game does not take. */
  loses?: (click: number) => boolean;
  noImage?: boolean;
  /** The boss of this fight is never hurt. */
  stuckAt?: number;
  leavesAt?: number;
  silentAt?: number;
  /** How the player has AUTO. Off, the boss takes no damage. */
  auto?: "on" | "off";
  /** The game cannot be asked for AUTO: its button is all there is. */
  onlyImages?: boolean;
  /** How long after a room loads the AUTO button is not seen yet. */
  autoFadeMs?: number;
};

/** The boss's door and room as the game's code has them. */
const createSim = ({ at = "room", keys = 1000, ...options }: Options = {}) => {
  let map = at === "door" ? 27 : 29;
  let fights = at === "door" ? 0 : 1;
  let startedAt = Date.now();
  let isPressed = false;
  let clicks = 0;
  let auto = options.auto ?? "on";
  let autoAt = 0;
  let autoClicks = 0;
  let gemKills = 0;
  let deadAt = 0;
  const isLoading = () => Date.now() < startedAt;
  const age = () =>
    auto === "on" ? Date.now() - Math.max(startedAt, autoAt) : 0;
  const isDead = () =>
    map === 29 &&
    fights !== options.stuckAt &&
    (deadAt === fights || age() >= FIGHT_MS);
  const load = () => {
    isPressed = true;
    keys -= 5;
    startedAt = Date.now() + LOAD_MS;
    setTimeout(() => {
      map = 29;
      isPressed = false;
      fights++;
    }, LOAD_MS);
  };
  const read = () => {
    if (fights === options.silentAt || (isLoading() && !isPressed)) return null;
    return bossOf({
      map: fights === options.leavesAt ? 1 : map,
      menuType: 0,
      menuType2: map === 27 ? 16 : 0,
      hp: fights === options.stuckAt ? 900 : Math.max(0, FIGHT_MS - age()),
      isDead: isPressed || isDead() ? 1 : 0,
      strip: isPressed || isDead() ? 2 : 0,
      wasPressed: isPressed ? 1 : 0,
      stripX: 0,
      doorX: 471,
      doorY: 33,
      keys: [keys, 0, 0, 0, 0],
      costs: [5, 0, 0, 0, 0],
    });
  };
  const click = async ({ x, y }: Point) => {
    if (Math.abs(x - AUTO.x) < 30 && Math.abs(y - AUTO.y) < 30) {
      autoClicks++;
      // The kill stands, also when AUTO goes off after it.
      if (isDead()) deadAt = fights;
      auto = auto === "on" ? "off" : "on";
      autoAt = Date.now();
      return;
    }
    clicks++;
    if (options.loses?.(clicks)) return;
    if (map === 27) {
      if (x > 580 && x < 676 && y > 143 && y < 195 && keys >= 5 && !isPressed) {
        gemKills += 4;
        load();
      }
      return;
    }
    if (y > 65 && y < 121) {
      gemKills += 4;
      if (isDead() && !isPressed && keys >= 5 && x > 141 && x < 286) load();
    }
  };
  const fake = createFakeGame(({ image }) => {
    const isFading = Date.now() - startedAt < (options.autoFadeMs ?? 0);
    if (image === `ui/auto/auto_${auto}` && !isPressed && !isFading)
      return [AUTO];
    if (options.noImage || isPressed) return [];
    if (image === "general/boss_enter" && map === 27)
      return [{ x: 626, y: 170 }];
    return image === "general/repeat" && isDead() ? [{ x: 215, y: 95 }] : [];
  });
  const look = fake.game.look;
  const waitFor = (async (target: never, how?: { timeoutMs?: number }) => {
    for (const end = Date.now() + (how?.timeoutMs ?? 100); ;) {
      const seen = (await look(target)) as unknown as Point[];
      if (seen.length > 0 || Date.now() >= end) return seen;
      await Bun.sleep(10);
    }
  }) as unknown as Game["waitFor"];
  const whereabouts = async () =>
    options.onlyImages
      ? null
      : ({ auto, bar: { auto: AUTO } } as unknown as LiveWhereabouts);
  const game: Game = {
    ...fake.game,
    waitFor,
    whereabouts,
    boss: async () => read(),
    click,
  };
  const kills: number[] = [];
  const run = (total: number, farm = farmByData) =>
    farm(
      { game, token: createCancellationToken() },
      total,
      (n) => kills.push(n),
      TIMES
    );
  return {
    run,
    kills,
    clicks: () => clicks,
    fights: () => fights,
    gemKills: () => gemKills,
    auto: () => auto,
    autoClicks: () => autoClicks,
  };
};

test("repeats the fight, and does not start one more at the end", async () => {
  const sim = createSim();
  await sim.run(3);
  expect(sim.kills).toEqual([1, 2, 3]);
  expect([sim.fights(), sim.clicks(), sim.gemKills()]).toEqual([3, 2, 8]);
}, 10_000);

test("starts from the boss's door", async () => {
  const sim = createSim({ at: "door" });
  await sim.run(2);
  expect(sim.kills).toEqual([1, 2]);
  expect([sim.fights(), sim.gemKills()]).toEqual([2, 8]);
}, 10_000);

test("a lost click is sent again, and is not taken for a fight", async () => {
  const sim = createSim({ loses: (n) => n === 1 });
  await sim.run(2);
  expect([sim.fights(), sim.clicks(), sim.gemKills()]).toEqual([2, 2, 4]);
}, 15_000);

test("out of keys: stops and says so, without a click that uses up gem kills", async () => {
  const sim = createSim({ keys: 7 });
  await expect(sim.run(5)).rejects.toThrow(
    "Out of boss keys: a fight costs 5, 2 are left, after 2 of 5 fights"
  );
  expect([sim.fights(), sim.gemKills()]).toEqual([2, 4]);
}, 10_000);

test("the button is not where the game has it: no click", async () => {
  const sim = createSim({ noImage: true });
  await expect(sim.run(2)).rejects.toThrow("Repeat button is not seen");
  expect(sim.clicks()).toBe(0);
}, 10_000);

test("clicks that never land: gives up after three, and says so", async () => {
  const sim = createSim({ loses: () => true });
  await expect(sim.run(2)).rejects.toThrow(
    "clicked 3 times and started no fight, after 1 of 2 fights"
  );
  expect(sim.clicks()).toBe(3);
}, 20_000);

test("a boss that takes no damage, a left room and a silent game are told apart", async () => {
  await expect(createSim({ stuckAt: 2 }).run(3)).rejects.toThrow(
    "took no damage"
  );
  await expect(createSim({ leavesAt: 1 }).run(3)).rejects.toThrow(
    "no longer in the boss room, after 0 of 3"
  );
  await expect(createSim({ silentAt: 1 }).run(3)).rejects.toThrow(
    "no longer tells"
  );
}, 20_000);

test("AUTO off: turned on for the fights, and off again after the last", async () => {
  const sim = createSim({ at: "door", auto: "off" });
  await sim.run(2);
  expect(sim.kills).toEqual([1, 2]);
  expect([sim.auto(), sim.autoClicks()]).toEqual(["off", 2]);
}, 10_000);

// Seen live: the game told of AUTO at once, its button came later.
test("AUTO off, and its button not there yet: waits for it", async () => {
  const sim = createSim({ at: "door", auto: "off", autoFadeMs: 600 });
  await sim.run(1);
  expect(sim.kills).toEqual([1]);
  expect([sim.auto(), sim.autoClicks()]).toEqual(["off", 2]);
}, 10_000);

test("AUTO on: its button is left alone", async () => {
  const sim = createSim({ at: "door" });
  await sim.run(2);
  expect([sim.auto(), sim.autoClicks()]).toEqual(["on", 0]);
}, 10_000);

test("by images: AUTO is turned on and off again too", async () => {
  const sim = createSim({ auto: "off", onlyImages: true });
  await sim.run(2, farmByImages);
  expect(sim.kills).toEqual([1, 2]);
  expect([sim.auto(), sim.autoClicks()]).toEqual(["off", 2]);
}, 15_000);

test("by images: repeats, sends a lost click again", async () => {
  const sim = createSim({ loses: (n) => n === 1 });
  await sim.run(2, farmByImages);
  expect(sim.kills).toEqual([1, 2]);
  expect([sim.fights(), sim.clicks()]).toEqual([2, 2]);
}, 15_000);

test("by images: no longer stops in silence", async () => {
  await expect(createSim({ stuckAt: 1 }).run(2, farmByImages)).rejects.toThrow(
    "did not show up"
  );
  await expect(createSim({ keys: 0 }).run(2, farmByImages)).rejects.toThrow(
    "started no fight, after 1 of 2 fights"
  );
}, 20_000);
