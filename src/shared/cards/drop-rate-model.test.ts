import { describe, expect, test } from "bun:test";
import {
  type StatReading,
  isClose,
  NO_BONUS,
  shownBonus,
  shownDropRate,
  solveAddedPart,
} from "./drop-rate-model";

/** What the game shows for an account, rounded as the game does. */
const readingOf = (
  account: { addedPart: number; rest: number },
  added: number,
  multi: number
): StatReading => {
  const { addedPart, rest } = account;
  const rate = rest * (addedPart + added / 100) * (1 + multi / 100);
  const floored = (n: number) =>
    String(n < 100 ? Math.floor(n * 10) / 10 : Math.floor(n));
  return {
    stat: shownDropRate(
      rate > 999 ? `${Math.floor(rate)}x` : `${rate.toFixed(2)}x`
    )!,
    added: added ? shownBonus(floored(added)) : NO_BONUS,
    multi: multi ? shownBonus(floored(multi)) : NO_BONUS,
  };
};

describe("solveAddedPart", () => {
  test("the owner's account, as the game showed it on 2026-12-25", () => {
    const damage = {
      stat: shownDropRate("357.43x")!,
      added: NO_BONUS,
      multi: NO_BONUS,
    };
    const drops = {
      stat: shownDropRate("371.76x")!,
      added: shownBonus("185"),
      multi: shownBonus("1.7"),
    };
    const part = solveAddedPart(damage, drops)!;
    // The cards' levels say 185.5% and 1.75%, which gives 83.55.
    expect(part.low).toBeLessThan(83.55);
    expect(part.high).toBeGreaterThan(83.55);
    expect(part.low).toBeGreaterThan(80);
    expect(part.high).toBeLessThan(87);
    expect(isClose(part)).toBe(true);
    expect(solveAddedPart(drops, damage)).toEqual(part);
  });

  test("the bounds hold the true part for accounts of every size", () => {
    for (const addedPart of [6, 14, 40, 83.5, 300]) {
      for (const rest of [0.9, 1, 4.278, 20]) {
        for (const [first, second] of [
          [
            [0, 0],
            [185.5, 1.75],
          ],
          [
            [24.5, 1.75],
            [329.9, 0],
          ],
          [
            [60, 0],
            [150, 5.25],
          ],
        ] as const) {
          const account = { addedPart, rest };
          const part = solveAddedPart(
            readingOf(account, first[0], first[1]),
            readingOf(account, second[0], second[1])
          );
          expect(part!.low).toBeLessThanOrEqual(addedPart);
          expect(part!.high).toBeGreaterThanOrEqual(addedPart);
          expect(part!.addedPart).toBeGreaterThan(part!.low);
          expect(part!.addedPart).toBeLessThan(part!.high);
        }
      }
    }
  });

  test("line-ups that add the same tell nothing", () => {
    const account = { addedPart: 83.5, rest: 4 };
    expect(
      solveAddedPart(readingOf(account, 60, 0), readingOf(account, 60, 1.75))
    ).toBeNull();
  });

  test("line-ups that add nearly the same are not close enough", () => {
    const account = { addedPart: 83.5, rest: 4 };
    const part = solveAddedPart(
      readingOf(account, 0, 0),
      readingOf(account, 3.5, 1.75)
    );
    expect(part === null || !isClose(part)).toBe(true);
  });
});

describe("shownDropRate", () => {
  test("two decimals up to 999, whole numbers above", () => {
    const small = shownDropRate("357.43x")!;
    expect(small.low).toBeCloseTo(357.425, 6);
    expect(small.high).toBeCloseTo(357.435, 6);
    expect(shownDropRate("1204x")).toEqual({ low: 1204, high: 1205 });
  });

  test("anything else is not a drop rate", () => {
    for (const text of ["", "x", "35?.43x", "357.43", "1.2.3x"]) {
      expect(shownDropRate(text)).toBeNull();
    }
  });
});
