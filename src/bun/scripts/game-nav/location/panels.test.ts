import { expect, test } from "bun:test";
import { createTownSim } from "../testing/town-sim";
import { goTo } from "./go-to";

test("a Quick Ref button that takes no click is not clicked", async () => {
  const { deps, input, log, state } = createTownSim({ map: 1 });
  const end = await goTo(
    {
      ...deps,
      game: {
        ...deps.game,
        whereabouts: async () => {
          const at = await deps.game.whereabouts();
          return at?.quickRef ? { ...at, quickRef: [] } : at;
        },
      },
    },
    "storage"
  );
  expect(end).toBe("failed");
  expect(state.screen).toEqual({ name: "codex", isQuickRef: true });
  // CODEX and the tab, and nothing more.
  expect(input.filter((one) => one.startsWith("click"))).toHaveLength(2);
  expect(log.join()).toContain("takes none on Storage");
});
