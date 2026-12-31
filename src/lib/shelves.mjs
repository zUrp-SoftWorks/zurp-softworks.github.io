// The shelves of the home page: one per section of the catalog that holds a product, in display
// order — the sections of content/catalog.yml in their order, then each section a product writes
// out of them, by name (the engine's catalogSections, zurp-o-matic/catalog/assemble.mjs: the order
// of the catalog itself). A section out of content/catalog.yml is published as the sheet writes it
// (the human's principle of 2026-12-03: the site dresses what the members publish, it neither edits
// nor chooses): its shelf is built as a known one's, titled by its value, as written (sectionTitle).
//
// A shelf's anchor (the id of its title, which its <section> is labelled by) is `shelf-<section>`
// when the section is a plain token (letters, digits, `_` and `-`, not starting with `-`) — every
// section of content/catalog.yml is one —, and `shelf--<n>`, n its rank among the shelves, for a
// value written with a space or another character an id would carry badly: `aria-labelledby` reads
// a space as a separator. The two forms never meet: a token never starts with `-`.
//
// THE END OF THE SHELVES. After the last product of the catalog, one place is « More software », the
// places left in its row are free (freePlaces): how many depends on how many places a row has, which
// changes with the width of the screen (PLACES).
//
// THE PRODUCT PUT FORWARD (« New on the shelf ») is the one content/site.yml names by its slug, in the
// optional setting `featured` — the only place where the site names a product —; else, the setting
// absent, empty or no product's slug, the catalog's: the one of the latest release, else the first of
// the catalog's order (featuredOf). A slug of no product never fails the build — a product may be
// renamed or removed between two nightly builds —: the build warns (featuredWarning).
//
// Plain JavaScript, so that the page (src/pages/index.astro), the guard of dist/
// (scripts/lib/check-page.mjs) and the tests share it.

import { catalogSections } from '../../zurp-o-matic/catalog/assemble.mjs';
import { sectionTitle } from './vocabulary.mjs';

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/**
 * The shelves of `products` (in the catalog's order), `sections` content/catalog.yml's
 * (catalogContent()): each `{ id, anchor, title, products }`, a section without a product left out.
 * @template {{ section: string }} P
 * @param {readonly { id: string, title: string }[]} sections
 * @param {readonly P[]} products
 * @returns {Array<{ id: string, anchor: string, title: string, products: P[] }>}
 */
export function shelvesOf(sections, products) {
  return catalogSections(sections, products)
    .map(({ id }, i) => ({
      id,
      anchor: TOKEN.test(id) ? `shelf-${id}` : `shelf--${i + 1}`,
      title: sectionTitle(sections, id),
      products: products.filter((p) => p.section === id),
    }))
    .filter((shelf) => shelf.products.length > 0);
}

/** The places a row of the shelves may have, by width of screen: `--places` of src/pages/index.astro. */
export const PLACES = Object.freeze([1, 2, 3, 4]);

/**
 * The free places that end the last row, when `taken` places are: one entry per place to write in the
 * page, the row lengths of PLACES it is there for — `[[2, 4], [4]]`: one free place in a row of 2, two
 * in a row of 4, none in a row of 1 or 3.
 * @param {number} taken the products of the last shelf, and « More software »
 * @returns {number[][]}
 */
export function freePlaces(taken) {
  const free = (places) => (places - (taken % places)) % places;
  return Array.from({ length: Math.max(...PLACES.map(free)) }, (_, i) => PLACES.filter((places) => free(places) > i));
}

/** The setting `featured` as a slug, '' when absent or empty: YAML reads a slug made of digits as a number. */
const slugOf = (setting) => String(setting ?? '').trim();

/**
 * The product put forward on the home page: the one whose slug is `setting`; without one, the one of
 * the latest release, else — no product has a release — the first in the order of the catalog; null
 * without a product.
 * @template {{ slug: string, release: { publishedAt: string } | null }} P
 * @param {readonly P[]} products in the catalog's order
 * @param {unknown} setting content/site.yml `featured`, as parsed (siteContent)
 * @returns {P | null}
 */
export function featuredOf(products, setting) {
  const chosen = products.find((p) => p.slug === slugOf(setting));
  if (chosen) return chosen;
  const at = (p) => (p.release ? Date.parse(p.release.publishedAt) : -Infinity);
  return products.reduce((best, p) => (best === null || at(p) > at(best) ? p : best), null);
}

/**
 * What the build says of a setting `featured` that is the slug of no product: the key, the value
 * written, the product put forward in its place; null when there is nothing to say.
 * @param {readonly { slug: string, release: { publishedAt: string } | null }[]} products
 * @param {unknown} setting content/site.yml `featured`, as parsed
 * @returns {string | null}
 */
export function featuredWarning(products, setting) {
  const slug = slugOf(setting);
  if (slug === '' || products.some((p) => p.slug === slug)) return null;
  const instead = featuredOf(products, null)?.slug;
  return `content/site.yml: \`featured\` is ${JSON.stringify(slug)}, the slug of no product of the catalog — ${instead ? `${JSON.stringify(instead)} is put forward instead` : 'the catalog is empty, no product is put forward'}`;
}
