// The open screen, read from a stand-in for the game's debug port.

import { afterEach, describe, expect, test } from "bun:test";
import { BAR } from "../scripts/_shared/testing/fake-game";
import {
  createScreenReader,
  READ_PLACE,
  type ScreenFields,
  type ScreenReader,
  screenOf,
  startOfWay,
} from "./open-screen";
import { RECORDING_VERSION } from "./recording";
import { createReplayGame } from "./replay-game";

const fields = (changed: Partial<ScreenFields> = {}): ScreenFields => ({
  scene: "uAquaA10",
  menuType: 0,
  menuType2: 0,
  codexTab: 2,
  constructionTab: 0,
  ...changed,
});

describe("what the game's numbers mean", () => {
  test.each([
    [{}, { name: "none" }],
    [{ menuType: 1 }, { name: "items" }],
    [{ menuType: 3 }, { name: "codex", isQuickRef: true }],
    [
      { menuType: 3, codexTab: 0 },
      { name: "codex", isQuickRef: false },
    ],
    [
      { menuType: 3, codexTab: 3 },
      { name: "codex", isQuickRef: false, isCards: true },
    ],
    [{ menuType: 4 }, { name: "map" }],
    [{ menuType: 5 }, { name: "game menu" }],
    [{ menuType: 5, menuType2: 9 }, { name: "players" }],
    [{ menuType: 6 }, { name: "attacks" }],
    [{ menuType: 1, menuType2: 6 }, { name: "storage" }],
    [{ menuType: 0.78, menuType2: 21 }, { name: "alchemy" }],
    [{ menuType2: 25 }, { name: "traps" }],
    [{ menuType2: 32 }, { name: "trap totals" }],
    [{ menuType2: 41 }, { name: "trap drone" }],
    [{ menuType: 5, menuType2: 10 }, { name: "afkInfo" }],
    [{ menuType: 6, menuType2: 32 }, { name: "trap totals" }],
    [{ menuType2: 52 }, { name: "weekly battle" }],
    [{ menuType2: 54 }, { name: "farming" }],
    [{ menuType2: 59 }, { name: "summoning" }],
    [{ menuType2: 61 }, { name: "summoning" }],
    [{ menuType2: 71 }, { name: "grimoire" }],
    [{ menuType: 6, menuType2: 71 }, { name: "grimoire" }],
    [{ menuType: 6, menuType2: 76 }, { name: "compass" }],
    [{ menuType: 6, menuType2: 81 }, { name: "tesseract" }],
    [{ menuType2: 76 }, { name: "compass" }],
    [{ menuType2: 78 }, { name: "emperor" }],
    [{ menuType2: 81 }, { name: "tesseract" }],
    [{ menuType2: 97 }, { name: "minehead" }],
    [{ menuType2: 28 }, { name: "construction", tab: "buildings" }],
    [
      { menuType2: 28, constructionTab: 1 },
      { name: "construction", tab: "cogs" },
    ],
    [{ menuType2: 96 }, { name: "research" }],
    [{ menuType2: 102 }, { name: "sushi station" }],
  ] as const)("%p", (changed, screen) => {
    expect(screenOf(fields(changed))).toEqual(screen);
  });

  test.each([
    ["a panel that is not known", { menuType: 7 }],
    ["a screen that is not known", { menuType2: 45 }],
    ["a panel over a screen", { menuType: 1, menuType2: 28 }],
    ["another skill over the attacks", { menuType: 6, menuType2: 106 }],
    ["Construction with no tab", { menuType2: 28, constructionTab: null }],
    ["the character list", { scene: "PlayerSelect" }],
    ["no scene", { scene: null }],
    ["a field that is gone", { menuType: null }],
  ])("cannot tell: %s", (_, changed) => {
    expect(screenOf(fields(changed))).toBeNull();
  });
});

type Sent = { id: number; method: string; params: Record<string, unknown> };

const GAME_URL =
  "file:///E:/Legends%20of%20Idleon/resources/app.asar/distBuild/app.html";

