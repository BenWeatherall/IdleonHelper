// The ways out of the Game-nodes: what forbids one, and what is put right
// first. That each leads back to its map is tested in go-to.test.ts.

import { describe, expect, test } from "bun:test";
import type { Game, LiveSummoning, LiveSushi } from "../../../game/game";
import { ATTACK, PANEL } from "../../world7/minehead/looks";
import { createTownSim, NO_MATCH } from "../testing/town-sim";
import { goTo } from "./go-to";

const TOWN_6 = 250;
const TOWN_7 = 300;
const EMPERORS_FIGHT = 266;

const BLANK = { h: 64, s: 84, v: 70 };
/** Reads each point as one of these colours, in turn. */
const readsAs =
  (
    colours: readonly { h: number; s: number; v: number }[]
  ): Game["readSlots"] =>
  async ({ positions }) => ({
    slots: positions.map((_, i) => ({
      value: null,
      best: 99,
      nextBest: 99,
      nearest: 0,
      hsv: colours[i] ?? BLANK,
      bright: 0,
    })),
    timedOut: false,
  });

describe("Minehead", () => {
  const leave = async (readSlots: Game["readSlots"]) => {
    const sim = createTownSim({ map: TOWN_7, screen: { name: "minehead" } });
    sim.deps.game.readSlots = readSlots;
    return { ...sim, end: await goTo(sim.deps, "items") };
  };

  test("an unfinished game stands: no input, and the log says why", async () => {
    const { end, input, log } = await leave(
      readsAs([...PANEL.pictures.game, ...ATTACK.pictures.lit])
    );
    expect(end).toBe("barred");
    expect(input).toEqual([]);
    expect(log.join()).toContain("an unfinished Minehead game stands");
  });

  test("a game that cannot be told is not taken for none", async () => {
    const { end, input, log } = await leave(readsAs(PANEL.pictures.game));
    expect(end).toBe("barred");
    expect(input).toEqual([]);
    expect(log.join()).toContain("it cannot be told whether an unfinished");
  });

  test("with none it is left", async () => {
    const { end } = await leave(readsAs([]));
    expect(end).toBe("there");
  });
});

describe("Summoning", () => {
  const leave = async (match: LiveSummoning | null) => {
    const sim = createTownSim({
      map: TOWN_6,
      screen: { name: "summoning" },
      match,
    });
    return { ...sim, end: await goTo(sim.deps, "items") };
  };

  test.each(["fight", "lost", "won", "chest", "opening"] as const)(
    "a match on the board, %s: no input",
    async (phase) => {
      const { end, input } = await leave({
        ...NO_MATCH,
        screen: "board",
        phase,
      });
      expect(end).toBe("barred");
      expect(input).toEqual([]);
    }
  );

  test("a board with no match begun is left", async () => {
    const { end } = await leave({ ...NO_MATCH, screen: "board" });
    expect(end).toBe("there");
  });

  test("a match that cannot be told is not taken for none", async () => {
    const { end, input } = await leave(null);
    expect(end).toBe("barred");
    expect(input).toEqual([]);
  });
});

describe("the Sushi Station", () => {
  test.each([
    ["sushi", ["click 780,140", "key escape"]],
    // The glove is not there on this one.
    ["upgrade", ["click 787,70", "click 780,140", "key escape"]],
  ] as const)(
    "MOVE is turned off before the %s tab is left",
    async (on, sent) => {
      const sim = createTownSim({
        map: TOWN_7,
        screen: { name: "sushi station" },
      });
      let isMoveOn = true;
      let tab: LiveSushi["tab"] = on;
      const { click } = sim.deps.game;
      sim.deps.game.sushi = async (): Promise<LiveSushi> => ({
        isOpen: true,
        tab,
        isMoveOn,
        isHolding: false,
        isTierVisionOn: false,
        isDoublerOn: false,
        topRow: null,
        research: 1,
        sushi: [],
      });
      // The glove, by its pixel: pale pink while MOVE is on.
      sim.deps.game.readSlots = async (request) => {
        const read = await readsAs([{ h: 2, s: isMoveOn ? 125 : 183, v: 240 }])(
          request
        );
        // All bright: no icon of the tabs shows as the one in front.
        const { width, height } = request.region;
        return {
          ...read,
          slots: read.slots.map((slot) => ({
            ...slot,
            bright: width * height,
          })),
        };
      };
      sim.deps.game.click = async (at, options) => {
        if (at.x === 787 && at.y === 70) {
          tab = "sushi";
        }
        if (at.x === 780 && at.y === 140) {
          isMoveOn = false;
        }
        await click(at, options);
      };
      expect(await goTo(sim.deps, "construction")).toBe("there");
      expect(isMoveOn).toBe(false);
      expect(sim.input.slice(0, sent.length)).toEqual([...sent]);
    }
  );
});

describe("the Emperor's fight", () => {
  const leave = async (emperorHp: number | null) => {
    const sim = createTownSim({
      map: EMPERORS_FIGHT,
      emperorHp,
      arrivesAt: 300,
    });
    return { ...sim, end: await goTo(sim.deps, "farming") };
  };

  test.each([
    ["is on", 5000],
    ["cannot be told", null],
  ])("no teleport out of it while it %s", async (_, hp) => {
    const { end, input } = await leave(hp);
    expect(end).toBe("barred");
    expect(input).toEqual([]);
  });

  test("once he is beaten the way goes on", async () => {
    expect((await leave(0)).end).toBe("there");
  });
});
