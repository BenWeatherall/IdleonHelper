// scripts/map-pictures.ts
//
// Usage: bun scripts/map-pictures.ts record [seconds]   (default 300)
//        bun scripts/map-pictures.ts pair
//
// Learns which of the game's own pictures belongs to which of our images (ADR
// 0080). `record` watches while you open screens in the game, and saves a Frame
// and the drawn pictures of each. `pair` looks for the images on those Frames
// and writes pairs.json beside them.
//
// It sends no input to the game. It needs the app in dev mode (`bun run start`)
// and the game with its debug port on. Taking a Frame sets the Game window to
// its usual size. The Frames show character names: they stay in the app's data
// folder, and must not go into the repo.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { join } from "node:path";
import { Glob } from "bun";
import {
  type ImageSize,
  momentOf,
  pairPictures,
  screenKey,
  stillPictures,
  type Visit,
} from "../src/bun/dev/picture-pairs";
import {
  type DrawnPicture,
  type DrawnScreen,
  openPictureReader,
} from "../src/bun/game/drawn-pictures";
import type { ProbeLook } from "../src/bun/game/probe";
import { errorMessage } from "../src/shared/error-message";

const POLL_MS = 400;
/** Enough of one screen; more only takes longer to pair. */
const VISITS_PER_SCREEN = 8;
/** Images looked for in one request. */
const BATCH = 40;
const LOOKS_AT_ONCE = 4;

const assets = join(import.meta.dirname, "..", "resources", "assets");
const appData = process.env.LOCALAPPDATA;
if (!appData) {
  throw new Error("LOCALAPPDATA is not set");
}
const dataDir = join(appData, "com.idleon.helper", "dev");
const outDir = join(dataDir, "picture-map");

/** What the dev command server wrote down for tools. */
const devFile = (file: string): string =>
  readFileSync(join(dataDir, file), "utf8").trim();