/** The character on a map, with nothing else told. */
const place = (map: number) => ({
  scene: "uAquaA10",
  map,
  isChanging: false,
  blockMovement: 0,
  camera: { x: 0, y: 0 },
  teleports: 1,
  companion: 0,
  townsFree: 0,
  freeMaps: [],
  hasRelic: false,
  button: null,
  farm: null,
  table: null,
  weeklyBoss: null,
  mineheadButton: null,
  desk: null,
  banner: null,
  drone: null,
  droneLevel: null,
  attackBar: { page: null, count: null, pages: null },
  walk: null,
  player: null,
  quickRef: null,
  auto: null,
  bar: {},
});

/** Answers as the game's page did on 2026-12-28. */
const fakePort = (url = GAME_URL, at = 0) => {
  const state = {
    fields: fields(),
    place: place(1),
    hasEngine: true,
    isStuck: false,
    attached: 0,
    sent: [] as Sent[],
  };
  const answer = ({ method, params }: Sent): unknown => {
    switch (method) {
      case "Runtime.enable":
        return {};
      case "Runtime.evaluate":
        return params.contextId === 2
          ? { result: { type: "object", objectId: "window" } }
          : { result: { type: "object", value: null } };
      case "DOMDebugger.getEventListeners":
        return {
          listeners: [
            { type: "touchmove", handler: { objectId: "other" } },
            { type: "keydown", handler: { objectId: "key" } },
          ],
        };
      case "Runtime.getProperties":
        return params.objectId === "key"
          ? {
              result: [],
              internalProperties: [
                { name: "[[Scopes]]", value: { objectId: "scopes" } },
              ],
            }
          : {
              result: [
                {
                  name: "0",
                  value: { objectId: "c0", description: "Closure" },
                },
                {
                  name: "1",
                  value: { objectId: "c1", description: "Closure (N)" },
                },
                { name: "2", value: { objectId: "g", description: "Global" } },
              ],
            };
      case "Runtime.callFunctionOn":
        if (params.objectId === "engine") {
          return {
            result: {
              type: "object",
              value:
                params.functionDeclaration === READ_PLACE
                  ? { fields: state.fields, raw: state.place }
                  : state.fields,
            },
          };
        }
        return params.objectId === "c1" && state.hasEngine
          ? { result: { type: "function", objectId: "engine" } }
          : { result: { type: "object", value: null } };
      default:
        throw new Error(`not a call the reader may send: ${method}`);
    }
  };
  const server = Bun.serve({
    port: at,
    hostname: "127.0.0.1",
    fetch: (request, self) => {
      const { pathname } = new URL(request.url);
      if (pathname === "/json") {
        return Response.json([
          {
            id: "PAGE-1",
            type: "page",
            url,
            webSocketDebuggerUrl: "ws://example.invalid/elsewhere",
          },
        ]);
      }
      return pathname === "/devtools/page/PAGE-1" && self.upgrade(request)
        ? undefined
        : new Response(null, { status: 404 });
    },
    websocket: {
      open: () => {
        state.attached++;
      },
      message: (socket, data) => {
        const sent = JSON.parse(String(data)) as Sent;
        state.sent.push(sent);
        if (state.isStuck) {
          return;
        }
        if (sent.method === "Runtime.enable") {
          for (const id of [1, 2]) {
            socket.send(
              JSON.stringify({
                method: "Runtime.executionContextCreated",
                params: { context: { id } },
              })
            );
          }
        }
        socket.send(JSON.stringify({ id: sent.id, result: answer(sent) }));
      },
    },
  });
  return { state, port: server.port!, stop: () => server.stop(true) };
};

