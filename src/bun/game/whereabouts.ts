// Where the character is and what it could do next, asked of the game itself
// (ADR 0123). Read over the debug port, and only read: see debug-port.ts. What
// each field is: docs/game-data/whereabouts.md.

import type {
  BarButton,
  LiveWhereabouts,
  OpenScreen,
  Point,
  TownMenuButton,
} from "./game";

/** The title bar of the Game window, above the game's own 960x540. */
const TITLE_BAR = 32;
/** Where the game takes a click on the town's buttons, before their own place
 *  is added; in the town's own pixels. */
const TOWN_BUTTONS: Point = { x: 1163, y: 492 };
const TOWN_BUTTON = { width: 100, height: 60 } as const;
/** Mr. Minehead's button and the Sushi Station's are the first of four. */
const MINEHEAD_BUTTON = 0;
export const STATION_BUTTON = 1;
/** The box of the same town that opens Research at one press. */
const DESK_REGION = 18;
/** The box in front of the Emperor's castle that opens his banner, and the
 *  place the character walks to for it. */
const BANNER_REGION = 8;
const BANNER_NODE = 9;
/** The same for the trap drone in the World 3 town. */
const DRONE_REGION = 19;
const DRONE_NODE = 22;
/** The Trapper Drone among the buildings. */
const DRONE_BUILDING = 6;
/** The box of the World 6 town that opens Farming, and the place in the town
 *  that the character walks to for it, both by the game's own numbers. */
const FARM_REGION = 11;
const FARM_NODE = 15;
/** The box that opens Summoning at one press, from wherever the character is. */
const TABLE_REGION = 23;
/** The box of the World 2 town that opens the Weekly Battle, as above. */
const BOSS_REGION = 16;
/** The rope from the farm's platform down to the floor with the table, by the
 *  game's own places, and how far from its ends it takes no click. */
const ROPE = { x: 609, top: 620 + 32, bottom: 862 - 42 } as const;
/** The rope from the middle floor of the World 3 town to the drone's. */
const DRONE_ROPE = { x: 1113, top: 260 + 32, bottom: 510 - 42 } as const;
/** The character walks to a place by itself. */
const HEADING = 5;
/** Smaller than this it is still growing, or shut. */
const GROWN = 0.95;

/** The Troll Broodnest, where Legumulyte takes a dropped ticket: from the
 *  ledge at the bottom left, this place of the map by the game's own number. A
 *  ticket falls a little left of the character, and his only left of 254. */
const BROODNEST = 258;
const LEDGE = 10;
const LEDGE_AT: Point = { x: 150, y: 745 };
const HIS_TO = 254;
const DROPS_AT = -23;
/** Room for the ticket to fall. */
const SPARE = 10;
/** Below this the game takes no click for a walk, and the bottom bar begins.
 *  A click on the ledge may be some way above the point. */
const WALKS_TO = 465;
/** The places of that map by the game's own numbers: from x, to x, y. */
const BROODNEST_PLACES: readonly (readonly [number, number, number])[] = [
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
];
/** Room to the edges of the window for a click on one of them. */
const SIDE = 20;
const UNDER_TOP = 40;
/** The game took no click on the very end of a place (live, 2027-01-01). */
const INSIDE = 15;
/** A walk that brings the character less than this nearer is not worth it. */
const NEARER_BY = 30;
const WIDTH = 960;

/** The game takes a click for a walk or a rope above this. */
const CLICKS_TO = 470;

/** The town of World 2: the only map with the weekly boss. */
const WORLD_2_TOWN = 50;
/** The town of World 3: the only map with the trap drone. */
const WORLD_3_TOWN = 100;
/** In front of the Emperor's castle: the only map with his banner. */
const CASTLE = 264;
/** The town of World 6: the only map with the farm and the Summoning table. */
const WORLD_6_TOWN = 250;
/** The town of World 7: the only map with the station's buttons. */
const WORLD_7_TOWN = 300;

type Box = { x: number; y: number; width: number; height: number };
/** The place of a button, as "82,23", its opacity and its size. */
type RawButton = { place: string; alpha: number; scale: number };