/** A read Probe on the running app (ADR 0006). */
const probe = async <T>(
  op: "snapshot" | "look",
  args: unknown[],
  frame?: string
): Promise<T> => {
  const reply = await fetch(
    `http://127.0.0.1:${devFile("dev-port")}/game/${op}`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${devFile("dev-token")}` },
      body: JSON.stringify({ args, frame }),
    }
  );
  if (!reply.ok) {
    throw new Error(`${op}: ${reply.status} ${await reply.text()}`);
  }
  return (await reply.json()) as T;
};

type SavedVisit = {
  screen: string;
  map: number | null;
  pictures: DrawnPicture[];
};

/** With no menu open, each map is a screen of its own to count. */
const placeOf = ({
  screen,
  map,
}: Pick<SavedVisit, "screen" | "map">): string =>
  screen === "0/0" ? `${screen} on ${map}` : screen;

const visitFiles = (): string[] =>
  readdirSync(outDir)
    .filter((file) => /^visit-\d+\.json$/.test(file))
    .sort();

const readVisit = (file: string): SavedVisit =>
  JSON.parse(readFileSync(join(outDir, file), "utf8")) as SavedVisit;

const record = async (seconds: number): Promise<void> => {
  mkdirSync(outDir, { recursive: true });
  const perScreen = new Map<string, number>();
  for (const file of visitFiles()) {
    const place = placeOf(readVisit(file));
    perScreen.set(place, (perScreen.get(place) ?? 0) + 1);
  }
  const reader = await openPictureReader();
  const save = async (before: DrawnScreen): Promise<void> => {
    const screen = screenKey(before);
    const place = placeOf({ screen, map: before.map });
    const count = perScreen.get(place) ?? 0;
    if (count >= VISITS_PER_SCREEN) {
      return;
    }
    const { path } = await probe<{ path: string }>("snapshot", []);
    const after = await reader.read();
    if (screenKey(after) !== screen || after.map !== before.map) {
      return;
    }
    const pictures = stillPictures(before, after);
    const name = join(outDir, `visit-${Date.now()}`);
    await copyFile(path, `${name}.png`);
    const visit: SavedVisit = { screen, map: before.map, pictures };
    writeFileSync(`${name}.json`, JSON.stringify(visit));
    perScreen.set(place, count + 1);
    console.log(
      `screen ${screen}, map ${before.map}: visit ${count + 1}, ${pictures.length} named pictures`
    );
  };
  const end = Date.now() + seconds * 1000;
  let saved = "";
  let last = "";
  try {
    while (Date.now() < end) {
      const now = await reader.read();
      const moment = momentOf(now);
      const place = placeOf({ screen: screenKey(now), map: now.map });
      // Twice the same: the screen has finished opening. Only what was left and
      // opened again is another visit; things move on a screen all the time.
      if (moment === last && place !== saved) {
        await save(now);
        saved = place;
      }
      last = moment;
      await Bun.sleep(POLL_MS);
    }
  } finally {
    reader.close();
  }
};

/** The width and height in a PNG's header. */
const sizeOf = (file: string): ImageSize => {
  const bytes = readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

const imageSizes = (): Map<string, ImageSize> => {
  const files = [...new Glob("**/*.png").scanSync({ cwd: assets })]
    .map((file) => file.replaceAll("\\", "/"))
    // Letters and digits are read as text, not found as a control.
    .filter((file) => !/^ui\/text\/|\/(letter|digit)_|\/dot\.png$/.test(file))
    .sort();
  return new Map(
    files.map((file) => [
      file.replace(/\.png$/, ""),
      sizeOf(join(assets, file)),
    ])
  );
};

const look = async (
  images: string[],
  frame: string
): Promise<Visit["seen"]> => {
  const { sightings } = await probe<ProbeLook>(
    "look",
    [Object.fromEntries(images.map((image) => [image, { image }]))],
    frame
  );
  return Object.fromEntries(
    Object.entries(sightings).map(([image, seen]) => [
      image,
      (seen as { point: { x: number; y: number } }[]).map(({ point }) => point),
    ])
  );
};

const pair = async (): Promise<void> => {
  const sizes = imageSizes();
  const images = [...sizes.keys()];
  const batches = Array.from(
    { length: Math.ceil(images.length / BATCH) },
    (_, i) => images.slice(i * BATCH, (i + 1) * BATCH)
  );
  const visits: Visit[] = [];
  for (const file of visitFiles()) {
    const { screen, pictures } = readVisit(file);
    const frame = join(outDir, file.replace(/\.json$/, ".png"));
    const seen: Visit["seen"] = {};
    for (let i = 0; i < batches.length; i += LOOKS_AT_ONCE) {
      const found = await Promise.all(
        batches.slice(i, i + LOOKS_AT_ONCE).map((batch) => look(batch, frame))
      );
      Object.assign(seen, ...found);
    }
    visits.push({ screen, pictures, seen });
    const count = Object.values(seen).filter((one) => one.length > 0).length;
    console.log(`${file}: screen ${screen}, ${count} images seen`);
  }
  const pairing = pairPictures(visits, sizes);
  writeFileSync(
    join(outDir, "pairs.json"),
    `${JSON.stringify(pairing, null, 2)}\n`
  );
  for (const one of pairing.pairs) {
    console.log(
      `${one.verdict}: ${one.image} on ${one.screen} = ${one.name}${one.isPart ? " (a part of it)" : ""}, ${one.agree} with, ${one.without} without`
    );
  }
  for (const { image, screen, why } of pairing.unpaired) {
    console.log(`not paired: ${image} on ${screen}: ${why}`);
  }
};

const [mode, seconds] = process.argv.slice(2);
const length = seconds === undefined ? 300 : Number(seconds);
try {
  if (mode === "record" && length > 0) {
    await record(length);
  } else if (mode === "pair") {
    await pair();
  } else {
    console.error("Usage: bun scripts/map-pictures.ts record [seconds] | pair");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(errorMessage(error));
  process.exitCode = 1;
}