describe("the debug port", () => {
  const ends: (() => unknown)[] = [];
  afterEach(async () => {
    for (const end of ends.splice(0)) {
      await end();
    }
  });
  const openPort = (url?: string, at?: number) => {
    const game = fakePort(url, at);
    ends.push(game.stop);
    return game;
  };
  const readerOf = (
    port: number,
    retryMs?: number,
    againMs?: number
  ): ScreenReader => {
    const reader = createScreenReader({
      port,
      ...(retryMs === undefined ? {} : { retryMs }),
      ...(againMs === undefined ? {} : { againMs }),
    });
    ends.push(reader.close);
    return reader;
  };
  /** Reads as a Script does, until the map is told. */
  const mapSoon = async (reader: ScreenReader): Promise<number | null> => {
    for (const end = performance.now() + 5000; performance.now() < end;) {
      const at = await reader.readWhereabouts();
      if (at !== null) {
        return at.map;
      }
      await Bun.sleep(20);
    }
    return null;
  };

  test("an app started before the game finds the map once it is up", async () => {
    const early = fakePort();
    const { port } = early;
    await early.stop();
    // Nobody waits again for 30 s: it is found by the tries in between.
    const reader = readerOf(port, 30_000, 50);
    expect(await reader.readWhereabouts()).toBeNull();
    openPort(undefined, port).state.place = place(163);
    expect(await mapSoon(reader)).toBe(163);
  });

  test("an app started while the game loads finds the map after it", async () => {
    const { port, state } = openPort();
    state.hasEngine = false;
    const reader = readerOf(port, 30_000, 50);
    expect(await reader.readWhereabouts()).toBeNull();
    state.hasEngine = true;
    expect(await mapSoon(reader)).toBe(1);
  });

  test("a game started again is found, on its new map", async () => {
    const before = fakePort();
    const reader = readerOf(before.port, 30_000, 50);
    expect(await mapSoon(reader)).toBe(1);
    await before.stop();
    expect(await reader.readWhereabouts()).toBeNull();
    openPort(undefined, before.port).state.place = place(300);
    expect(await mapSoon(reader)).toBe(300);
  });

  test("a load that takes long is followed onto the next map", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port, 30_000, 50);
    expect(await mapSoon(reader)).toBe(1);
    state.isStuck = true;
    for (let i = 0; i < 3; i++) {
      expect(await reader.readWhereabouts()).toBeNull();
    }
    state.isStuck = false;
    state.place = place(50);
    expect(await mapSoon(reader)).toBe(50);
  });

  test("the screen and the map are of one moment", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    await reader.read();
    const asked = state.sent.length;
    state.fields = fields({ menuType: 4 });
    expect(await reader.readWhereabouts()).toMatchObject({
      map: 1,
      screen: { name: "map" },
    });
    expect(state.sent.length - asked).toBe(1);
  });

  test("attaches once and follows the game", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    expect(await reader.read()).toEqual({ name: "none" });
    state.fields = fields({ menuType2: 28, constructionTab: 1 });
    expect(await reader.read()).toEqual({ name: "construction", tab: "cogs" });
    expect(state.attached).toBe(1);
  });

  test("only reads: these calls, and functions that set nothing", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    await reader.read();
    await reader.readWhereabouts();
    await reader.readTraps();
    await reader.readCompass();
    await reader.readBoss();
    await reader.readFarming();
    await reader.readBags();
    await reader.readSummoning();
    await reader.readWeeklyBattle();
    await reader.readAlchemy();
    await reader.readCards();
    await reader.readAfkInfo();
    await reader.readResearch();
    await reader.readSushi();
    await reader.readEmperor();
    await reader.readUpgrades("grimoire");
    expect([...new Set(state.sent.map(({ method }) => method))].sort()).toEqual(
      [
        "DOMDebugger.getEventListeners",
        "Runtime.callFunctionOn",
        "Runtime.enable",
        "Runtime.evaluate",
        "Runtime.getProperties",
      ]
    );
    const code = state.sent.flatMap(({ params }) =>
      [params.functionDeclaration, params.expression].filter(
        (one) => one !== undefined
      )
    );
    expect(code.length).toBeGreaterThan(0);
    for (const one of code) {
      // Its own constants are all it assigns.
      const assigned = String(one).replaceAll(/const \w+ = /g, "");
      expect(assigned).not.toMatch(/[^=!<>]=[^=>]|\+\+|--|\bset|delete /);
    }
  });

  test("another program on the port is not asked", async () => {
    const { port, state } = openPort("https://example.invalid/app.html");
    expect(await readerOf(port).read()).toBeNull();
    expect(state.attached).toBe(0);
  });

  test("before the game made its engine it cannot tell, and finds it later", async () => {
    const { port, state } = openPort();
    state.hasEngine = false;
    const reader = readerOf(port, 0);
    expect(await reader.read()).toBeNull();
    state.hasEngine = true;
    expect(await reader.read()).toEqual({ name: "none" });
  });

  test("a game that stops answering holds nobody up for long", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    await reader.read();
    state.isStuck = true;
    const from = performance.now();
    expect(await reader.read()).toBeNull();
    expect(await reader.read()).toBeNull();
    expect(await reader.read()).toBeNull();
    expect(performance.now() - from).toBeLessThan(4000);
    // Given up on: not asked again for a while.
    const then = performance.now();
    expect(await reader.read()).toBeNull();
    expect(performance.now() - then).toBeLessThan(200);
    expect(state.attached).toBe(1);
  });

  test("one late answer does not end the reading", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    await reader.read();
    state.isStuck = true;
    expect(await reader.read()).toBeNull();
    state.isStuck = false;
    expect(await reader.read()).toEqual({ name: "none" });
    expect(state.attached).toBe(1);
  });

  test("one stall counts once, however many ask meanwhile", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    await reader.read();
    state.isStuck = true;
    const asked = Array.from({ length: 5 }, async (_, i) => {
      await Bun.sleep(i * 50);
      return reader.read();
    });
    expect(await Promise.all(asked)).toEqual(asked.map(() => null));
    state.isStuck = false;
    expect(await reader.read()).toEqual({ name: "none" });
    expect(state.attached).toBe(1);
  });

  test("three late answers one after another end it for a while", async () => {
    const { port, state } = openPort();
    const reader = readerOf(port);
    await reader.read();
    state.isStuck = true;
    for (let i = 0; i < 3; i++) {
      expect(await reader.read()).toBeNull();
    }
    state.isStuck = false;
    expect(await reader.read()).toBeNull();
  });

  test("a game that closed cannot tell", async () => {
    const game = openPort();
    const reader = readerOf(game.port, 0);
    await reader.read();
    await game.stop();
    expect(await reader.read()).toBeNull();
  });
});

