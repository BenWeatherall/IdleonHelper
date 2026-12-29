// The way in and out, on a stand-in for the game. The bottom bar's buttons
// are looked for on real Frames too, cut down to that bar.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
  hasBackend,
  startTestBackend,
  type TestBackend,
} from "../../../game/test-backend";
import { createFrameGame } from "../../_shared/testing/frame-game";
import { BOTTOM_BAR } from "../../game-nav/quick-ref-moves";
import { goToConstruction } from "../../game-nav/to-construction";
import {
  createConstructionSim,
  type SimOptions,
} from "./testing/construction-sim";
import {
  closeConstruction,
  openConstruction,
  openTab,
  QUICK_REF_PAGE,
  QUICK_REF_TAB,
} from "./way-in";

const sim = (options: Partial<SimOptions> = {}) =>
  createConstructionSim({
    towers: Array.from({ length: 27 }, () => ({
      level: 1,
      built: 1,
      progress: 0,
    })),
    slots: Array.from({ length: 8 }, () => -1),
    salts: [0, 0, 0, 0, 0, 0],
    highest: Array.from({ length: 27 }, () => 1),
    trimmed: 0,
    save: null,
    at: "world",
    ...options,
  });

const WAY_IN = ["codex", "quick ref", "construction"];

describe("the way in", () => {
  test("goes over the Codex, with the Lava message closed first", async () => {
    const run = sim();
    await openConstruction(run.deps);
    expect(run.state.clicks).toEqual(["lava", ...WAY_IN]);
    expect(run.state.at).toBe("construction");
  });

  test("closes ATTACKS first, which covers CODEX", async () => {
    const run = sim({ attacksOpen: true });
    await openConstruction(run.deps);
    expect(run.state.clicks).toEqual(["lava", "attacks", ...WAY_IN]);
    expect(run.logs).toEqual(["info: close ATTACKS: it covers CODEX"]);
  });

  test("clicks nothing when Construction is open", async () => {
    const run = sim({ at: "construction" });
    await openConstruction(run.deps);
    expect(run.state.clicks).toEqual(["lava"]);
  });

  test("does not click CODEX when the Codex is open: that closes it", async () => {
    const run = sim({ at: "codex" });
    await openConstruction(run.deps);
    expect(run.state.clicks).toEqual(["lava", "quick ref", "construction"]);
  });

  test.each([
    ["codex", "the Codex did not open"],
    ["quick ref", "the Quick Ref tab of the Codex did not open"],
    ["construction", "Construction did not open from the Quick Ref tab"],
  ])("a lost click on %s: the reason, and another try", async (click, said) => {
    const run = sim({ loses: (one, nth) => one === click && nth === 1 });
    await openConstruction(run.deps);
    expect(run.logs).toEqual([`warn: try 1 of 3: ${said}`]);
    expect(run.state.clicks).toContain("close panels");
    expect(run.state.at).toBe("construction");
  });

  test("ends after 3 tries, each with its reason", async () => {
    const run = sim({ covered: (read) => read === "bottom bar" });
    await expect(openConstruction(run.deps)).rejects.toThrow(
      "Construction did not open in 3 tries"
    );
    expect(run.logs).toEqual(
      [1, 2, 3].map(
        (nth) => `warn: try ${nth} of 3: neither CODEX nor ATTACKS is in view`
      )
    );
    expect(run.state.clicks.filter((one) => one === "codex")).toEqual([]);
  });
});

