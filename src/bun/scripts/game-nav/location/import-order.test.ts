import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";

/** What a file imports as values, by its own folder; types are gone by then. */
const importsOf = async (file: string): Promise<string[]> => {
  const code = new Bun.Transpiler({ loader: "ts" }).scanImports(
    await Bun.file(file).text()
  );
  return code
    .filter(({ path }) => path.startsWith("."))
    .map(({ path }) => Bun.resolveSync(path, join(file, "..")));
};

test("no file that the ways are made of imports them in a circle", async () => {
  // In a circle it depends on which file is loaded first whether the list of
  // the ways can be made at all: the app would not start.
  const here = import.meta.dir;
  const circles: string[] = [];
  const visit = async (file: string, above: string[], seen: Set<string>) => {
    if (above.includes(file)) {
      circles.push([...above.slice(above.indexOf(file)), file].join(" > "));
      return;
    }
    if (seen.has(file)) {
      return;
    }
    seen.add(file);
    for (const next of await importsOf(file)) {
      await visit(next, [...above, file], seen);
    }
  };
  for (const name of readdirSync(here)) {
    if (!name.endsWith(".test.ts")) {
      await visit(join(here, name), [], new Set());
    }
  }
  expect(circles).toEqual([]);
});