test("no way is planned from a class skill's screen: the bar has no buttons", () => {
  expect(startOfWay(fields({ menuType: 6, menuType2: 71 }))).toBeNull();
  expect(startOfWay(fields({ menuType: 6, menuType2: 32 }))).toBeNull();
  expect(startOfWay(fields({ menuType2: 32 }))).toEqual({
    name: "trap totals",
  });
  expect(startOfWay(fields({ menuType: 6 }))).toEqual({ name: "attacks" });
});

test("a Recording from before this look replays as cannot tell", async () => {
  const replay = (
    looks: Parameters<typeof createReplayGame>[0]["steps"][0]["looks"]
  ) =>
    createReplayGame({ version: RECORDING_VERSION, steps: [{ looks }] }).game;
  expect(await replay([]).openScreen()).toBeNull();
  expect(
    await replay([{ op: "openScreen", screen: { name: "map" } }]).openScreen()
  ).toEqual({ name: "map" });
  expect(await replay([]).whereabouts()).toBeNull();
  const at = {
    map: 1,
    screen: null,
    isSettled: true,
    isChangingMap: false,
    takesKeys: true,
    quickRef: null,
    teleport: {
      left: 1,
      companion: 0,
      townsFree: false,
      freeMaps: [],
      isDeadly: false,
    },
    stationButton: null,
    farm: null,
    summoningTable: null,
    weeklyBoss: null,
    mineheadButton: null,
    desk: null,
    banner: null,
    drone: null,
    attackBar: null,
    trader: null,
    auto: "on" as const,
    bar: BAR,
  };
  expect(await replay([{ op: "whereabouts", at }]).whereabouts()).toEqual(at);
});
