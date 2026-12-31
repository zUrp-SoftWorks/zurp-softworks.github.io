// The fade of the bar of the home page (src/components/SiteHeader.astro): how far it has come in, from
// 0 (invisible, inert) to 1 (shown, on top of the page), for a position of the scroll.
//
// THE WINDOW. The bar fades in over FADE_SPAN px of scroll, and the fade ENDS when its bottom edge meets
// the full header's: until then the bar, translucent, lies over the ground of the full header only,
// never over the page. For a reader who asked for reduced motion it switches at that same point.
// A SHORT PAGE, in a window almost as high as it is, stops scrolling before that point: the fade then ends
// at the bottom of the page, over the FADE_SPAN before it; on a page that stops before the fade would have
// started, the bar does not come. It is never left translucent where the page stops.
// THE MARKS. The script writes the progress in BAR_SHOWN, a custom property, on the bar and on the full
// header; the bar has SHOWN_CLASS as soon as something of it shows, and is `inert` under INERT_BELOW.
// scripts/lib/page-style.mjs reads the bar with these marks, as it is once shown.
// No import, no DOM: src/components/HeaderFade.astro passes the measures.

/** The length of the fade, in px of scroll. */
export const FADE_SPAN = 100;
/** Under this progress the bar holds no focus and hears no pointer: the full header is still the one. */
export const INERT_BELOW = 0.5;
/** The custom property that holds the progress. */
export const BAR_SHOWN = '--bar-shown';
/** The class of the bar when something of it shows. */
export const SHOWN_CLASS = 'is-shown';

/**
 * @param {number} scrollY the position of the scroll, px
 * @param {number} fullHeight the height of the full header, px
 * @param {number} barHeight the height of the bar, px
 * @param {boolean} [reduce] a reduced motion is asked for: a switch, not a fade
 * @param {number} [maxScroll] how far the page scrolls, px
 * @returns {number} 0 to 1, to the thousandth
 */
export function fadeProgress(scrollY, fullHeight, barHeight, reduce = false, maxScroll = Infinity) {
  const meet = Math.max(1, fullHeight - barHeight);
  // One pixel less: a browser gives the heights rounded, and may stop a part of a pixel before them.
  const bottom = maxScroll - 1;
  if (bottom <= Math.max(0, meet - FADE_SPAN)) return 0;
  const end = Math.min(meet, bottom);
  if (reduce) return scrollY >= end ? 1 : 0;
  const start = Math.max(0, end - FADE_SPAN);
  return Math.round(Math.min(1, Math.max(0, (scrollY - start) / (end - start))) * 1000) / 1000;
}
