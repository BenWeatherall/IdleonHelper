import type { HsvMatcher } from "../../../game/game";

export const W6_BOSS_MATCHER: HsvMatcher = {
  kind: "hsv",
  lower: { h: 0, s: 0, v: 128 },
  upper: { h: 192, s: 255, v: 255 },
};

export const BANNER_HEADER = "world6/boss/banner_header";
/** Only its upper sign: a character next to it covers the lower one. */
export const BANNER = "world6/boss/banner_top";
export const BANNER_RESET = "world6/boss/banner_reset";
export const BOSS_LINE = "world6/boss/boss_line";
/** The line over ENTER, and what stands there after one click on RESET. */
export const ATTEMPTS_LEFT = "world6/boss/attempts_left";
export const RESET_AGAIN = "world6/boss/reset_again";
export const ATTEMPTS_LINE = { x: 25, y: 428, width: 395, height: 28 } as const;

/** The Emperor's face on his HP bar, which only the fight's map has. */
export const HP_BAR_FACE = "world6/boss/hp_bar_face";
export const HP_BAR_FACE_AREA = {
  x: 40,
  y: 40,
  width: 80,
  height: 55,
} as const;
/** His HP on the bar, from the row above the digits. */
export const HP_LINE = { x: 340, y: 58, width: 190 } as const;

export const ENTER_POINT = { x: 220, y: 480 } as const;
export const EXIT_BUTTON_POINT = { x: 25, y: 480 } as const;
export const PORTAL_POINT = { x: 30, y: 420 } as const;

/** The most a change of map may take. */
export const MAP_SHOWS_MS = 12_000;
/** The walk to the portal ends sooner or later: it is clicked again until the
 *  map is left. */
export const PORTAL_SHOWS_MS = 7000;
export const PORTAL_CLICKS = 4;
/** Up the line: nothing on the screen says that the character is there. */
export const CLIMB_MS = 3000;
/** The loot falls a second after the kill (N.js), and is picked up with AUTO
 *  on; nothing on the screen says that all of it is. Seen live: the last of it
 *  5 to 6 s after the kill. */
export const LOOT_MS = 8000;
export const FIGHT_POLL_MS = 250;
/** The walk to the banner, and up the line, by the game's own state. */
export const WALK_MS = 10_000;
/** The character stands when it reads so for this long. */
export const STANDS_MS = 600;
/** The longest the game may tell nothing of a fight. */
export const SILENT_MS = 15_000;
/** Each of his hits heals him 2% (N.js), so his health swings up and down. When
 *  it has reached no new low for this long, the fight is given up. Seen live: a
 *  fight that came down to 2% had almost 15 minutes without one on the way. */
export const STALEMATE_MS = 30 * 60_000;