/** The game's own fields; null for one that is not there. */
export type RawWhereabouts = {
  scene: string | null;
  /** The place of the character in play in the account's list; -1 for none. */
  character: number | null;
  map: number | null;
  isChanging: boolean;
  hasFocus: boolean | null;
  blockMovement: number | null;
  camera: Point | null;
  teleports: number | null;
  /** Companion 30: 1 makes every teleport free, 1.5 needs one but keeps it. */
  companion: number;
  townsFree: number | null;
  freeMaps: number[] | null;
  hasRelic: boolean | null;
  /** The Sushi Station's. */
  button: RawButton | null;
  mineheadButton: RawButton | null;
  /** Where the farm takes a click, in the town's own pixels. */
  farm: Box | null;
  /** The same for the Summoning table. */
  table: Box | null;
  /** The same for the weekly boss in the World 2 town. */
  weeklyBoss: Box | null;
  /** The same for the Research desk, the Emperor's banner and the trap drone. */
  desk: Box | null;
  banner: Box | null;
  drone: Box | null;
  /** The level of the Trapper Drone. */
  droneLevel: number | null;
  /** The attack bar: the page it shows, how many there are, and the slots of
   *  each, with "Null" for an empty one. */
  attackBar: {
    page: number | null;
    count: number | null;
    pages: unknown[] | null;
  };
  /** What the character does, and the place it was last sent to. */
  walk: { kind: number; node: number } | null;
  /** Where the character stands: its middle, and the place of the map. */
  player: { x: number; node: number } | null;
  /** For each button of Quick Ref 1 when it takes a click; null while the tab
   *  is not drawn. */
  quickRef: unknown[] | null;
  auto: number | null;
  /** In the game's own 960x540. */
  bar: Record<BarButton, Point | null>;
};

