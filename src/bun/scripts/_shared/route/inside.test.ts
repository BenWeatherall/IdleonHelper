import { describe, expect, test } from "bun:test";
import { goInside, type Inside, mustGoInside } from "./inside";

type Parts = { tab: "one" | "two"; trash: "on" | "off" };
const ONE = { x: 1, y: 0 };
const TWO = { x: 2, y: 0 };
const TRASH = { x: 3, y: 0 };

/** Two tabs, and a switch on the second. */
const sim = ({
  tab = "one",
  trash = "on",
  loses = () => false,
  isUnread = () => false,
  showsAfter = 0,
}: {
  tab?: Parts["tab"];
  trash?: Parts["trash"];
  loses?: (click: number) => boolean;
  isUnread?: (clicks: number) => boolean;
  /** How late a click shows. */
  showsAfter?: number;
} = {}) => {
  let t = 0;
  const state = { tab, trash };
  const clicks: number[] = [];
  let late: { at: number; take: () => void }[] = [];
  const inside: Inside<Parts> = {
    read: async () =>
      isUnread(clicks.length)
        ? null
        : state.tab === "two"
          ? { ...state }
          : { tab: state.tab },
    moves: [
      {
        name: "open one",
        from: (at) => at.tab === "two",
        leads: { tab: "one" },
        click: ONE,
      },
      {
        name: "open two",
        from: (at) => at.tab === "one",
        leads: { tab: "two" },
        click: TWO,
      },
      {
        name: "trash off",
        from: (at) => at.tab === "two" && at.trash !== "off",
        leads: { trash: "off" },
        click: TRASH,
      },
    ],
  };
  const deps = {
    game: {
      click: async ({ x }: { x: number }) => {
        clicks.push(x);
        if (loses(clicks.length)) {
          return;
        }
        const take = () => {
          if (x === TRASH.x) {
            state.trash = state.trash === "on" ? "off" : "on";
          } else {
            state.tab = x === ONE.x ? "one" : "two";
          }
        };
        if (showsAfter === 0) {
          take();
        } else {
          late.push({ at: t + showsAfter, take });
        }
      },
    },
    wait: async (ms: number) => {
      t += ms;
      late
        .filter(({ at }) => at <= t)
        .forEach(({ take }) => {
          take();
        });
      late = late.filter(({ at }) => at > t);
    },
    now: () => t,
  };
  return { deps, inside, state, clicks };
};

describe("inside a Game-node", () => {
  test("goes over the tab that the switch is on", async () => {
    const { deps, inside, clicks } = sim();
    const end = await goInside(deps, inside, { trash: "off" });
    expect(end).toMatchObject({ answer: "there", first: { tab: "one" } });
    expect(clicks).toEqual([2, 3]);
  });

  test("there already: no click", async () => {
    const { deps, inside, clicks } = sim({ tab: "two", trash: "off" });
    await mustGoInside(deps, inside, "do it", { tab: ["two"], trash: "off" });
    expect(clicks).toEqual([]);
  });

  test("a switch that is on is clicked once, though it would toggle", async () => {
    const { deps, inside, state, clicks } = sim({ tab: "two" });
    await mustGoInside(deps, inside, "do it", { trash: "off" });
    expect(state.trash).toBe("off");
    expect(clicks).toEqual([3]);
  });

  test("a click that shows late is waited for, not sent again", async () => {
    const { deps, inside, state, clicks } = sim({
      tab: "two",
      showsAfter: 3000,
    });
    await mustGoInside(deps, inside, "do it", { trash: "off" });
    expect(state.trash).toBe("off");
    expect(clicks).toEqual([3]);
  });

  test("a lost click is sent again", async () => {
    const { deps, inside, clicks } = sim({ loses: (n) => n === 1 });
    await mustGoInside(deps, inside, "do it", { tab: "two" });
    expect(clicks).toEqual([2, 2]);
  });

  test("clicks that never land: three, and it says so", async () => {
    const { deps, inside, clicks } = sim({ loses: () => true });
    await expect(
      mustGoInside(deps, inside, "do it", { tab: "two" })
    ).rejects.toThrow("do it: nothing changed after 3 clicks");
    expect(clicks).toHaveLength(3);
  });

  test("what does not read is not clicked on", async () => {
    const { deps, inside, clicks } = sim({ isUnread: () => true });
    await expect(
      mustGoInside(deps, inside, "do it", { tab: "two" })
    ).rejects.toThrow("nothing was clicked");
    expect(clicks).toEqual([]);
  });

  test("after a click that cannot be read back no other is sent", async () => {
    const { deps, inside, clicks } = sim({ isUnread: (n) => n > 0 });
    await expect(
      mustGoInside(deps, inside, "do it", { trash: "off" })
    ).rejects.toThrow("what came of 1 click cannot be told");
    expect(clicks).toEqual([2]);
  });

  test("a state that nothing leads to: no click", async () => {
    const { deps, inside, clicks } = sim({ tab: "two", trash: "off" });
    const { answer } = await goInside(deps, inside, { trash: "on" });
    expect(answer).toBe("no way");
    expect(clicks).toEqual([]);
  });

  test("a move that sends its own clicks again is made once", async () => {
    const { deps, inside } = sim();
    let made = 0;
    const { answer } = await goInside(
      deps,
      {
        ...inside,
        moves: [
          {
            name: "its own",
            from: () => true,
            leads: { tab: "two" },
            make: async () => {
              made++;
            },
            retriesItself: true,
          },
        ],
      },
      { tab: "two" }
    );
    expect(answer).toBe("unchanged");
    expect(made).toBe(1);
  });
});
