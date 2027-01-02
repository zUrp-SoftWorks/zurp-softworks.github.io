// What the foot of every page says (src/components/SiteFooter.astro): the shelf label of the shop itself,
// its name, then its five data, always the five, in this order: who makes it, the sentence that ties it to
// the parent company; the engine that fills its shelves and, on a line of its own, its version, as the engine
// writes it; then the day the site was built and, on a line of its own, the commit built; its source code (the
// organisation on GitHub, a new tab), then how many products are in stock (inStock). The page places it; the
// guard compares it with what the page says (scripts/lib/check-page.mjs, frameProblems). The texts are
// content/site.yml's (`footer`), in a language.

import { fill } from './content.mjs';

/**
 * How many products are in stock: those that have a release published, the one their label says
 * (src/lib/sheet-page.mjs, shelfLabel). Zero is said as it is.
 * @param {readonly { release: unknown }[]} products the products of the built catalog
 */
export const inStock = (products) => products.filter((p) => p.release).length;

/**
 * @param {any} site content/site.yml, in the reader's language (siteContent)
 * @param {{ date: string, rev: string | null, version: string | null, engineHref: string | null, stock: number }} build
 *   the day and the short commit of the build, and the version of the engine (zurp-o-matic/build-stamp.mjs);
 *   `rev` null when it is not known: the day alone, never a made-up one; `version` null likewise: the name of
 *   the engine alone; `engineHref`, the page of the engine when the catalog has one, else null: a link would be
 *   dead; `stock`, inStock of the catalog
 * @returns {{ name: string, fields: Array<{ key: string, label: string, lines: string[], href: string | null, newTab: boolean }> }}
 *   `lines`, a value line by line; the maker's are the pieces of one sentence, one after the other; `href`, where
 *   the whole value leads, in one link
 */
export function footLabel({ name, org, footer }, { date, rev, version, engineHref, stock }) {
  const field = (key, lines, href = null, newTab = false) => ({ key, label: footer[key].label, lines, href, newTab });
  return {
    name,
    fields: [
      field('maker', footer.maker.phrase),
      field('shelves', [footer.shelves.name, ...(version ? [version] : [])], engineHref),
      field('restocked', [date, ...(rev ? [fill(footer.restocked.rev, { rev })] : [])]),
      field('source', [footer.source.name], org.url, true),
      field('stock', [String(stock)]),
    ],
  };
}
