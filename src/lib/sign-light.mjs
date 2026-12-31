// The light of the signs (src/components/SiteHeader.astro), an old neon tube's: when it falters, and which
// of the two does, the large one of the home page or the small one of the bar. How they do, and how the
// large one lights up as the page loads, are the @keyframes of that component;
// src/components/SignLight.astro plays what is here, on every page.
//
// ONE AT A TIME. The small one when the bar is shown, else the large one when it is on the screen, else
// none. On the home page the bar is shown once its fade has passed INERT_BELOW (src/lib/header-fade.mjs):
// it is not `inert` any more.
// THE COST. Between two falters nothing runs on the visitor's machine: no animation, no frame asked for,
// one timer waiting, for the two signs. It is why a script draws the time of each, not an animation
// without an end.
// FORK. One falter of the large sign in five, drawn at random, is not the ordinary one: the sign goes out but
// for the letters f, o, r, k of « SoftWorks ». Rare on purpose: a secret for who looks. The small sign, where
// it could not be read, never plays it, and nothing is drawn for it.
// THE MARK. A falter is a class on the sign, FALTERS or, for FORK, FORKS, taken off when its animation is over.
// No import, no DOM: src/components/SignLight.astro passes what it reads of the page.

/** The least and the most between two falters, ms. */
export const FALTER_MIN = 40_000;
export const FALTER_MAX = 60_000;
/** The class of a sign while it falters. */
export const FALTERS = 'is-faltering';
/** Its class while it plays FORK instead. */
export const FORKS = 'is-forking';
/** The part of the falters of the large sign that are FORK. */
export const FORK_SHARE = 1 / 5;

/**
 * @param {number} drawn a number drawn at random, 0 to 1
 * @returns {number} the wait before the next falter, ms
 */
export const falterDelay = (drawn) => FALTER_MIN + drawn * (FALTER_MAX - FALTER_MIN);

/**
 * The falter a sign plays, as the class that marks it.
 * @param {'small' | 'home'} sign
 * @param {() => number} random a number drawn at random, 0 to 1, 1 left out; drawn for the large sign alone
 * @returns {typeof FALTERS | typeof FORKS}
 */
export const falterOf = (sign, random) => (sign === 'home' && random() < FORK_SHARE ? FORKS : FALTERS);

/**
 * The sign whose falter would be seen, by its `data-sign`; null when none would, or when none is wanted:
 * the tab is hidden, a reduced motion is asked for.
 * @param {{ hidden: boolean, reduced: boolean, bar: boolean, large: { top: number, bottom: number } | null, height: number }} now
 *   whether the bar is shown; the edges of the large sign from the top of the screen, null on a page
 *   without it; the height of the screen, px
 * @returns {'small' | 'home' | null}
 */
export function signToFalter({ hidden, reduced, bar, large, height }) {
  if (hidden || reduced) return null;
  if (bar) return 'small';
  return large && large.bottom > 0 && large.top < height ? 'home' : null;
}

/**
 * Plays `falter` again and again, each time after a wait drawn anew, on the sign `which` names; when its
 * time comes and `which` names none, that one is skipped. One timer waits at a time.
 * @param {(sign: 'small' | 'home', mark: string) => void} falter given the class of the falter (falterOf)
 * @param {() => 'small' | 'home' | null} which asked when the time comes, not before
 * @param {{ wait?: (then: () => void, ms: number) => unknown, random?: () => number }} [clock] the browser's
 */
export function keepFaltering(falter, which, { wait = (then, ms) => setTimeout(then, ms), random = Math.random } = {}) {
  const next = () =>
    wait(() => {
      const sign = which();
      if (sign) falter(sign, falterOf(sign, random));
      next();
    }, falterDelay(random()));
  next();
}
