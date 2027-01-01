// The read of where the character is, run on a stand-in for the game's engine.

import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
  type RawWhereabouts,
  READ_WHEREABOUTS,
  STATION_BUTTON,
  whereaboutsOf,
} from "./whereabouts";

const NAME = "SomeCharacter";

/** The World 7 town as the live game answered it on 2026-12-28. */
const townGame = () => ({
  cameraX: 768,
  cameraY: 484,
  engine: {
    scene: { name: "uAquaaTown" },
    enter: null as null | { active: boolean },
    leave: null as null | { active: boolean },
    allActors: {
      mVals: [
        null,
        {
          dead: false,
          recycled: false,
          behaviors: {
            cache: {
              h: {
                ActorEvents_741: {
                  script: {
                    _UIinventory17: {
                      73: [1, 0.2, 0.96, 0.4, 0.6].map((scale) => ({
                        __alpha: 1,
                        __scaleX: scale,
                      })),
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
    gameAttributes: {
      h: {
        UserInfo: [NAME],
        GetPlayersUsernames: ["Another", NAME],
        CurrentMap: 300,
        BlockMovement: 0,
        CurrenciesOwned: { h: { WorldTeleports: 260 } },
        DNSM: { h: { CompanionBon: { h: { 30: 1 } } } },
        OptionsListAccount: Object.assign([], { 95: 1 }),
        InventoryOrder: ["Copper", "Quest105"],
        CustomLists: {
          h: {
            Research: Object.assign([], {
              38: ["0,0", "82,23", "100,81", "82,23"],
            }),
          },
        },
        PixelHelperActor: Object.assign([], {
          3: {
            behaviors: {
              cache: {
                h: {
                  ActorEvents_201: {
                    script: {
                      _GenINFO: Object.assign([], { 59: [27, 11, "x"] }),
                    },
                  },
                },
              },
            },
          },
          6: {
            behaviors: {
              cache: {
                h: {
                  ActorEvents_312: {
                    script: {
                      _UIinventoryOn7: { 46: 0 },
                      _GenINFO: { 54: [1, 0, 1] },
                    },
                  },
                },
              },
            },
          },
        }),
      },
    },
  },
});

/** Nothing in it can be changed. */
const freeze = <T>(value: T): T => {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const one of Object.values(value)) {
      freeze(one);
    }
  }
  return value;
};

// Strict, so that a write to the frozen game throws.
const read = (game: unknown): RawWhereabouts =>
  structuredClone(
    runInNewContext(`"use strict"; (${READ_WHEREABOUTS}).call(game)`, {
      game: freeze(game),
      document: { hasFocus: () => false },
    })
  ) as RawWhereabouts;

test("reads the game's own fields, and no name", () => {
  const raw = read(townGame());
  expect(raw).toEqual({
    character: 1,
    scene: "uAquaaTown",
    map: 300,
    isChanging: false,
    hasFocus: false,
    blockMovement: 0,
    camera: { x: 768, y: 484 },
    teleports: 260,
    companion: 1,
    townsFree: 1,
    freeMaps: [27, 11],
    hasRelic: true,
    button: { place: "82,23", alpha: 1, scale: 0.96 },
    farm: null,
    table: null,
    weeklyBoss: null,
    mineheadButton: { place: "0,0", alpha: 1, scale: 0.2 },
    desk: null,
    banner: null,
    drone: null,
    droneLevel: null,
    attackBar: { page: null, count: null, pages: null },
    player: null,
    walk: null,
    quickRef: null,
    auto: null,
    bar: {
      attacks: null,
      auto: null,
      items: null,
      codex: null,
      map: null,
      players: null,
    },
  });
  expect(STATION_BUTTON).toBe(1);
  expect(JSON.stringify(raw)).not.toContain(NAME);
});

test("a game with none of it answers null for each, and does not throw", () => {
  const raw = read({ engine: { gameAttributes: { h: {} } } });
  expect(raw).toEqual({
    character: null,
    scene: null,
    map: null,
    isChanging: false,
    hasFocus: false,
    blockMovement: null,
    camera: null,
    teleports: null,
    companion: 0,
    townsFree: null,
    freeMaps: null,
    hasRelic: null,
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
    player: null,
    walk: null,
    quickRef: null,
    auto: null,
    bar: {
      attacks: null,
      auto: null,
      items: null,
      codex: null,
      map: null,
      players: null,
    },
  });
  expect(whereaboutsOf(raw, { name: "none" })).toBeNull();
});

test("places the station's button on the Frame", () => {
  const at = whereaboutsOf(read(townGame()), { name: "none" });
  expect(at?.stationButton).toEqual({
    at: { x: 527, y: 93 },
    isGrown: true,
    isUnlocked: true,
  });
  expect(at?.teleport).toEqual({
    left: 260,
    companion: 1,
    townsFree: true,
    freeMaps: [27, 11],
    isDeadly: true,
  });
});

test("the button is only of the town, and the town waits for it", () => {
  const raw = read(townGame());
  const elsewhere = whereaboutsOf({ ...raw, map: 1 }, { name: "none" });
  expect(elsewhere?.stationButton).toBeNull();
  expect(elsewhere?.isSettled).toBe(true);
  expect(whereaboutsOf({ ...raw, button: null }, null)?.isSettled).toBe(false);
});

test("is not settled between maps or while the game holds the character", () => {
  const game = townGame();
  game.engine.leave = { active: true };
  expect(whereaboutsOf(read(game), null)?.isSettled).toBe(false);
  const raw = read(townGame());
  expect(whereaboutsOf({ ...raw, blockMovement: 1 }, null)?.isSettled).toBe(
    false
  );
});

test("changes maps from the fade out until the next one is there", () => {
  const isChanging = (engine: object): boolean => {
    const game = townGame();
    Object.assign(game.engine, engine);
    return whereaboutsOf(read(game), null)!.isChangingMap;
  };
  expect(isChanging({ sceneInitialized: true })).toBe(false);
  expect(isChanging({ leave: { active: true } })).toBe(true);
  // Faded out, the next map not entered yet.
  expect(isChanging({ leave: { active: false } })).toBe(true);
  expect(isChanging({ sceneInitialized: false })).toBe(true);
  expect(isChanging({ enter: { active: true } })).toBe(true);
  expect(isChanging({ enter: { active: false } })).toBe(false);
});

test("the Quick Ref buttons that take a click, only while the tab is drawn", () => {
  const game = townGame();
  expect(whereaboutsOf(read(game), null)?.quickRef).toBeNull();
  const drawn = townGame();
  drawn.engine.gameAttributes.h.PixelHelperActor[6]!.behaviors.cache.h.ActorEvents_312!.script._UIinventoryOn7[46] = 1;
  expect(whereaboutsOf(read(drawn), null)?.quickRef).toEqual([0, 2]);
});

test("takes no keys without the focus, and is not held to it when unknown", () => {
  const raw = read(townGame());
  const keys = (hasFocus: boolean | null) =>
    whereaboutsOf({ ...raw, hasFocus }, null)?.takesKeys;
  expect([keys(false), keys(true), keys(null)]).toEqual([false, true, true]);
});

test("cannot tell on the character list", () => {
  const raw = read(townGame());
  expect(whereaboutsOf({ ...raw, scene: "PlayerSelect" }, null)).toBeNull();
});

test("AUTO and the bottom bar, placed by the game's own drawing", () => {
  const game = townGame();
  const root = { __visible: true };
  const layer = {
    __visible: true,
    __alpha: 1,
    __transform: { tx: 0, ty: 480, a: 1, d: 1 },
    parent: root,
  };
  const button = (tx: number, isDrawn = true) => ({
    __visible: isDrawn,
    __alpha: 1,
    __transform: { tx, ty: 0, a: 1, d: 1 },
    __bitmapData: { width: 60, height: 54 },
    parent: layer,
  });
  const raw = read({
    ...game,
    engine: {
      ...game.engine,
      root,
      gameAttributes: {
        h: {
          ...game.engine.gameAttributes.h,
          PlayerAutoMoveTOGGLE: 1,
          PixelHelperActor: Object.assign(
            [],
            game.engine.gameAttributes.h.PixelHelperActor,
            {
              0: {
                behaviors: {
                  cache: {
                    h: {
                      ActorEvents_29: {
                        script: {
                          _UIbutton1: { img: button(554) },
                          _UIbutton3: button(684),
                          _UIbutton4: button(749, false),
                          _UIinventory: { 333: button(825) },
                        },
                      },
                    },
                  },
                },
              },
            }
          ),
        },
      },
    },
  });
  const at = whereaboutsOf(raw, null);
  expect(at?.auto).toBe("on");
  expect(at?.bar).toEqual({
    attacks: null,
    auto: null,
    items: { x: 584, y: 539 },
    codex: { x: 714, y: 539 },
    map: null,
    players: { x: 855, y: 539 },
  });
});

/** The World 6 town as the live game answered it on 2026-12-29. */
const farmTown = (kind = 1, node = 2) => {
  const game = townGame();
  return {
    ...game,
    cameraX: 470,
    cameraY: 189,
    engine: {
      ...game.engine,
      regions: {
        mVals: [
          null,
          { ID: 9, realX: 1665, realY: 396, regionWidth: 78, regionHeight: 48 },
          {
            ID: 11,
            realX: 485,
            realY: 527,
            regionWidth: 104,
            regionHeight: 76,
          },
          {
            ID: 23,
            realX: 475,
            realY: 734,
            regionWidth: 88,
            regionHeight: 100,
          },
        ],
      },
      gameAttributes: {
        h: {
          ...game.engine.gameAttributes.h,
          CurrentMap: 250,
          PlayerMoveMaps: [kind, 0, node].map((value) => ({
            h: { [NAME]: value },
          })),
        },
      },
    },
  };
};

test("places the farm on the Frame", () => {
  const raw = read(farmTown());
  expect(raw.farm).toEqual({ x: 485, y: 527, width: 104, height: 76 });
  expect(JSON.stringify(raw)).not.toContain(NAME);
  const at = whereaboutsOf(raw, { name: "none" });
  expect(at?.farm).toEqual({ at: { x: 67, y: 408 }, isHeading: false });
  expect(at?.isSettled).toBe(true);
});

test("tells when the character walks to the farm, and not elsewhere", () => {
  const isHeading = (kind: number, node: number) =>
    whereaboutsOf(read(farmTown(kind, node)), null)?.farm?.isHeading;
  expect([isHeading(5, 15), isHeading(1, 15), isHeading(5, 16)]).toEqual([
    true,
    false,
    false,
  ]);
});

test("the farm is only of its town, and the town waits for it", () => {
  expect(whereaboutsOf(read(townGame()), null)?.farm).toBeNull();
  const raw = read(farmTown());
  const without = whereaboutsOf({ ...raw, farm: null }, null);
  expect(without?.farm).toBeNull();
  expect(without?.isSettled).toBe(false);
});

test("places the Summoning table and the rope down to it", () => {
  // As the live game answered it on 2026-12-29, from the farm's platform.
  const above = whereaboutsOf(read(farmTown()), { name: "none" });
  expect(above?.summoningTable).toEqual({
    at: { x: 49, y: 627 },
    rope: { at: { x: 139, y: 499 }, takesClick: true },
  });
  const { y } = above!.summoningTable!.rope.at;
  // The game's own rule (N.js): 32 under the platform, 42 over the floor, and
  // above 470 of the window.
  expect(y - 32).toBeLessThan(470);
  expect(y - 32 + 189).toBeGreaterThan(652);
  expect(y - 32 + 189).toBeLessThan(820);

  const higher = whereaboutsOf(read({ ...farmTown(), cameraY: 142 }), {
    name: "none",
  });
  expect(higher?.summoningTable?.rope.takesClick).toBe(false);
});

test("the table is only of its town, and the town waits for it", () => {
  expect(whereaboutsOf(read(townGame()), null)?.summoningTable).toBeNull();
  const without = whereaboutsOf({ ...read(farmTown()), table: null }, null);
  expect(without?.summoningTable).toBeNull();
  expect(without?.isSettled).toBe(false);
});

test("places the weekly boss in its town only, and the town waits for it", () => {
  // As the live game had it on 2026-12-29.
  const box = { x: 1089, y: 104, width: 118, height: 126 };
  const town = { ...read(farmTown()), map: 50, camera: { x: 164, y: 0 } };
  expect(whereaboutsOf({ ...town, weeklyBoss: box }, null)).toMatchObject({
    weeklyBoss: { at: { x: 984, y: 199 } },
    isSettled: true,
  });
  expect(whereaboutsOf(town, null)).toMatchObject({
    weeklyBoss: null,
    isSettled: false,
  });
  expect(whereaboutsOf(read(farmTown()), null)?.weeklyBoss).toBeNull();
});

/** The Troll Broodnest; its places are the game's own (N.js), the camera is
 *  made up. */
const broodnest = (
  { x = 150, node = 10, kind = 1 } = {},
  camera = { x: 0, y: 300 }
) => {
  const game = farmTown(kind, 10);
  return {
    ...game,
    cameraX: camera.x,
    cameraY: camera.y,
    engine: {
      ...game.engine,
      gameAttributes: {
        h: {
          ...game.engine.gameAttributes.h,
          CurrentMap: 258,
          OtherPlayers: {
            h: {
              [NAME]: {
                realX: x,
                behaviors: {
                  cache: {
                    h: { ActorEvents_20: { script: { _PlayerNode: node } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
};
const traderOf = (...args: Parameters<typeof broodnest>) =>
  whereaboutsOf(read(broodnest(...args)), { name: "none" })?.trader;

test("a ticket is Legumulyte's only from his ledge, standing still", () => {
  expect(traderOf()).toEqual({
    at: { x: 150, y: 477 },
    isBy: true,
    isHeading: false,
    away: 0,
  });
  expect(traderOf({ node: 9 })?.isBy).toBe(false);
  expect(traderOf({ x: 300 })).toMatchObject({ isBy: false, away: 150 });
  expect(traderOf({ kind: 5 })).toMatchObject({ isBy: false, isHeading: true });
});

test("his ledge is clicked where the game takes a walk", () => {
  // Lower in the window than it takes one, so the click goes a little higher.
  expect(traderOf({}, { x: 0, y: 260 })?.at).toEqual({ x: 150, y: 497 });
  // Out of the window: left where it is.
  expect(traderOf({}, { x: 400, y: 0 })?.at).toEqual({ x: -250, y: 777 });
});

/** Each place of the Broodnest, and where on it the character stands: its
 *  left end, its middle, its right end. */
const STANDS = [
  [1055, 1212, 218],
  [904, 1048, 271],
  [737, 895, 319],
  [427, 766, 376],
  [36, 419, 404],
  [773, 1211, 423],
  [77, 568, 552],
  [775, 1164, 548],
  [574, 769, 573],
  [270, 1140, 704],
  [58, 260, 727],
] as const;
/** As the camera follows the character: seen live in the World 7 town. */
const cameraAt = (x: number, y: number) => ({
  x: Math.max(0, Math.min(320, x - 480)),
  y: Math.max(0, Math.min(292, y - 250)),
});

test("from every place of the Broodnest, walks in the window lead to his ledge", () => {
  for (const [first, [left, right]] of STANDS.entries()) {
    for (const start of [left, (left + right) / 2, right]) {
      let node = first;
      let x: number = start;
      let walks = 0;
      for (;;) {
        const camera = cameraAt(x, STANDS[node]![2]);
        const trader = traderOf({ x, node }, camera);
        if (!trader?.nearer) {
          expect({ from: [first, start], ledge: trader?.at }).toEqual({
            from: [first, start],
            ledge: { x: 150 - camera.x, y: expect.any(Number) },
          });
          // Where the way to Legumulyte takes a click on the ledge.
          expect(trader!.at.x).toBeGreaterThanOrEqual(10);
          expect(trader!.at.y).toBeLessThanOrEqual(500);
          break;
        }
        const to = {
          x: trader.nearer.x + camera.x,
          y: trader.nearer.y - 32 + camera.y,
        };
        node = STANDS.findIndex(
          ([from, until, y]) => to.x > from && to.x < until && to.y === y
        );
        expect(node).toBeGreaterThanOrEqual(0);
        x = to.x;
        expect(++walks).toBeLessThanOrEqual(5);
      }
    }
  }
});

test("the Broodnest waits for the character, and others have no trader", () => {
  const without = whereaboutsOf({ ...read(broodnest()), player: null }, null);
  expect(without?.trader).toBeNull();
  expect(without?.isSettled).toBe(false);
  expect(whereaboutsOf(read(farmTown()), null)?.trader).toBeNull();
});

/** What the live game had on 2027-01-01. */
const mapWith = (
  map: number,
  region: [id: number, x: number, y: number, width: number, height: number],
  camera: { x: number; y: number },
  walk: [kind: number, node: number] = [1, 0]
) => {
  const game = farmTown(...walk);
  const [ID, realX, realY, regionWidth, regionHeight] = region;
  const { h } = game.engine.gameAttributes;
  return read({
    ...game,
    cameraX: camera.x,
    cameraY: camera.y,
    engine: {
      ...game.engine,
      regions: { mVals: [{ ID, realX, realY, regionWidth, regionHeight }] },
      gameAttributes: {
        h: {
          ...h,
          CurrentMap: map,
          TowerInfo: [11, 199, 51, 11, 25, 60, 41, 5],
          OptionsList: [0, 2],
          OptionsListAccount: Object.assign([], h.OptionsListAccount, { 0: 3 }),
          AttackLoadout: [
            [588, 490],
            [451, "Null"],
            [585, 586],
            ["Null", "Null"],
          ],
        },
      },
    },
  });
};

test("places the trap drone by what is in the window of it", () => {
  const at = (y: number, walk?: [number, number]) =>
    whereaboutsOf(
      mapWith(100, [19, 998, 131, 108, 172], { x: 352, y }, walk),
      null
    )?.drone;
  // From the middle floor only its lower end is in the window. A click there
  // opened it.
  expect(at(201)).toEqual({
    at: { x: 700, y: 83 },
    isHeading: false,
    isBuilt: true,
    rope: { at: { x: 761, y: 211 }, takesClick: true },
  });
  // From the lowest it is above it, and the rope is not.
  const low = at(356)!;
  expect(low.at.y).toBeLessThan(32);
  expect(low.rope).toEqual({ at: { x: 761, y: 88 }, takesClick: true });
  expect(at(201, [5, 22])?.isHeading).toBe(true);
  expect(at(201, [5, 3])?.isHeading).toBe(false);
});

test("places the Emperor's banner, and tells of the walk to it", () => {
  const at = (walk?: [number, number]) =>
    whereaboutsOf(
      mapWith(264, [8, 563, 314, 164, 144], { x: 426, y: 178 }, walk),
      null
    )?.banner;
  expect(at()).toEqual({ at: { x: 219, y: 240 }, isHeading: false });
  expect(at([5, 9])?.isHeading).toBe(true);
});

test.each([100, 264])("map %d waits for its thing to be there", (map) => {
  const without = mapWith(map, [1, 0, 0, 1, 1], { x: 0, y: 0 });
  expect(whereaboutsOf(without, null)?.isSettled).toBe(false);
});

test("places the Research desk and Mr. Minehead's button", () => {
  const at = whereaboutsOf(
    mapWith(300, [18, 940, 509, 124, 148], { x: 768, y: 484 }),
    null
  );
  expect(at?.desk).toEqual({ at: { x: 234, y: 131 } });
  expect(at?.mineheadButton).toMatchObject({ at: { x: 445, y: 70 } });
});

test("tells the pages of the attack bar that the character has", () => {
  const raw = mapWith(1, [1, 0, 0, 1, 1], { x: 0, y: 0 });
  expect(whereaboutsOf(raw, null)?.attackBar).toEqual({
    page: 2,
    pages: [
      [588, 490],
      [451, null],
      [585, 586],
    ],
  });
});
