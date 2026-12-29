// scripts/build-card-catalogue.ts
//
// Usage: bun scripts/build-card-catalogue.ts <game folder>
//
// Writes `src/shared/cards/catalogue-rows.ts` from the installed game, and the
// image of every card that works while equipped and has none yet. Run it again
// after a game update. The game folder is Steam's "Legends of Idleon"; it is
// only read. An image that is already there is never written over.

import {
  closeSync,
  existsSync,
  openSync,
  readSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { crc32, deflateSync, gunzipSync, inflateSync } from "node:zlib";
import { cardImageOf } from "../src/shared/cards/card-names";

const ROOT = resolve(import.meta.dir, "..");
const ROWS_FILE = join(ROOT, "src/shared/cards/catalogue-rows.ts");
const ASSETS = join(ROOT, "resources/assets");

/** What a Target shows of a card's art: its picture without the border. */
const CROP = { x: 2, y: 2, width: 24, height: 26 };
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const GZIP_SIGNATURE = Buffer.from([31, 139, 8]);

type AsarNode = {
  files?: Record<string, AsarNode>;
  offset?: string;
  size?: number;
};

const [gameDir] = process.argv.slice(2);
if (!gameDir) {
  console.error("Usage: bun scripts/build-card-catalogue.ts <game folder>");
  process.exit(1);
}
const asarPath = join(gameDir, "resources/app.asar");
const asar = openSync(asarPath, "r");

const readAt = (position: number, length: number): Buffer => {
  const bytes = Buffer.alloc(length);
  const read = readSync(asar, bytes, 0, length, position);
  return bytes.subarray(0, read);
};

const head = readAt(0, 16);
const filesStart = 8 + head.readUInt32LE(4);
const index = JSON.parse(
  readAt(16, head.readUInt32LE(12)).toString("utf8")
) as AsarNode;

const locate = (path: string): { position: number; size: number } => {
  let node: AsarNode | undefined = index;
  for (const part of path.split("/")) {
    node = node?.files?.[part];
  }
  if (node?.offset === undefined || node.size === undefined) {
    throw new Error(`The game has no ${path}`);
  }
  return { position: filesStart + Number(node.offset), size: node.size };
};

const code = locate("distBuild/static/game/N.js");
const js = readAt(code.position, code.size).toString("utf8");
const pak = locate("distBuild/static/game/lib/default.pak");

/** The table a function of the game's code returns, all of it JSON. */
const tableOf = (name: string): string[][] | string[][][] => {
  const start = js.indexOf("[", js.indexOf(`.${name}=function(){return`));
  let depth = 0;
  let isText = false;
  for (let i = start; i < js.length; i++) {
    const c = js[i];
    if (isText) {
      if (c === "\\") {
        i++;
      } else if (c === '"') {
        isText = false;
      }
    } else if (c === '"') {
      isText = true;
    } else if (c === "[") {
      depth++;
    } else if (c === "]" && --depth === 0) {
      return JSON.parse(js.slice(start, i + 1)) as string[][];
    }
  }
  throw new Error(`${name} has no end`);
};

const monsterName = (id: string): string => {
  const name = new RegExp(`\\b${id}",\\{Name:"([^"]+)"`).exec(js)?.[1];
  if (name === undefined) {
    throw new Error(`No name for ${id}`);
  }
  return name.replaceAll("_", " ");
};

const artOf = (file: string): Buffer => {
  const entry = new RegExp(
    `R0i(\\d+)R1zR2R3R4y\\d+:assets%2Fdata%2F${file}\\.pngR6i(\\d+)`
  ).exec(js);
  if (!entry) {
    throw new Error(`No art for ${file}`);
  }
  // The pack has a short header the offsets do not count.
  const size = Number(entry[2]);
  const bytes = readAt(pak.position + Number(entry[1]), size + 64);
  const png = bytes.indexOf(PNG_SIGNATURE);
  if (png >= 0) {
    return bytes.subarray(png, png + size);
  }
  const gzip = bytes.indexOf(GZIP_SIGNATURE);
  if (gzip < 0) {
    throw new Error(`The art of ${file} is no PNG`);
  }
  return gunzipSync(bytes.subarray(gzip, gzip + size));
};

const chunk = (type: string, data: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

const paeth = (a: number, b: number, c: number): number => {
  const pa = Math.abs(b - c);
  const pb = Math.abs(a - c);
  const pc = Math.abs(a + b - 2 * c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  return pb <= pc ? b : c;
};

/** Cuts the picture out of an 8-bit RGBA PNG, the only kind card art has. */
const cropped = (png: Buffer): Buffer => {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (png[24] !== 8 || png[25] !== 6 || png[28] !== 0) {
    throw new Error("not a plain 8-bit RGBA PNG");
  }
  const data: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") {
      data.push(png.subarray(at + 8, at + 8 + length));
    }
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * 4;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? pixels[y * stride + x - 4]! : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x]! : 0;
      const corner = x >= 4 && y > 0 ? pixels[(y - 1) * stride + x - 4]! : 0;
      const guess = [
        0,
        left,
        up,
        Math.floor((left + up) / 2),
        paeth(left, up, corner),
      ][filter]!;
      pixels[y * stride + x] = raw[y * (stride + 1) + 1 + x]! + guess;
    }
  }
  const rows = Array.from({ length: CROP.height }, (_, y) => {
    const from = (y + CROP.y) * stride + CROP.x * 4;
    return Buffer.concat([
      Buffer.from([0]),
      pixels.subarray(from, from + CROP.width * 4),
    ]);
  });
  const header = Buffer.from(png.subarray(16, 29));
  header.writeUInt32BE(CROP.width, 0);
  header.writeUInt32BE(CROP.height, 4);
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

const rows: string[] = [];
let images = 0;
const pages = tableOf("CardStuff") as string[][][];
for (const [page, cards] of pages.entries()) {
  for (const [place, [id, art, base, bonus, perLevel]] of cards.entries()) {
    if (id === "Blank") {
      continue;
    }
    const name = monsterName(id!);
    rows.push([page, place, id, name, base, bonus, perLevel].join("|"));
    const file = join(ASSETS, `${cardImageOf(name)}.png`);
    if (!bonus!.includes("(Passive)") && !existsSync(file)) {
      writeFileSync(file, cropped(artOf(`Cards${art}`)));
      images++;
    }
  }
}
const sets = (tableOf("CardSets") as string[][])
  .slice(0, pages.length)
  .map(([bonus, perLevel], page) => [page, bonus, perLevel].join("|"));
closeSync(asar);

const date = statSync(asarPath).mtime.toISOString().slice(0, 10);
writeFileSync(
  ROWS_FILE,
  `// Written by scripts/build-card-catalogue.ts from the game's code of ${date}.
// Do not edit: run the script again. catalogue.ts reads it.

/** page | place | id | name | base | bonus | per level */
export const CARD_ROWS = \`${rows.join("\n")}\`;

/** page | bonus | per level */
export const CARD_SET_ROWS = \`${sets.join("\n")}\`;
`
);
console.log(`${rows.length} cards, ${sets.length} sets, ${images} new images`);