export const READ_WHEREABOUTS = `function () {
  const engine = this.engine;
  const all = engine.gameAttributes.h;
  const ask = (read, kind) => {
    try {
      const value = read();
      return typeof value === kind ? value : null;
    } catch (error) {
      return null;
    }
  };
  const number = (read) => ask(read, "number");
  const list = (read) => {
    const value = ask(read, "object");
    return Array.isArray(value) ? value : null;
  };
  const cameraX = number(() => this.cameraX);
  const cameraY = number(() => this.cameraY);
  const inventory = list(() => all.InventoryOrder);
  const freeMaps = list(
    () => all.PixelHelperActor[3].behaviors.cache.h.ActorEvents_201.script._GenINFO[59]
  );
  const town = (list(() => engine.allActors.mVals) || []).find(
    (actor) =>
      actor && !actor.dead && !actor.recycled && actor.behaviors &&
      actor.behaviors.cache.h.ActorEvents_741
  );
  const buttonOf = (i) => {
    const button = ask(
      () => town.behaviors.cache.h.ActorEvents_741.script._UIinventory17[73][i + 1],
      "object"
    );
    const place = ask(() => String(all.CustomLists.h.Research[38][i]), "string");
    const alpha = number(() => button.__alpha);
    const scale = number(() => button.__scaleX);
    return place === null || alpha === null || scale === null ? null : { place, alpha, scale };
  };
  const boxOf = (map, id) => {
    const region = number(() => all.CurrentMap) === map
      ? (list(() => engine.regions.mVals) || []).find((one) => one && one.ID === id)
      : null;
    const box = region && {
      x: number(() => region.realX),
      y: number(() => region.realY),
      width: number(() => region.regionWidth),
      height: number(() => region.regionHeight),
    };
    return box && !Object.values(box).includes(null) ? box : null;
  };
  const walkOf = (part) => number(() => all.PlayerMoveMaps[part].h[all.UserInfo[0]]);
  const walk = { kind: walkOf(0), node: walkOf(2) };
  const player = {
    x: number(() => all.OtherPlayers.h[all.UserInfo[0]].realX),
    node: number(
      () => all.OtherPlayers.h[all.UserInfo[0]].behaviors.cache.h.ActorEvents_20.script._PlayerNode
    ),
  };
  const codex = ask(
    () => all.PixelHelperActor[6].behaviors.cache.h.ActorEvents_312.script,
    "object"
  );
  const isQuickRefDrawn = number(() => codex._UIinventoryOn7[46]) === 1;
  const quickRef = list(() => codex._GenINFO[54]);
  const active = (change) => Boolean(change && change.active);
  const placeOn = (part, x, y) => {
    if (part === engine.root) {
      return { x, y };
    }
    const at = part.__transform;
    return part.__visible && part.__alpha > 0
      ? placeOn(part.parent, at.tx + at.a * x, at.ty + at.d * y)
      : null;
  };
  const middleOf = (read) =>
    ask(() => {
      const held = read();
      const picture = held.__bitmapData ? held : held.img;
      const data = picture.__bitmapData;
      return placeOn(picture, data.width / 2, data.height / 2);
    }, "object");
  const barScript = ask(
    () => all.PixelHelperActor[0].behaviors.cache.h.ActorEvents_29.script,
    "object"
  );
  return {
    scene: ask(() => engine.scene.name, "string"),
    character: number(() => all.GetPlayersUsernames.indexOf(all.UserInfo[0])),
    map: number(() => all.CurrentMap),
    // The fade out is over some moments before the next map is entered, and
    // "leave" is there until then.
    isChanging:
      Boolean(engine.leave) || active(engine.enter) || engine.sceneInitialized === false,
    hasFocus: ask(() => document.hasFocus(), "boolean"),
    blockMovement: number(() => all.BlockMovement),
    camera: cameraX === null || cameraY === null ? null : { x: cameraX, y: cameraY },
    teleports: number(() => all.CurrenciesOwned.h.WorldTeleports),
    companion: number(() => all.DNSM.h.CompanionBon.h["30"]) || 0,
    townsFree: number(() => all.OptionsListAccount[95]),
    freeMaps: freeMaps && freeMaps.filter((map) => typeof map === "number"),
    hasRelic: inventory && inventory.includes("Quest105"),
    button: buttonOf(${STATION_BUTTON}),
    mineheadButton: buttonOf(${MINEHEAD_BUTTON}),
    farm: boxOf(${WORLD_6_TOWN}, ${FARM_REGION}),
    table: boxOf(${WORLD_6_TOWN}, ${TABLE_REGION}),
    weeklyBoss: boxOf(${WORLD_2_TOWN}, ${BOSS_REGION}),
    desk: boxOf(${WORLD_7_TOWN}, ${DESK_REGION}),
    banner: boxOf(${CASTLE}, ${BANNER_REGION}),
    drone: boxOf(${WORLD_3_TOWN}, ${DRONE_REGION}),
    droneLevel: number(() => all.TowerInfo[${DRONE_BUILDING}]),
    attackBar: {
      page: number(() => all.OptionsList[1]),
      count: number(() => all.OptionsListAccount[0]),
      pages: list(() => all.AttackLoadout.map((slots) => slots.slice())),
    },
    walk: walk.kind === null || walk.node === null ? null : walk,
    player: player.x === null || player.node === null ? null : player,
    quickRef: isQuickRefDrawn && quickRef ? quickRef.slice() : null,
    auto: number(() => all.PlayerAutoMoveTOGGLE),
    bar: {
      attacks: middleOf(() => barScript._UIinventory[334]),
      auto: middleOf(() => barScript._UIinventory[332]),
      items: middleOf(() => barScript._UIbutton1),
      codex: middleOf(() => barScript._UIbutton3),
      map: middleOf(() => barScript._UIbutton4),
      players: middleOf(() => barScript._UIinventory[333]),
    },
  };
}`;

const buttonAt = (place: string, camera: Point): Point | null => {
  const [x, y] = place.split(",").map(Number);
  return x === undefined ||
    y === undefined ||
    Number.isNaN(x) ||
    Number.isNaN(y)
    ? null
    : {
        x: Math.round(TOWN_BUTTONS.x + x + TOWN_BUTTON.width / 2 - camera.x),
        y: Math.round(
          TOWN_BUTTONS.y + y + TOWN_BUTTON.height / 2 - camera.y + TITLE_BAR
        ),
      };
};

