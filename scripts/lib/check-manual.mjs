// What a product's page and its manual/ folder must be in dist/ after the build: the blocks of its manual
// as the catalog says, its images in place, nothing of a manual without one.
//
// Pure checks, called by scripts/check-dist.mjs on every product of the built catalog and tested by
// test/manual.test.mjs. Each returns the list of its problems, empty when dist/ is as the catalog
// says (src/lib/manual.mjs). The product page shows the manual (ticket #49, the human's decision of
// 2026-12-02), and the site serves its images, checked here:
//   - THE BLOCKS OF THE PAGE (manualPageProblems): exactly the blocks of the manual the catalog
//     gives (src/lib/sheet-page.mjs, `manual`: one per tab of the vocabulary the product writes, in
//     its order), and no other — none without a manual. Each a <section> anchored by its tab's id
//     ([data-manual-block]), titled by the vocabulary, holding the file it shows rendered
//     ([data-manual-text], its text the one src/lib/manual.mjs renders, `lang` its language), the
//     line of a tab written in one language other than English ([data-manual-fallback]) exactly when
//     the model has one (src/lib/sheet-page.mjs); a tab written in two languages or more holds each of
//     them, and the page is checked once per language as its reader sees it
//     (scripts/lib/check-languages.mjs: each group of the engine's mechanism replaced by the version
//     of that language, else the one shown without JavaScript), the block holding the file that
//     reader reads (src/lib/manual.mjs, manualFileIn); nothing of it hidden (`hidden`, a `display: none` or `visibility: hidden` of its own; `aria-hidden="true"`
//     on the block or its text): each block reads whole without a script; its headings under the block's <h2>, from
//     an <h3>, never skipping a level; each in-page link of it to an id of the page that reader reads —
//     a link may lead each reader elsewhere (src/lib/manual.mjs, linkOf) —, but one its member wrote `#…` to an
//     anchor that does not exist: the catalog's report says it (manualProblems, there). Without JavaScript the
//     page is the one read in English, its links with it (check-languages.mjs, noScriptProblems);
//     no arrow of a new tab in a link that opens none, but one its member wrote (arrowProblems);
//   - THE manual/ FOLDER (dist/<slug>/manual/): exactly the images the site serves of the manual
//     (manualImages: those the files it shows show, that the engine delivered), each a WebP — the
//     site's re-encoding, never the original the engine delivered, byte for byte; no folder without
//     one;
//   - NO ORIGINAL: no file of dist/ is the original of an image the engine delivered, byte for byte
//     (manualOriginalProblems) — Astro copies the original of an imported image unless it goes
//     through its pipeline (src/pages/[slug]/manual/[file].ts says why);
//   - NOTHING UNPUBLISHED: no text file of dist/ holds the marker of the simulator's manual files
//     the site must not publish.
// The weight of every image of dist/ (600 KB) is checked by scripts/check-dist.mjs, on every image.
// The order of every block of the page is checked with the page (scripts/lib/check-page.mjs,
// productPageProblems).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import MarkdownIt from 'markdown-it';
import { MANUAL_HEADING_TOP, MARKDOWN_OPTIONS, manualFileIn, manualHtml, manualImagePath, manualImages, strayAnchors } from '../../src/lib/manual.mjs';
import { productPage, sheetAnchors } from '../../src/lib/sheet-page.mjs';
import { readIn } from '../../src/lib/languages.mjs';
import { pageLanguages, problemsInEachLanguage } from './check-languages.mjs';
import { optionsFor } from './check-page.mjs';
import { descendants, elementsWith, textOf, treeOf } from './html.mjs';

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const show = (v) => JSON.stringify(v);
/** A text as the page shows it, its blanks aside (the build compresses the HTML around it). */
const letters = (html) => textOf(html).replace(/\s+/g, '');

/**
 * Those of `nodes` hidden by an attribute of their own: `hidden`, a style that hides them, and — with `aria` —
 * `aria-hidden="true"`; each its opening tag, as written.
 */
const hiddenTags = (nodes, { shown = true, aria = true } = {}) =>
  nodes
    .filter(({ attrs }) => (shown && ('hidden' in attrs || /(^|;)\s*(display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style ?? ''))) || (aria && attrs['aria-hidden'] === 'true'))
    .map((n) => n.html.slice(n.at, n.open));

/**
 * The problems of the blocks of the manual on the page of `product` (THE BLOCKS OF THE PAGE, above).
 * @param {string} html the page, dist/<slug>/index.html
 * @param {any} product a product of the built catalog, with the site's interpretation
 * @param {any} options as scripts/lib/check-page.mjs's productPageProblems: given once, or by language (optionsFor)
 * @returns {string[]}
 */
export function manualPageProblems(html, product, options) {
  const where = `dist/${product.slug}/index.html`;
  const want = productPage(product, optionsFor(options, null)).manual;
  const held = pageLanguages(html);
  const missing = [...new Set(want.filter((b) => b.langs.length > 1).flatMap((b) => b.langs.filter((l) => !held.includes(l)).map((l) => `${b.id}.${l}`)))];
  const problems = missing.length ? [`${where}: the page holds no version of the files ${missing.join(', ')} of the manual: every language of a tab is in its block`] : [];
  return [...problems, ...problemsInEachLanguage(html, (page, lang) => blockProblems(page, product, productPage(product, optionsFor(options, lang)).manual, lang, optionsFor(options, lang).texts.product.newTabArrow))];
}

