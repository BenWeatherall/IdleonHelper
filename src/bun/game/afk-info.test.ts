// The read of the AFK info, run on a stand-in for the game's engine.

import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { afkInfoOf, type RawAfkInfo, READ_AFK_INFO } from "./afk-info";

const read = ({
  menuType2 = 10,
  isStale = 0,
  activity = "FIGHTING",
  /** The bar shows the tiers only while the game gives a multikill. */
  bar = [2.75e24, 5.5e24, 2.95e24] as unknown[],
  parts = [959.4, 1074] as unknown[],
  hasScript = true,
} = {}) => {
  const info = Object.assign([], {
    50: isStale,
    91: 41_771,
    92: 38,
    93: 2.75e24,
    94: 5.5e24,
  });
  const script = {
    _GeneralINFO: info,
    _DummyList2: ["", "", "", "100%", "1241%", "", "", "100%", "0", ...bar],
    _UIinventoryOn2: Object.assign([], { 143: 1 }),
  };
  const engine = {
    gameAttributes: {
      h: {
        MenuType: 5,
        DNSM: { h: { MKtzioDN2: parts[0], MKtzioDN: parts[1] } },
        MenuType2: menuType2,
        AFKtarget: "babaMummy",
        MonsterDefinitionsGET: {
          h: { babaMummy: { h: { Name: "Baba_Yaga", AFKtype: activity } } },
        },
        PixelHelperActor: [
          null,
          {
            behaviors: {
              cache: { h: hasScript ? { ActorEvents_116: { script } } : {} },
            },
          },
        ],
      },
    },
  };
  const raw = runInNewContext(`(${READ_AFK_INFO})`).call({
    engine,
  }) as RawAfkInfo;
  return afkInfoOf(JSON.parse(JSON.stringify(raw)));
};

describe("the read of the AFK info", () => {
  test("tells the exact numbers, over 1e21 too", () => {
    expect(read()).toEqual({
      isOpen: true,
      activity: "FIGHTING",
      target: "Baba Yaga",
      numbers: {
        gains: 1241,
        multikill: {
          percent: 41_771,
          tier: 38,
          damage: 2.95e24,
          tierStart: 2.75e24,
          nextTier: 5.5e24,
          parts: { base: 959.4, perTier: 1074 },
        },
      },
    });
  });

  test("the parts of another multikill are left out", () => {
    const partsOf = (parts: unknown[]) =>
      read({ parts })?.numbers?.multikill?.parts;
    expect(partsOf([112, 112.9])).toBeNull();
    expect(partsOf([undefined, 1074])).toBeNull();
  });

  test("no multikill for a miner, nor without one on the bar", () => {
    const mining = read({ activity: "MINING", bar: [2.06e24, 2.07e24, 1] });
    expect(mining?.activity).toBe("MINING");
    expect(mining?.numbers).toEqual({ gains: 1241, multikill: null });
    expect(read({ bar: ["5K", "9K", 7] })?.numbers?.multikill).toBeNull();
  });

  test("no numbers while it is closed or works them out again", () => {
    expect(read({ menuType2: 0 })).toMatchObject({
      isOpen: false,
      activity: "FIGHTING",
      numbers: null,
    });
    expect(read({ isStale: 1 })).toMatchObject({ isOpen: true, numbers: null });
  });

  test("null without the script", () => {
    expect(read({ hasScript: false })).toBeNull();
  });
});