describe("the way in, with the game saying what is open", () => {
  const says = (options: Partial<SimOptions> = {}) =>
    sim({ saysScreen: true, ...options });
  /** The message is looked for before every move. */
  const clicksOf = ({ state }: ReturnType<typeof sim>) =>
    state.clicks.filter((one) => one !== "lava");

  test("clicks the same way, and looks for no Quick Ref image", async () => {
    const run = says();
    const looked: string[] = [];
    const { look, waitFor } = run.deps.game;
    run.deps.game.look = ((targets: object, options?: object) => {
      looked.push(JSON.stringify(targets));
      return look(targets as never, options);
    }) as typeof look;
    run.deps.game.waitFor = ((targets: object, options?: object) => {
      looked.push(JSON.stringify(targets));
      return waitFor(targets as never, options);
    }) as typeof waitFor;
    await openConstruction(run.deps);
    expect(clicksOf(run)).toEqual([...WAY_IN]);
    expect(run.state.at).toBe("construction");
    expect(looked).toEqual([JSON.stringify(BOTTOM_BAR)]);
  });

  test("closes ATTACKS first, which covers CODEX", async () => {
    const run = says({ attacksOpen: true });
    await openConstruction(run.deps);
    expect(clicksOf(run)).toEqual(["attacks", ...WAY_IN]);
  });

  test("does not click CODEX when the Codex is open", async () => {
    const run = says({ at: "codex" });
    await openConstruction(run.deps);
    expect(clicksOf(run)).toEqual(["quick ref", "construction"]);
  });

  test("clicks nothing when Construction is open", async () => {
    const run = says({ at: "construction" });
    await openConstruction(run.deps);
    expect(clicksOf(run)).toEqual([]);
  });

  test.each(["codex", "quick ref", "construction"])(
    "a lost click on %s is sent again, and nothing else",
    async (click) => {
      const run = says({ loses: (one, nth) => one === click && nth === 1 });
      await openConstruction(run.deps);
      expect(clicksOf(run)).toEqual(
        WAY_IN.flatMap((one) => (one === click ? [one, one] : [one]))
      );
      expect(run.state.at).toBe("construction");
    }
  );

  test.each([
    { name: "sushi station" },
    { name: "research" },
    { name: "map" },
  ] as const)("opens the Codex over $name, with no key", async (over) => {
    const run = says({ over });
    await openConstruction(run.deps);
    expect(clicksOf(run)).toEqual(WAY_IN);
  });

  test("no click on a button that the game does not take one on", async () => {
    const run = says({ quickRefTakes: false });
    const trip = await goToConstruction(run.deps);
    expect(trip).toBe("failed");
    expect(clicksOf(run)).toEqual(["codex", "quick ref"]);
    expect(run.logs).toContain(
      "warn: no click: the game takes none on Construction in Quick Ref"
    );
  });

  test("leaves a screen that is not known to the picture", async () => {
    const run = says();
    const { whereabouts } = run.deps.game;
    run.deps.game.whereabouts = async () => ({
      ...(await whereabouts())!,
      screen: null,
    });
    expect(await goToConstruction(run.deps)).toBe("cannot tell");
    expect(run.state.clicks).toEqual([]);
  });

  test("a click that never lands: three times, then the picture's own tries", async () => {
    const run = says({ loses: (one) => one === "construction" });
    await expect(openConstruction(run.deps)).rejects.toThrow("3 tries");
    expect(run.logs).toContain("warn: going by the images instead");
    expect(clicksOf(run).filter((one) => one === "construction")).toHaveLength(
      6
    );
  });

  test("is not in while something covers the tabs", async () => {
    const run = says({ at: "construction", covered: (read) => read === "tab" });
    await expect(openConstruction(run.deps)).rejects.toThrow("3 tries");
    expect(run.logs).toContain(
      "warn: try 1 of 3: Construction is open, but its tabs are not in view"
    );
  });

  test("goes on by the picture when the game stops saying it", async () => {
    const run = says();
    const { whereabouts } = run.deps.game;
    let asked = 0;
    run.deps.game.whereabouts = async () =>
      asked++ < 3 ? whereabouts() : null;
    run.deps.game.openScreen = async () => null;
    await openConstruction(run.deps);
    expect(run.state.at).toBe("construction");
  });

  test("a tab the picture shows otherwise is not taken, nor clicked on", async () => {
    const run = says({ at: "construction", tab: "cogs" });
    run.deps.game.openScreen = async () => ({
      name: "construction",
      tab: "buildings",
    });
    await expect(openTab(run.deps, "cogs")).rejects.toThrow(
      "nothing was clicked"
    );
    expect(run.state.clicks).toEqual([]);
  });

  test("a covered Construction is not taken for a closed one", async () => {
    const covered = { at: "construction", covered: () => true } as const;
    const byPicture = sim({ ...covered, covered: (read) => read === "tab" });
    await closeConstruction(byPicture.deps);
    // The picture alone gets this wrong: CODEX stays in view beside it.
    expect(byPicture.state.at).toBe("construction");

    const run = says({ ...covered, covered: (read) => read === "tab" });
    await expect(closeConstruction(run.deps)).rejects.toThrow(
      "nothing was clicked"
    );
  });

  test("the way out", async () => {
    const run = says({ at: "construction" });
    await closeConstruction(run.deps);
    await closeConstruction(run.deps);
    expect(run.state.clicks).toEqual(["close"]);
  });
});

test("a tab that cannot be told is not clicked", async () => {
  const run = sim({ at: "construction", covered: (read) => read === "tab" });
  await expect(openTab(run.deps, "cogs")).rejects.toThrow(
    "nothing was clicked"
  );
  expect(run.state.clicks).toEqual([]);
});

test("the way out is seen by CODEX with no tab in view", async () => {
  const run = sim({ at: "construction" });
  await closeConstruction(run.deps);
  expect(run.state.at).toBe("world");
  await closeConstruction(run.deps);
  expect(run.state.clicks).toEqual(["close"]);
});

describe.skipIf(!hasBackend())("on Frames", () => {
  let backend: TestBackend;
  beforeAll(() => {
    backend = startTestBackend();
  });
  afterAll(() => backend.stop());
  const seenOn = async (frame: string) => {
    const seen = await createFrameGame(
      backend,
      join(import.meta.dir, `frames/${frame}.png`)
    ).look({ ...BOTTOM_BAR, tab: QUICK_REF_TAB, page: QUICK_REF_PAGE });
    return Object.entries(seen).flatMap(([name, [first]]) =>
      first ? [name] : []
    );
  };

  test("ATTACKS covers CODEX while it is open", async () => {
    expect(await seenOn("bar-buttons")).toEqual(["codex", "attacks"]);
    expect(await seenOn("bar-attacks-open")).toEqual(["attacks"]);
  });

  test("the Quick Ref tab, open", async () => {
    expect(await seenOn("codex-quick-ref")).toEqual(["tab", "page"]);
  });
});