/** The anchor a link `#…` names, its escapes read; as written when one is malformed. */
function anchorOf(href) {
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1);
  }
}

/** The links of a rendered text, or of an element of a page, that show something, in its order: the attributes and the text of each. */
const linksOf = (source) => descendants(treeOf(source)).filter((n) => n.tag === 'a').map((n) => ({ attrs: n.attrs, text: textOf(n.inner) })).filter((l) => l.text);

/**
 * The problems of the arrow of a new tab in the links of a manual that open none: a member may write it, the
 * site may not add it. The links of the page are compared with those of the file by the Markdown alone, without
 * src/lib/manual.mjs (manualHtml): an arrow manualHtml added would be on both sides of any comparison with it.
 * @param {any} shown the text of the manual, an element of the page
 * @param {string} markdown the file it shows, as its member wrote it
 */
function arrowProblems(shown, markdown, arrow, at) {
  const written = linksOf(new MarkdownIt(MARKDOWN_OPTIONS).render(markdown));
  return linksOf(shown).flatMap(({ attrs, text }, i) =>
    attrs.target?.toLowerCase() !== '_blank' && text.includes(arrow) && text !== written[i]?.text
      ? [`${at} shows ${arrow} in the link « ${text} », which opens no new tab and is written « ${written[i]?.text ?? ''} »`]
      : [],
  );
}

/** The problems of the blocks of the manual on `html`, the page read in `lang` (null: written once). */
function blockProblems(html, product, want, lang, arrow) {
  const where = `dist/${product.slug}/index.html`;
  const ids = want.map((b) => b.id);
  const problems = [];
  const blocks = elementsWith(html, 'data-manual-block');
  const found = blocks.map((el) => el.attrs['data-manual-block']);
  const why = ids.length ? `the catalog gives ${show(ids)}` : 'the catalog shows no file of a manual for it';
  if (show(found) !== show(ids)) problems.push(`${where}: blocks of the manual ${show(found)} [data-manual-block], expected ${show(ids)} (${why})`);
  const textsAnywhere = elementsWith(html, 'data-manual-text');
  if (textsAnywhere.length !== blocks.length) problems.push(`${where}: ${textsAnywhere.length} text(s) of the manual [data-manual-text] for ${blocks.length} block(s) of the manual: one in each, none elsewhere`);
  for (const b of want) {
    const at = `${where}: the block ${show(b.id)} of the manual`;
    const mine = blocks.filter((el) => el.attrs['data-manual-block'] === b.id);
    if (mine.length !== 1) continue;
    const [el] = mine;
    if (el.tag !== 'section' || el.attrs.id !== b.id) problems.push(`${at} is a <${el.tag}> of id ${show(el.attrs.id ?? null)}, expected a <section> of id ${show(b.id)} (the anchor of its tab)`);
    const title = elementsWith(el, 'data-section-title').map((t) => textOf(t.inner));
    if (show(title) !== show([textOf(b.title)])) problems.push(`${at} is titled ${show(title)}, expected ${show(b.title)} (the vocabulary's)`);
    const text = elementsWith(el, 'data-manual-text');
    // The block hidden in any way; anything in it hidden from the eye; its text, or anything in it, from a screen reader.
    const hidden = [
      ...hiddenTags([el]),
      ...hiddenTags(descendants(el), { aria: false }),
      ...text.flatMap((t) => hiddenTags([t, ...descendants(t)], { shown: false })),
    ];
    if (hidden.length) problems.push(`${at} hides ${hidden.length} element(s) (${hidden.join(', ')}): a block reads whole, without a script: nothing of its own hides it`);
    if (text.length !== 1) {
      problems.push(`${at} holds ${text.length} text(s) [data-manual-text], expected 1`);
      continue;
    }
    const read = readIn(b.langs, lang);
    if ((text[0].attrs.lang ?? null) !== read) problems.push(`${at} is marked lang=${show(text[0].attrs.lang ?? null)}, its file read in ${show(lang ?? 'the page without JavaScript')} is in ${show(read)}`);
    if (letters(text[0].inner) !== letters(manualHtml(product, b.id, ids, lang))) problems.push(`${at} does not say what its file in ${show(read)} says, rendered (src/lib/manual.mjs, manualHtml)`);
    problems.push(...arrowProblems(text[0], manualFileIn(product.manual, b.id, lang).markdown, arrow, at));
    const fallback = elementsWith(el, 'data-manual-fallback');
    if (b.fallback === null && fallback.length) problems.push(`${at} says it is written in another language than English only, its files are in ${show(b.langs)}`);
    if (b.fallback !== null && (fallback.length !== 1 || textOf(fallback[0].inner) !== textOf(b.fallback) || fallback[0].attrs['data-manual-fallback'] !== b.langs[0])) {
      problems.push(`${at} is written in ${show(b.langs[0])} only, and does not say so once: ${show(b.fallback)}`);
    }
    // Its headings under the block's <h2>: from an <h3>, never skipping a level.
    const levels = descendants(text[0]).filter((n) => /^h[1-6]$/.test(n.tag)).map((n) => Number(n.tag[1]));
    let above = MANUAL_HEADING_TOP - 1;
    for (const level of levels) {
      if (level < MANUAL_HEADING_TOP || level > above + 1) {
        problems.push(`${at}: its headings are ${show(levels.map((l) => `h${l}`))}, expected from an h${MANUAL_HEADING_TOP} under the block's h2, never skipping a level`);
        break;
      }
      above = level;
    }
    // Its in-page links: each to an id of the page, or left as its member wrote it.
    const written = strayAnchors(product, manualFileIn(product.manual, b.id, lang), [...ids, ...sheetAnchors(product)], { top: true });
    for (const { attrs } of descendants(text[0]).filter((n) => n.tag === 'a' && n.attrs.href?.startsWith('#'))) {
      const anchor = anchorOf(attrs.href);
      if (!written.includes(anchor) && !elementsWith(html, 'id', anchor).length) problems.push(`${at} links ${attrs.href}, which is not on the page`);
    }
  }
  return problems;
}

