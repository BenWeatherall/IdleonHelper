// The pictures the game draws at this moment, with the names of the places its
// scripts keep them in (ADR 0123). Read over the debug port, and only read:
// see debug-port.ts.

import { attach, DEBUG_PORT } from "./debug-port";
import { READ_FIELDS, type ScreenFields } from "./open-screen";

/** The title bar of the Game window, above the game's own 960x540. */
export const TITLE_BAR = 32;

export type DrawnPicture = {
  /** Such as `ActorEvents_29._UIbutton3`; a picture can have several names, and
   *  most of the scenery has none and is left out. */
  names: string[];
  /** Its box on a Frame, whatever the size of the window. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 1 when fully drawn; what is not drawn at all is left out. */
  alpha: number;
};

export type DrawnScreen = {
  fields: ScreenFields;
  map: number | null;
  pictures: DrawnPicture[];
};

type RawScreen = Omit<DrawnScreen, "fields">;

/**
 * Walks the drawn parts from the root and looks each one up in the scripts of
 * the live objects. The fields behind the game's getters are read, so that none
 * of its functions runs. An object's own animation is named by its type.
 */
export const READ_PICTURES = `function () {
  const engine = this.engine;
  const drawn = (part, x, y, wide, high, alpha) =>
    (part.__children || []).flatMap((child) => {
      const seen = alpha * child.__alpha;
      const at = child.__transform;
      if (!child.__visible || !(seen > 0) || !at) {
        return [];
      }
      const left = x + at.tx * wide;
      const top = y + at.ty * high;
      const w = wide * at.a;
      const h = high * at.d;
      const data = child.__bitmapData;
      const own = data
        ? [[child, { x: left, y: top, width: data.width * w, height: data.height * h, alpha: seen }]]
        : [];
      return own.concat(drawn(child, left, top, w, h, seen));
    });
  const boxes = new Map(drawn(engine.root, 0, 0, 1, 1, 1));
  const held = (value, path, depth) => {
    if (!value || typeof value !== "object" || depth > 4) {
      return [];
    }
    if (Array.isArray(value)) {
      return value.flatMap((one, i) => held(one, path + "[" + i + "]", depth + 1));
    }
    const picture = boxes.has(value) ? value : value.img;
    return boxes.has(picture) ? [[picture, path]] : [];
  };
  const live = engine.allActors.mVals.filter(
    (actor) => actor && !actor.dead && !actor.recycled && actor.behaviors
  );
  const named = live.flatMap((actor) => {
    const scripts = actor.behaviors.cache.h;
    const own = boxes.has(actor.currAnimation)
      ? [[actor.currAnimation, "Actor_" + actor.typeID + "/" + actor.currAnimationName]]
      : [];
    return own.concat(
      Object.keys(scripts).flatMap((behavior) => {
        const script = scripts[behavior].script;
        return Object.keys(script || {}).flatMap((field) =>
          field === "actor" || field === "wrapper"
            ? []
            : held(script[field], behavior + "." + field, 0)
        );
      })
    );
  });
  const map = engine.gameAttributes.h.CurrentMap;
  return {
    map: typeof map === "number" ? map : null,
    pictures: [...boxes]
      .map(([picture, box]) => ({
        names: named.filter(([one]) => one === picture).map(([, name]) => name),
        ...box,
      }))
      .filter(({ names }) => names.length > 0),
  };
}`;

/** Whole pixels, and down by the title bar, as on a Frame. */
const onFrame = (picture: DrawnPicture): DrawnPicture => {
  const { x, y, width, height } = picture;
  // A mirrored picture has its corner on the other side.
  return {
    ...picture,
    names: [...new Set(picture.names)].sort(),
    x: Math.round(Math.min(x, x + width)),
    y: Math.round(Math.min(y, y + height)) + TITLE_BAR,
    width: Math.round(Math.abs(width)),
    height: Math.round(Math.abs(height)),
  };
};

export type PictureReader = {
  /** Rejects when the game cannot be asked: this is for tools, not Scripts. */
  read: () => Promise<DrawnScreen>;
  close: () => void;
};

/** Attaches once. A read took 18 to 36 ms on the live game, on the thread it
 *  draws with: fine now and then, too much to poll in a Script. */
export const openPictureReader = async (
  port = DEBUG_PORT
): Promise<PictureReader> => {
  const session = await attach(port, READ_FIELDS);
  return {
    read: async () => {
      const fields = await session.read<ScreenFields>(READ_FIELDS);
      const raw = await session.read<RawScreen>(READ_PICTURES);
      return { fields, map: raw.map, pictures: raw.pictures.map(onFrame) };
    },
    close: session.close,
  };
};