/** The button as it is on the Frame; null off its town. */
const townMenuOf = (
  raw: RawButton | null,
  map: number,
  camera: Point
): TownMenuButton | null => {
  const at =
    map === WORLD_7_TOWN && raw !== null ? buttonAt(raw.place, camera) : null;
  return (
    at && { at, isGrown: raw!.scale >= GROWN, isUnlocked: raw!.alpha === 1 }
  );
};

/** The middle of a box of the map. */
const middleOn = (box: Box, camera: Point): Point => ({
  x: Math.round(box.x + box.width / 2 - camera.x),
  y: Math.round(box.y + box.height / 2 - camera.y + TITLE_BAR),
});

/** The middle of what is in the window of it, as the window may cut off its
 *  top; its own middle when it is above. */
const middleSeen = (box: Box, camera: Point): Point => {
  const top = Math.max(box.y, camera.y);
  const bottom = box.y + box.height;
  return middleOn(
    bottom > top ? { ...box, y: top, height: bottom - top } : box,
    camera
  );
};

/** The attack bar; null when a part of it is not there. */
const attackBarOf = ({
  page,
  count,
  pages,
}: RawWhereabouts["attackBar"]): LiveWhereabouts["attackBar"] =>
  page === null || count === null || pages === null
    ? null
    : {
        page,
        pages: pages
          .slice(0, count)
          .map((slots) =>
            (slots as unknown[]).map((skill) =>
              typeof skill === "number" ? skill : null
            )
          ),
      };

/** Where to click a rope: the middle of what is in the window of it. */
const ropeOn = (
  rope: { x: number; top: number; bottom: number },
  camera: Point
): { at: Point; takesClick: boolean } => {
  const top = Math.max(rope.top + 1, camera.y + 1);
  const bottom = Math.min(rope.bottom - 1, camera.y + CLICKS_TO - 1);
  return {
    at: {
      x: Math.round(rope.x - camera.x),
      y: Math.round((top + bottom) / 2 - camera.y + TITLE_BAR),
    },
    takesClick: bottom - top >= 2,
  };
};

/** The nearest place to Legumulyte's ledge that takes a click for a walk now,
 *  when the ledge does not and the character is not as near already. */
const nearerToLedge = (
  camera: Point,
  player: { x: number; node: number }
): Point | null => {
  const from = (x: number, y: number): number =>
    Math.hypot(x - LEDGE_AT.x, y - LEDGE_AT.y);
  const clicks = BROODNEST_PLACES.flatMap(([left, right, y]) => {
    const x = Math.max(left + INSIDE, camera.x + SIDE);
    const isSeen =
      x <= Math.min(right - INSIDE, camera.x + WIDTH - SIDE) &&
      y - camera.y >= UNDER_TOP &&
      y - camera.y <= WALKS_TO;
    return isSeen ? [{ x, y, away: from(x, y) }] : [];
  }).toSorted((a, b) => a.away - b.away);
  const [best] = clicks;
  const here = BROODNEST_PLACES[player.node];
  return best && (!here || best.away < from(player.x, here[2]) - NEARER_BY)
    ? {
        x: Math.round(best.x - camera.x),
        y: Math.round(best.y - camera.y) + TITLE_BAR,
      }
    : null;
};

const onFrame = (at: Point | null): Point | null =>
  at && { x: Math.round(at.x), y: Math.round(at.y) + TITLE_BAR };

/** What the fields say; null when one that is needed is not there, and on the
 *  character list. */