/** Whether `bytes` are a WebP file: a RIFF container of the form WEBP. */
const isWebp = (bytes) => bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';

/**
 * The problems of dist/<slug>/manual/ for `product`: exactly the images the site serves of its
 * manual, each a WebP that is not its original byte for byte; no folder when there is none.
 * @param {string} distDir
 * @param {Parameters<typeof manualImages>[0] & { slug: string }} product
 * @returns {string[]}
 */
export function manualDirProblems(distDir, product) {
  const dir = join(distDir, product.slug, 'manual');
  const where = `dist/${product.slug}/manual/`;
  const images = manualImages(product);
  if (!images.length) return existsSync(dir) ? [`${where} exists, the catalog holds no image of a manual the site serves for ${product.slug}`] : [];
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [`${where} is missing, the catalog holds ${images.length} image(s) of its manual`];
  const expected = new Map(images.map((i) => [manualImagePath(product.slug, i), i]));
  const found = walk(dir).map((abs) => relative(distDir, abs).split(sep).join('/'));
  const problems = found.filter((rel) => !expected.has(rel)).map((rel) => `dist/${rel}: not an image of the manual of ${product.slug} in the catalog`);
  for (const [rel, image] of expected) {
    const file = join(distDir, rel);
    if (!existsSync(file)) {
      problems.push(`dist/${rel} is missing (${image.source})`);
      continue;
    }
    const bytes = readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') === image.sha256) problems.push(`dist/${rel} is the original of ${image.source}, served as is: the site serves its re-encoding`);
    else if (!isWebp(bytes)) problems.push(`dist/${rel} is not a WebP image (${image.source})`);
  }
  return problems;
}

/**
 * The files of dist/ that are the original of an image of `product`'s manual, as the engine delivered
 * it (its size and its SHA-256): the site serves its re-encodings only.
 * @param {Array<{ rel: string, abs: string }>} files every file of dist/
 * @param {{ slug: string, manual?: null | { images: Array<{ source: string, size: number, sha256: string }> } }} product
 * @returns {string[]}
 */
export function manualOriginalProblems(files, product) {
  const problems = [];
  for (const image of product.manual?.images ?? []) {
    for (const f of files) {
      if (statSync(f.abs).size !== image.size) continue;
      if (createHash('sha256').update(readFileSync(f.abs)).digest('hex') === image.sha256) {
        problems.push(`dist/${f.rel} is the original of ${image.source} (manual of ${product.slug}), served as is: the site serves its re-encodings only`);
      }
    }
  }
  return problems;
}

/**
 * The marker every file of the simulator's demo manuals that the site must NOT publish carries
 * (ticket #119: Basilisk's api.en.md, Overview.md, notes.en.md — outside the vocabulary — and
 * drafts/assembly.en.md — in a sub-folder; catalog-simulator/README.md). Never in a page of the
 * site: on a build of the organisation it is simply never there.
 */
export const UNPUBLISHED_MARKER = 'ZURP-NOT-PUBLISHED';
/** The text files of dist/ the marker is looked for in. */
const TEXT_EXT = /\.(html|js|mjs|css|json|md|txt|xml|svg)$/i;

/**
 * The files of dist/ that hold UNPUBLISHED_MARKER: a file of a manual the site reports, or does not
 * walk, published all the same.
 * @param {Array<{ rel: string, abs: string }>} files every file of dist/
 * @returns {string[]}
 */
export function unpublishedProblems(files) {
  return files
    .filter((f) => TEXT_EXT.test(f.rel) && readFileSync(f.abs, 'utf8').includes(UNPUBLISHED_MARKER))
    .map((f) => `dist/${f.rel} holds ${UNPUBLISHED_MARKER}: a file of a manual outside the vocabulary, or in a sub-folder of manual/, is published`);
}
