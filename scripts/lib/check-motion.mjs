// The motion of the pages, read in their CSS (cascade.mjs): none a reader did not ask for, none without an end,
// costly nor flashing. Pure checks, called by scripts/check-dist.mjs and tested by test/style.test.mjs and
// test/header.test.mjs.
//
// THE MOTION (motionProblems): a transition, an animation or a smooth scroll stands only inside
// `@media (prefers-reduced-motion: no-preference)`.
// THE ANIMATIONS (animationProblems): each plays once, so that none keeps the visitor's machine at work;
// its @keyframes change what a browser composes without drawing again, opacity and transform, and nothing
// else; its opacity gives MAX_FLASHES flashes at most in any second (WCAG 2.3.1), a flash being a pair
// of opposite changes, each change counted in one pair. Written otherwise than it can be read, it fails.

import { cssRules, keyframesOf, splitTop } from './cascade.mjs';

/** The flashes a second may hold. */
export const MAX_FLASHES = 3;

/** @returns {string[]} */
export function motionProblems(css, where) {
  const problems = [];
  for (const r of cssRules(css)) {
    if (r.at.some((a) => /^@media\b/i.test(a) && /prefers-reduced-motion\s*:\s*no-preference/i.test(a) && !/\bnot\b|,/i.test(a))) continue;
    for (const { property, value } of r.declarations) {
      const moves = /^(-webkit-)?(transition|animation)(-name|-duration|-property)?$/.test(property) ? !/^(none|0s|initial|unset)$/i.test(value) : property === 'scroll-behavior' && /smooth/i.test(value);
      if (moves) problems.push(`${where}: \`${r.selectors.join(', ')}\` moves (${property}: ${value}) for a reader who asked for reduced motion: it goes in @media (prefers-reduced-motion: no-preference)`);
    }
  }
  return problems;
}

const seconds = (text) => parseFloat(text) * (/ms$/i.test(text) ? 0.001 : 1);

/**
 * The animations a value of the shorthand `animation` names among `names`: each its name, how long it
 * lasts (s), how many times it plays.
 * @returns {Array<{ name: string | null, duration: number, times: number }>}
 */
export function animationsOf(value, names) {
  return splitTop(value, ',').filter((one) => !/^(none|initial|unset)$/i.test(one)).map((one) => {
    const words = splitTop(one.replace(/\s+/g, ' '), ' ');
    const times = words.find((w) => /^(infinite|[\d.]+)$/i.test(w)) ?? '1';
    return { name: words.find((w) => names.includes(w)) ?? null, duration: seconds(words.find((w) => /^[\d.]+m?s$/i.test(w)) ?? '0s'), times: /^infinite$/i.test(times) ? Infinity : Number(times) };
  });
}

/**
 * The opacity of an animation as it changes: one entry for each change in one direction, `from` and `to`
 * in seconds, `by` how much; null when the @keyframes do not write it whole, 0% and 100% with it, in numbers.
 * @param {Array<{ at: number, declarations: Array<{ property: string, value: string }> }>} frames
 * @returns {Array<{ from: number, to: number, by: number }> | null}
 */
export function changesOf(frames, duration) {
  const points = frames.flatMap(({ at, declarations }) => declarations.filter((d) => d.property === 'opacity').map(({ value }) => ({ at: at * duration, end: at, value: /^[\d.]+%?$/.test(value) ? parseFloat(value) / (value.endsWith('%') ? 100 : 1) : NaN })));
  if (!points.length) return [];
  if (points[0].end !== 0 || points.at(-1).end !== 1 || points.some((p) => Number.isNaN(p.value))) return null;
  const changes = [];
  for (const [i, point] of points.entries()) {
    const by = i ? point.value - points[i - 1].value : 0;
    if (!by) continue;
    const last = changes.at(-1);
    if (last && Math.sign(last.by) === Math.sign(by)) Object.assign(last, { to: point.at, by: last.by + by });
    else changes.push({ from: points[i - 1].at, to: point.at, by });
  }
  return changes;
}

/** The most flashes `changes` (changesOf) put in one second: pairs of opposite changes, none in two pairs, one that is partly in it counted. */
export function flashesIn(changes) {
  return Math.max(0, ...changes.map((first, i) => Math.floor(changes.slice(i).filter((c) => c.from - first.to < 1).length / 2)));
}

/** @returns {string[]} */
export function animationProblems(css, where) {
  const problems = new Set();
  const keyframes = keyframesOf(css);
  for (const { name, frames } of keyframes) {
    for (const { property } of frames.flatMap((f) => f.declarations)) {
      if (!/^(opacity|transform|(-webkit-)?animation-timing-function)$/.test(property)) problems.add(`${where}: @keyframes ${name} changes ${property}: the browser draws again at each frame; opacity and transform alone cost it little`);
    }
  }
  for (const r of cssRules(css)) {
    for (const { property, value } of r.declarations) {
      const at = `${where}: \`${r.selectors.join(', ')}\``;
      if (/^(-webkit-)?animation-(name|duration|iteration-count)$/.test(property)) problems.add(`${at} writes ${property}: ${value}, which is not read: the shorthand animation`);
      if (!/^(-webkit-)?animation$/.test(property)) continue;
      for (const { name, duration, times } of animationsOf(value, keyframes.map((k) => k.name))) {
        if (!name) {
          problems.add(`${at} plays an animation whose @keyframes are not found (${value})`);
          continue;
        }
        if (times !== 1) problems.add(`${at} plays ${name} ${times === Infinity ? 'without an end' : `${times} times`}: an animation plays once`);
        // Two @keyframes of one name: each is read, whichever the browser takes.
        for (const { frames } of keyframes.filter((k) => k.name === name)) {
          const changes = changesOf(frames, duration);
          if (!changes) problems.add(`${where}: the opacity of @keyframes ${name} cannot be read: a number, at 0% and 100% too`);
          else if (flashesIn(changes) > MAX_FLASHES) problems.add(`${at} plays ${name}, ${flashesIn(changes)} flashes in one second, ${MAX_FLASHES} at most`);
        }
      }
    }
  }
  return [...problems];
}
