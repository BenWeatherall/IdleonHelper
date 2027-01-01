// The Game-nodes that a skill opens, from any map: the class skills and Eagle
// Eye (ADR 0200). The game names the skills on each page of the attack bar, so
// the bar is turned to the right page and no image is searched for.

import type { LiveWhereabouts, OpenScreen, Point } from "../../../game/game";
import { SHOWS, TAKES_CLICKS_MS } from "../quick-ref-moves";
import { readUntil, type TripDeps } from "../trip";
import { ATTACKS, isAttacks } from "./panels";
import { Barred, type WayIn } from "./way-in";

/** The bar's first slot, and the arrow that turns it back by a page, from the
 *  first to the last. By the game's code: docs/game-data/open-screen.md. */
const FIRST_SLOT: Point = { x: 583, y: 540 };
const SLOT_WIDTH = 61;
const PAGE_BACK: Point = { x: 937, y: 555 };
/** The icon is on its slot when seen this near. */
const SLOT_REACH = 25;

/** The page and the slot; null when the character does not have it there. */
const placeOf = (
  { attackBar }: LiveWhereabouts,
  skill: number
): { page: number; slot: number } | null => {
  const page = attackBar?.pages.findIndex((slots) => slots.includes(skill));
  return page === undefined || page < 0
    ? null
    : { page, slot: attackBar!.pages[page]!.indexOf(skill) };
};

const bySkill = ({
  skill,
  name,
  screen,
  image,
}: {
  /** By the game's own number. */
  skill: number;
  name: string;
  screen: OpenScreen["name"];
  image: string;
}): WayIn => {
  const isThere = (at: LiveWhereabouts) => at.screen?.name === screen;
  const isOnPage = (at: LiveWhereabouts): boolean => {
    const place = placeOf(at, skill);
    return place !== null && place.page === at.attackBar!.page;
  };
  /** Throws before any input when the character does not have it. */
  const mustHave = (at: LiveWhereabouts): void => {
    if (at.attackBar !== null && placeOf(at, skill) === null) {
      throw new Barred(
        `the character in play does not have ${name} on its attack bar`
      );
    }
  };
  const clickIt = async (deps: TripDeps): Promise<void> => {
    const { game, log } = deps;
    const seen = await game.look({ image });
    const at = await game.whereabouts();
    if (at === null || !isAttacks(at) || !isOnPage(at)) {
      return;
    }
    const { slot } = placeOf(at, skill)!;
    const to = { x: FIRST_SLOT.x + SLOT_WIDTH * slot, y: FIRST_SLOT.y };
    // The second source (ADR 0123): a click on another skill would use it.
    if (
      !seen.some(
        ({ point }) =>
          Math.abs(point.x - to.x) <= SLOT_REACH &&
          Math.abs(point.y - to.y) <= SLOT_REACH
      )
    ) {
      log(
        "warn",
        `no click: the game has ${name} in slot ${slot + 1} of the attack bar, but its image is not seen there`
      );
      return;
    }
    await game.click(to);
    await readUntil(deps, isThere, SHOWS.timeoutMs);
  };
  return {
    name,
    isThere,
    from: "anywhere",
    passes: isAttacks,
    spotOf: ({ attackBar }) => `${attackBar?.page}`,
    steps: (deps) => [
      ...ATTACKS.steps(deps).map((step) => ({
        ...step,
        make: async (at: LiveWhereabouts) => {
          mustHave(at);
          await step.make(at);
        },
      })),
      {
        name: `turn the attack bar to ${name}`,
        cost: (at) =>
          isAttacks(at) && placeOf(at, skill) !== null && !isOnPage(at)
            ? 1
            : null,
        after: (at) => {
          const { page, pages } = at.attackBar!;
          return {
            ...at,
            attackBar: {
              pages,
              page: (page + pages.length - 1) % pages.length,
            },
          };
        },
        make: async ({ attackBar }) => {
          await deps.game.click(PAGE_BACK);
          await readUntil(
            deps,
            (next) => next.attackBar?.page !== attackBar!.page,
            SHOWS.timeoutMs
          );
          await deps.wait(TAKES_CLICKS_MS);
        },
      },
      {
        name: `open ${name}`,
        cost: (at) =>
          isAttacks(at) && (placeOf(at, skill) === null || isOnPage(at))
            ? 1
            : null,
        after: (at) => ({ ...at, screen: { name: screen } as OpenScreen }),
        make: async (at) => {
          mustHave(at);
          await clickIt(deps);
        },
      },
    ],
  };
};

export const GRIMOIRE = bySkill({
  skill: 196,
  name: "the Grimoire",
  screen: "grimoire",
  image: "ui/attacks/attack_grimoire",
});
export const COMPASS = bySkill({
  skill: 421,
  name: "the Compass",
  screen: "compass",
  image: "ui/attacks/attack_compass",
});
export const TESSERACT = bySkill({
  skill: 586,
  name: "the Tesseract",
  screen: "tesseract",
  image: "ui/attacks/attack_tesseract",
});
export const EAGLE_EYE = bySkill({
  skill: 310,
  name: "Eagle Eye",
  screen: "trap totals",
  image: "ui/attacks/attack_eagle_eye",
});
