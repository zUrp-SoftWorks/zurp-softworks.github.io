// An address that names a heading of a manual the reader does not see (src/lib/manual.mjs, THE ANCHORS):
// the page holds each tab in every language it is written in, and shows one. `…/#usage.en.focus`, copied by
// a reader of English, names for a reader of French a heading that is not displayed: the browser would stay
// where it is. It leads to the block of the tab instead, in the reader's own language: no heading of a
// language is matched with that of another, and the language of the page does not change.
// No import, no DOM of its own: src/components/ManualArrival.astro passes the page.

/**
 * The id of the block an address leads to in place of the heading it names; null when that heading is
 * displayed, or when the address names none of a manual: the browser sees to it.
 * @param {string} hash the fragment of the address, `#` included, as the browser gives it
 * @param {(id: string) => Element | null} byId
 * @returns {string | null}
 */
export function blockInstead(hash, byId) {
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // A malformed escape: as written.
  }
  const named = byId(id);
  // An element that is not displayed, or in one that is not, has no box.
  if (!named || named.getClientRects().length) return null;
  return named.closest('[data-manual-block]')?.id ?? null;
}
