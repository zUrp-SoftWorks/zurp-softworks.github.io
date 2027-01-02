// The widths of the window, in px, where the layout changes: each has its name and its value here, and is
// written nowhere else. A width is the first of what it opens: `desktop: 860` is a telephone up to 859 px, a
// computer from 860. Past the last one, nothing of the home page changes but the wall on each side of it.
// - In a stylesheet or the <style> of a component, a media query names it: `@media (width >= --desktop)`,
//   `(--two-across <= width < --three-across)`. It is no custom property, which a media query cannot read: PostCSS
//   writes the value in its place (breakpointsInCss, given to Vite by astro.config.mjs), in the build and in the
//   development server alike. The CSS served is plain CSS.
// - In the `sizes` of an image, `under('desktop')` is the condition « narrower than that ».
// A name that is not here stops the build, and is told. Nothing but the table is this site's own.

export const BREAKPOINTS = Object.freeze({
  /** The rows of the catalog, from one place to two, and the furniture with them, its uprights and its sides wider. */
  'two-across': 720,
  /** From a telephone to a computer: the header, on every page; and a box and what is said of it, side by side. */
  desktop: 860,
  /** The rows of the catalog, from two places to three: the shelving is as wide as it gets. */
  'three-across': 1040,
  /** The label of the foot of the page, its own: from a square to two rows. */
  'foot-two-rows': 576,
});

/** The value of a breakpoint, in px; throws on a name that is not one. */
function valueOf(name) {
  if (!Object.hasOwn(BREAKPOINTS, name)) throw new Error(`unknown breakpoint « ${name} »: src/lib/breakpoints.mjs has ${Object.keys(BREAKPOINTS).join(', ')}`);
  return BREAKPOINTS[name];
}

/**
 * The media condition of a window narrower than a breakpoint, for the `sizes` of an image.
 * @param {string} name a name of BREAKPOINTS
 * @returns {string} `(max-width: 859px)`
 */
export const under = (name) => `(max-width: ${valueOf(name) - 1}px)`;

/** The PostCSS plugin that writes, in every media query, the value of a breakpoint in the place of its `--name`. */
export const breakpointsInCss = {
  postcssPlugin: 'breakpoints',
  Once(root) {
    root.walkAtRules(/^media$/i, (rule) => {
      try {
        rule.params = rule.params.replace(/--([\w-]+)/g, (_, name) => `${valueOf(name)}px`);
      } catch (e) {
        throw rule.error(e.message); // with the stylesheet and the line
      }
    });
  },
};