export const whereaboutsOf = (
  raw: RawWhereabouts,
  screen: OpenScreen | null
): LiveWhereabouts | null => {
  const { scene, map, camera, teleports, townsFree, freeMaps, hasRelic } = raw;
  if (
    scene === null ||
    scene === "PlayerSelect" ||
    map === null ||
    camera === null ||
    teleports === null ||
    townsFree === null ||
    freeMaps === null ||
    hasRelic === null ||
    raw.blockMovement === null
  ) {
    return null;
  }
  const stationButton = townMenuOf(raw.button, map, camera);
  const isHeadingTo = (node: number): boolean =>
    raw.walk?.kind === HEADING && raw.walk.node === node;
  const banner =
    map === CASTLE && raw.banner !== null
      ? {
          at: middleOn(raw.banner, camera),
          isHeading: isHeadingTo(BANNER_NODE),
        }
      : null;
  const drone =
    map === WORLD_3_TOWN && raw.drone !== null
      ? {
          at: middleSeen(raw.drone, camera),
          isHeading: isHeadingTo(DRONE_NODE),
          isBuilt: (raw.droneLevel ?? 0) >= 1,
          rope: ropeOn(DRONE_ROPE, camera),
        }
      : null;
  const farm =
    map === WORLD_6_TOWN && raw.farm !== null
      ? middleOn(raw.farm, camera)
      : null;
  const summoningTable =
    map === WORLD_6_TOWN && raw.table !== null
      ? { at: middleOn(raw.table, camera), rope: ropeOn(ROPE, camera) }
      : null;
  const weeklyBoss =
    map === WORLD_2_TOWN && raw.weeklyBoss !== null
      ? { at: middleOn(raw.weeklyBoss, camera) }
      : null;
  const { player } = raw;
  const isLedgeSeen =
    camera.x <= LEDGE_AT.x - SIDE && LEDGE_AT.y - camera.y <= WALKS_TO + 30;
  const nearer =
    map === BROODNEST && player !== null && !isLedgeSeen
      ? nearerToLedge(camera, player)
      : null;
  const trader =
    map === BROODNEST && player !== null
      ? {
          at: {
            x: Math.round(LEDGE_AT.x - camera.x),
            y:
              Math.round(
                // Only when the ledge itself is in the window.
                LEDGE_AT.y - camera.y <= WALKS_TO + 30
                  ? Math.min(LEDGE_AT.y - camera.y, WALKS_TO)
                  : LEDGE_AT.y - camera.y
              ) + TITLE_BAR,
          },
          isBy:
            raw.walk?.kind !== HEADING &&
            player.node === LEDGE &&
            player.x + DROPS_AT < HIS_TO - SPARE,
          isHeading: raw.walk?.kind === HEADING,
          away: Math.round(Math.abs(player.x - LEDGE_AT.x)),
          ...(nearer && { nearer }),
        }
      : null;
  return {
    character:
      raw.character !== null && raw.character >= 0 ? raw.character : null,
    map,
    screen,
    isChangingMap: raw.isChanging,
    takesKeys: raw.hasFocus !== false,
    isSettled:
      !raw.isChanging &&
      raw.blockMovement === 0 &&
      (map !== WORLD_7_TOWN || stationButton !== null) &&
      (map !== CASTLE || banner !== null) &&
      (map !== WORLD_3_TOWN || drone !== null) &&
      (map !== WORLD_6_TOWN || (farm !== null && summoningTable !== null)) &&
      (map !== WORLD_2_TOWN || weeklyBoss !== null) &&
      (map !== BROODNEST || trader !== null),
    teleport: {
      left: teleports,
      companion: raw.companion,
      townsFree: townsFree === 1,
      freeMaps,
      isDeadly: hasRelic,
    },
    stationButton,
    mineheadButton: townMenuOf(raw.mineheadButton, map, camera),
    desk:
      map === WORLD_7_TOWN && raw.desk !== null
        ? { at: middleOn(raw.desk, camera) }
        : null,
    banner,
    drone,
    attackBar: attackBarOf(raw.attackBar),
    farm:
      farm === null ? null : { at: farm, isHeading: isHeadingTo(FARM_NODE) },
    summoningTable,
    weeklyBoss,
    trader,
    quickRef:
      raw.quickRef?.flatMap((takes, i) => (takes === 1 ? [i] : [])) ?? null,
    auto: raw.auto === 1 ? "on" : raw.auto === 0 ? "off" : null,
    bar: {
      attacks: onFrame(raw.bar.attacks),
      auto: onFrame(raw.bar.auto),
      items: onFrame(raw.bar.items),
      codex: onFrame(raw.bar.codex),
      map: onFrame(raw.bar.map),
      players: onFrame(raw.bar.players),
    },
  };
};
