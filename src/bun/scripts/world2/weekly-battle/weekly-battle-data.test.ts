import { afterEach, expect, spyOn, test } from "bun:test";
import { fetchWeeklyBattleData } from "./weekly-battle-data";

const spy = spyOn(globalThis, "fetch");
afterEach(() => {
  spy.mockReset();
});

const sheet = (header: string, skulls: string) => {
  spy.mockImplementation(
    (async (url: string) =>
      new Response(
        url.includes("F2:L4")
          ? header
          : url.includes("F10:H50")
            ? skulls
            : "Misc + Trophy,,"
      )) as unknown as typeof fetch
  );
};

test("the dates are those of the sheet in every time zone", async () => {
  sheet(
    "24 Dec 26,,,-,31 Dec 26,,\nMollo Gomm,,,,,,",
    ",5 Skulls,\n1-2-3,,\n2 (FR),,"
  );
  const { info } = await fetchWeeklyBattleData();
  expect(info).toMatchObject({
    dateFrom: "2026-12-24",
    dateTo: "2026-12-31",
    bossName: "Mollo Gomm",
  });
  expect(info.steps[0]).toMatchObject({
    stepName: "Skulls 5",
    steps: [1, 2, 3, 2],
  });
});

test("a week without a strategy says so, and has no steps", async () => {
  sheet("24 Dec 26,,,-,31 Dec 26,,\n#N/A,,,,,,", ",5 Skulls,\n,,");
  const { info } = await fetchWeeklyBattleData();
  expect(info.bossName).toBe("No strategy published for this week");
  expect(info.steps.map(({ steps }) => steps)).toEqual([[], []]);
});
