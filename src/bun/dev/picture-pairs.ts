// Pairs the images we have with the pictures the game names (ADR 0080). Pure:
// scripts/map-pictures.ts records the visits and looks for the images.

import type { DrawnPicture, DrawnScreen } from "../game/drawn-pictures";
import type { Point } from "../game/game";

/** One saved moment of a screen, and where each image was seen on its Frame. */
export type Visit = {
  screen: string;
  pictures: DrawnPicture[];
  /** By image; an image that was looked for and not seen has no points. */
  seen: Record<string, Point[]>;
};

export type ImageSize = { width: number; height: number };

export type Pair = {
  image: string;
  screen: string;
  name: string;
  /** From the picture's top left corner to the image's centre. */
  offset: Point;
  /** The picture is much larger than the image, which is a part of it. */
  isPart: boolean;
  /** Visits where the image lay on the picture. */
  agree: number;
  /** Visits where the picture was fully drawn and the image was not on it. */
  without: number;
  verdict: "agreed" | "few visits" | "review";
};

export type Pairing = {
  pairs: Pair[];
  /** Seen, but on no named picture, or on several that cannot be told apart. */
  unpaired: { image: string; screen: string; why: string }[];
};

/** Visits that must agree before a pair counts. */
export const VISITS_NEEDED = 3;
/** An image may stand out this far, as it was cut by hand. */
const EDGE = 3;
const SAME_OFFSET = 2;
/** From this many times the image's area on, the image is a part. */
const PART = 4;

/** The Open screen's numbers as a key, also for screens we have no name for. */
export const screenKey = ({ fields }: Pick<DrawnScreen, "fields">): string => {
  const { menuType, menuType2, codexTab, constructionTab } = fields;
  const tab =
    menuType === 3
      ? `, tab ${codexTab}`
      : menuType2 === 28
        ? `, tab ${constructionTab}`
        : "";
  return `${menuType}/${menuType2}${tab}`;
};

type Fit = { name: string; offset: Point; area: number };

/** The named pictures that lie around the image. A name drawn more than once
 *  does not say which one it is. */
const fitsOf = (
  pictures: DrawnPicture[],
  at: Point,
  size: ImageSize
): Fit[] => {
  const drawn = new Map<string, number>();
  for (const name of pictures.flatMap(({ names }) => names)) {
    drawn.set(name, (drawn.get(name) ?? 0) + 1);
  }
  const left = at.x - size.width / 2;
  const top = at.y - size.height / 2;
  return pictures
    .filter(
      ({ x, y, width, height }) =>
        x - EDGE <= left &&
        y - EDGE <= top &&
        x + width + EDGE >= left + size.width &&
        y + height + EDGE >= top + size.height
    )
    .flatMap(({ names, x, y, width, height }) =>
      names
        .filter((name) => drawn.get(name) === 1)
        .map((name) => ({
          name,
          offset: { x: at.x - x, y: at.y - y },
          area: width * height,
        }))
    );
};

const isSame = (a: Fit, b: Fit): boolean =>
  a.name === b.name &&
  Math.abs(a.offset.x - b.offset.x) <= SAME_OFFSET &&
  Math.abs(a.offset.y - b.offset.y) <= SAME_OFFSET;

const pairOn = (
  image: string,
  screen: string,
  visits: Visit[],
  size: ImageSize
): Pair | string | null => {
  const seen = visits.filter(({ seen }) => (seen[image] ?? []).length > 0);
  if (seen.length === 0) {
    return null;
  }
  const single = seen.filter((visit) => visit.seen[image]!.length === 1);
  if (single.length === 0) {
    return "seen in several places at once";
  }
  const [first, ...others] = single.map((visit) =>
    fitsOf(visit.pictures, visit.seen[image]![0]!, size)
  );
  const steady = first!
    .filter((fit) => others.every((fits) => fits.some((o) => isSame(o, fit))))
    .sort((a, b) => a.area - b.area);
  const [best, next] = steady;
  if (best === undefined) {
    return first!.length === 0 && others.every((fits) => fits.length === 0)
      ? "on no named picture"
      : "on no picture that was there each time";
  }
  if (next !== undefined && next.area === best.area) {
    return `on several alike: ${best.name}, ${next.name}`;
  }
  const without = visits.filter(
    (visit) =>
      (visit.seen[image] ?? []).length === 0 &&
      visit.pictures.some(
        ({ names, alpha }) => alpha === 1 && names.includes(best.name)
      )
  ).length;
  const isPart = best.area > PART * size.width * size.height;
  return {
    image,
    screen,
    name: best.name,
    offset: best.offset,
    isPart,
    agree: single.length,
    without,
    verdict:
      // A small image can match by chance on a large picture.
      without > 0 || isPart
        ? "review"
        : single.length < VISITS_NEEDED
          ? "few visits"
          : "agreed",
  };
};

/** Every image on every screen it was seen on. */
export const pairPictures = (
  visits: Visit[],
  sizes: ReadonlyMap<string, ImageSize>
): Pairing => {
  const pairs: Pair[] = [];
  const unpaired: Pairing["unpaired"] = [];
  for (const screen of [...new Set(visits.map((v) => v.screen))].sort()) {
    const here = visits.filter((visit) => visit.screen === screen);
    for (const [image, size] of sizes) {
      const found = pairOn(image, screen, here, size);
      if (typeof found === "string") {
        unpaired.push({ image, screen, why: found });
      } else if (found !== null) {
        pairs.push(found);
      }
    }
  }
  return { pairs, unpaired };
};

/** The pictures that were the same before and after the Frame was taken: what
 *  moved meanwhile is not where the Frame shows it. */
export const stillPictures = (
  before: DrawnScreen,
  after: DrawnScreen
): DrawnPicture[] => {
  const later = new Set(after.pictures.map((one) => JSON.stringify(one)));
  return before.pictures.filter((one) => later.has(JSON.stringify(one)));
};

/** Which screen, map and set of pictures this is: the same twice in a row when
 *  nothing is opening or closing. A picture that only moved changes nothing. */
export const momentOf = (screen: DrawnScreen): string =>
  JSON.stringify([
    screenKey(screen),
    screen.map,
    [...new Set(screen.pictures.flatMap(({ names }) => names))].sort(),
  ]);
