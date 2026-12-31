// The links, the tables and the frames of a page: what the site owes to whoever reads it, by the keyboard and
// with a screen reader too, wherever they stand. Pure checks, called by scripts/check-dist.mjs and tested by
// test/style.test.mjs and test/member.test.mjs.
//
// WHAT SCROLLS (scrollProblems): a frame that scrolls across is a stop of the keyboard, with a role and a
// name in each language of the site.
// THE TABLES (tableProblems, tableLayoutProblems): each has its header cells and a name, and no rule takes a
// part of it out of it.
// THE NEW TABS (newTabProblems): a link that opens one shows it, and no other does.

import { SITE_LANGS } from '../../src/lib/languages.mjs';
import { cascadeOf } from './cascade.mjs';
import { langAttrsOf } from './check-languages.mjs';
import { MANUAL_TEXT } from './check-reflow.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';
import { readingsFor } from './page-style.mjs';

/**
 * Where a link holds the words of a member, and what holds them to the letter: the text of a manual
 * (check-manual.mjs, arrowProblems), the name on a label (check-page.mjs, labelProblems), the quantity of a
 * measurement (check-page.mjs, measurementProblems).
 */
const MEMBER_LINKS = [(a) => MANUAL_TEXT in a, (a) => 'data-label-name' in a, (a) => a['data-cell'] === 'quantity'];

/**
 * The problems of the links of a page that open a new tab: each shows `arrow` and has rel="noopener",
 * no other link of the site shows it. A link whose words are a member's (MEMBER_LINKS) may: another guard
 * holds these to what the member wrote, and refuses there an arrow the site adds.
 * @param {string} arrow content/site.yml `product.newTabArrow`
 * @returns {string[]}
 */
export function newTabProblems(html, where, arrow) {
  const problems = [];
  for (const link of descendants(treeOf(html)).filter((n) => n.tag === 'a')) {
    const blank = link.attrs.target?.toLowerCase() === '_blank';
    const shows = [link, ...descendants(link)].some((n) => n.text.includes(arrow));
    const written = pathOf(link).some((n) => MEMBER_LINKS.some((holds) => holds(n.attrs)));
    const href = JSON.stringify(link.attrs.href ?? '');
    if (blank && !shows) problems.push(`${where}: the link to ${href} opens a new tab without ${arrow}`);
    if (!blank && shows && !written) problems.push(`${where}: the link to ${href} shows ${arrow}, it does not open a new tab`);
    if (blank && !/\bnoopener\b/i.test(link.attrs.rel ?? '')) problems.push(`${where}: the link to ${href} opens a new tab without rel="noopener"`);
  }
  return problems;
}

/** The problems of the tables of a page: each has its header cells, and a name when it is the site's. @returns {string[]} */
export function tableProblems(html, where) {
  return descendants(treeOf(html)).filter((n) => n.tag === 'table').flatMap((table) => {
    const problems = descendants(table).some((n) => n.tag === 'th') ? [] : [`${where}: a table (${nameOf(table)}) has no header cell (<th>)`];
    const written = pathOf(table).some((n) => 'data-manual-text' in n.attrs);
    if (!written && !table.attrs['aria-labelledby'] && !table.attrs['aria-label']) problems.push(`${where}: a table (${nameOf(table)}) has no name (aria-labelledby)`);
    return problems;
  });
}

/**
 * The problems of the tables of a page a rule takes apart: a header, a row or a cell taken out of its table is
 * no longer tied to the others by every screen reader. What a cell holds may be hidden, not the cell.
 * @returns {string[]}
 */
export function tableLayoutProblems(html, css, where) {
  const cascade = cascadeOf(css);
  const parts = descendants(treeOf(html)).filter((n) => ['thead', 'tbody', 'tr', 'th', 'td'].includes(n.tag));
  const found = new Set();
  for (const [view, own] of readingsFor(css, parts, cascade)) {
    for (const n of own) {
      const out = ['position', 'display', 'float'].map((property) => cascade(n, [property], view)).find((d) => d && !/^(static|relative|sticky|table-[a-z-]+)$/i.test(d.value));
      if (out) found.add(`${where}: ${nameOf(n)} is taken out of its table (${out.property}: ${out.value})`);
    }
  }
  return [...found];
}

/**
 * The problems of the frames that scroll across: each is a stop of the keyboard, which not every browser
 * makes of it by itself, with a role and a name, each language of the site's in the page.
 * @returns {string[]}
 */
export function scrollProblems(html, css, where) {
  const cascade = cascadeOf(css);
  const nodes = descendants(treeOf(html)).filter((n) => pathOf(n).some((p) => p.tag === 'body'));
  const found = new Set();
  for (const [view, own] of readingsFor(css, nodes, cascade)) {
    for (const n of own) {
      if (!/^(auto|scroll)\b/i.test(cascade(n, ['overflow', 'overflow-x'], view)?.value ?? '')) continue;
      const at = `${where}: ${nameOf(n)} scrolls across`;
      if (n.attrs.tabindex !== '0') found.add(`${at} and the keyboard does not reach it (tabindex="0")`);
      const title = nodes.find((x) => 'aria-labelledby' in n.attrs && x.attrs.id === n.attrs['aria-labelledby']);
      const names = title ? SITE_LANGS.map((lang) => descendants(title).some((x) => x.attrs.lang === lang && x.text)) : SITE_LANGS.map((lang) => Boolean(langAttrsOf(n)?.['aria-label']?.[lang]));
      if (!n.attrs.role || names.includes(false)) found.add(`${at} without a role and a name in each language of the site (${SITE_LANGS.join(', ')})`);
    }
  }
  return [...found];
}
