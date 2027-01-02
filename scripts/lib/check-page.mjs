// What the pages of dist/ must say: every page its frame (the header, in the form of the page, the foot),
// the home page its shelves, a product's page its product — as the BUILT CATALOG carries it, each part exactly
// when its datum is. Pure checks, called by scripts/check-dist.mjs and tested by test/page.test.mjs and
// test/home.test.mjs. They find the parts by their `data-*` attributes (html.mjs), never by a class: where a part
// stands in the drawing and what it looks like is not held here.
//
// A page is read once per language it holds, as its reader sees it (scripts/lib/check-languages.mjs),
// against the site's words in that language and the product in it (src/lib/languages.mjs, inLanguage).
// What each part says is src/lib/sheet-page.mjs's model, and what the foot says src/lib/foot-label.mjs's,
// which the tests hold to texts written by hand.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_LANG, SITE_LANGS, WRITTEN_ONCE, inLanguage, pageLangs, shownFieldsOf, siteLangOf, slotFieldsOf } from '../../src/lib/languages.mjs';
import { footLabel } from '../../src/lib/foot-label.mjs';
import { SHEET_DATA } from '../../src/lib/sheet-data.mjs';
import { ANCHORS, productBox, productPage, shelfLabel, soonText } from '../../src/lib/sheet-page.mjs';
import { listingComment, listingScript } from '../../src/lib/listing.mjs';
import { featuredOf } from '../../src/lib/shelves.mjs';
import { attributeLanguages, pageLanguages, problemsInEachLanguage } from './check-languages.mjs';
import { MANUAL_TEXT } from './check-reflow.mjs';
import { classesOf, descendants, elementsWith, pathOf, textIn, textOf, treeOf } from './html.mjs';

/** The fields of a product the pages show that a sheet may write by language. */
export const PAGE_FIELDS = Object.freeze(['tagline', 'category', 'slogan', 'posterAlt', ...SHEET_DATA]);

/**
 * The options of the models for a reader of `lang` (null: the page without JavaScript): given by
 * language — a function of a language of the site, pageOptionsIn —, or once.
 */
export const optionsFor = (options, lang) => (typeof options === 'function' ? options(siteLangOf(lang)) : options);

const show = (v) => JSON.stringify(v);
const same = (a, b) => show(a) === show(b);
const said = (html, name, value) => elementsWith(html, name, value).map((n) => textIn(n));
/** The words of the site or of a sheet as a page shows them: blanks folded, a `<x>` a member writes kept, a text as any other. */
const words = (v) => String(v).replace(/\s+/g, ' ').trim();

/** One element [name] saying `want`, or none when `want` is null. */
function saysProblems(html, name, want, where) {
  const got = said(html, name);
  const expected = want === null || want === undefined ? [] : [words(want)];
  return same(got, expected) ? [] : [`${where}: [${name}] says ${show(got)}, expected ${show(expected)}`];
}

/** The marks of the elements that say what a member writes: its sheet's texts, its manual's. */
const MEMBER_TEXTS = ['data-new-name', 'data-new-tagline', 'data-new-category', 'data-new-slogan', 'data-shelf-title', 'data-label', 'data-product-name', 'data-tagline', 'data-detail', 'data-command', 'data-cell', 'data-conditions', 'data-field', 'data-entry-text', MANUAL_TEXT];

// --- The frame of every page ---------------------------------------------------------------------

/**
 * The problems of the header, in its two forms ([data-fascia], src/components/SiteHeader.astro): on the
 * home page the full header, a <header> whose <h1> is the large sign, then the bar, inert as the page is
 * served; on another page the bar alone, the <header>, never inert. Each form has one sign, the motto of
 * the house, then under it the pitch, each once and to the letter, and one button of the languages. Nothing
 * else of the page has any, and no page says the motto nor the pitch again under its header — what a member writes
 * is its own, and is left out (MEMBER_TEXTS). No menu: the sign, which leads to the home page, is the only link of
 * each form. The large one is a link in the <h1>, its only stop of the keyboard; both are read as the sign's alt text,
 * the site's name, and nothing else. The languages of the site are offered in their order, English first, in the
 * document, so to the eye and to the keyboard alike.
 */
function headerProblems(html, where, home, site, pitch) {
  const problems = [];
  const page = treeOf(html);
  const body = descendants(page);
  const marked = (nodes, name) => nodes.filter((n) => name in n.attrs);
  const forms = marked(body, 'data-fascia');
  const want = home ? [['full', 'header'], ['bar', 'div']] : [['bar', 'header']];
  const got = forms.map((n) => [n.attrs['data-fascia'], n.tag]);
  if (!same(got, want)) problems.push(`${where}: its header [data-fascia] is ${show(got)}, expected ${show(want)}`);
  const headers = body.filter((n) => n.tag === 'header' && n.parent.tag === 'body').length;
  if (headers !== 1) problems.push(`${where}: ${headers} <header> of the page, expected one`);
  for (const [name, what] of [['data-sign', 'sign'], ['data-motto', 'motto'], ['data-pitch', 'pitch'], ['data-langs', 'button of the languages']]) {
    const n = marked(body, name).length;
    if (n !== want.length) problems.push(`${where}: ${n} ${what}(s) [${name}], expected ${want.length}: one in each form of its header`);
  }
  const h1 = body.filter((n) => n.tag === 'h1');
  if (h1.length !== 1) problems.push(`${where}: ${h1.length} <h1>, expected one`);
  if (home && !(h1[0] && marked(descendants(h1[0]), 'data-sign').some((n) => n.attrs['data-sign'] === 'home'))) problems.push(`${where}: its <h1> is not the sign`);
  // What the page says under its header, in its order, but what a member writes.
  const apart = ['data-fascia', ...MEMBER_TEXTS];
  const again = textIn(body.find((n) => n.tag === 'body') ?? page, (n) => apart.some((name) => name in n.attrs)).toLowerCase();
  for (const [what, line] of [['motto', site.header.subtitle], ['pitch', pitch]]) if (again.includes(words(line).toLowerCase())) problems.push(`${where}: it says the ${what} ${show(line)} again, out of its header`);
  for (const form of forms) {
    const kind = form.attrs['data-fascia'];
    const at = `${where}, the ${kind === 'full' ? 'full header' : 'bar'}`;
    const inside = descendants(form);
    const size = kind === 'full' ? 'home' : 'small';
    const signs = marked(inside, 'data-sign').map((n) => [n.attrs['data-sign'], n.attrs.alt]);
    if (!same(signs, [[size, site.name]])) problems.push(`${at}: the sign [data-sign] is ${show(signs)}, expected one, ${size}, named ${show(site.name)}`);
    const lines = inside.filter((n) => 'data-motto' in n.attrs || 'data-pitch' in n.attrs).map((n) => ['data-motto' in n.attrs ? 'motto' : 'pitch', wholeText(n)]);
    const said = [['motto', words(site.header.subtitle)], ['pitch', words(pitch)]];
    if (!same(lines, said)) problems.push(`${at}: it says ${show(lines)}, expected ${show(said)}`);
    const links = inside.filter(isLink).map((n) => n.attrs.href);
    if (!same(links, ['/'])) problems.push(`${at}: its links lead to ${show(links)}, expected ["/"]: no menu`);
    const choices = marked(inside, 'data-lang-choice');
    const offered = choices.map((n) => n.attrs['data-lang-choice']).filter((l) => SITE_LANGS.includes(l));
    if (!same(offered, SITE_LANGS)) problems.push(`${at}: its languages are offered in the order ${show(offered)}, expected ${show(SITE_LANGS)}`);
    const names = marked(inside, 'data-langs').map((n) => n.attrs['aria-label']);
    if (!same(names, [site.languages.label])) problems.push(`${at}: its button(s) of the languages [data-langs] are named ${show(names)}, expected one, ${show(site.languages.label)}`);
    const link = marked(inside, 'data-sign')[0]?.parent;
    if (kind === 'full') {
      if (link?.tag !== 'a' || link.attrs.href !== '/' || link.parent.tag !== 'h1') problems.push(`${at}: the large sign is not a link to the home page, in the <h1>`);
      const title = inside.filter((n) => pathOf(n).some((p) => p.tag === 'h1'));
      const stops = title.filter(isStop);
      if (stops.length !== 1 || stops[0] !== link) problems.push(`${at}: the keyboard stops on ${show(stops.map((n) => n.tag))} in its <h1>, expected the link of the sign alone`);
      const more = title.flatMap((n) => [textOf(n.text), n.attrs['aria-label'], n.attrs['aria-labelledby']]).filter(Boolean);
      if (more.length || title.some(isHidden)) problems.push(`${at}: its <h1> is not read as the name of the sign alone${more.length ? `: ${show(more)}` : ', it is hidden from a screen reader'}`);
      continue;
    }
    if (link?.tag !== 'a' || link.attrs.href !== '/' || link.attrs['aria-label'] !== site.header.homeLabel) problems.push(`${at}: the small sign is not a link to the home page, named ${show(site.header.homeLabel)}`);
    if ('inert' in form.attrs !== home) problems.push(`${at} is ${home ? 'not inert as the page is served: a keyboard would reach what nobody sees' : 'inert: nobody can use the header of the page'}`);
  }
  return problems;
}

/**
 * The problems of the foot of a page: one label of the shop [data-foot-label], which says its name, then its
 * five data (src/lib/foot-label.mjs), no other and in their order, each a term and its value, for the eye
 * and for a screen reader alike — but the arrow of a new tab, for the eye alone —; nothing beside them; and
 * the links of the data alone, each where it leads, in a new tab or not.
 */
function footProblems(foot, { site, builds, engineHref, stock }, where) {
  const inside = descendants(foot);
  const labels = inside.filter((n) => 'data-foot-label' in n.attrs);
  if (labels.length !== 1) return [`${where}: ${labels.length} label(s) of the shop [data-foot-label] in its foot, expected one`];
  const wants = builds.map((build) => footLabel(site, { ...build, engineHref, stock }));
  const arrow = site.product.newTabArrow;
  const readText = (n) => textOf([n, ...descendants(n)].filter((x) => !isHidden(x)).map((x) => x.text).join(' '));
  const problems = [];
  const read = (value) => words(value.join(' '));
  // Each datum: a <dt> then a <dd>, in a <div> of the <dl>, the only form that ties them.
  const cells = inside.filter((n) => n.tag === 'dl').flatMap((dl) => dl.children);
  const got = cells.map((n) => [n.attrs['data-foot-field'] ?? null, n.children.map((c) => c.tag).join(' '), ...n.children.flatMap((c) => [wholeText(c), readText(c)])]);
  const fields = wants.map((want) => want.fields.map((f) => [f.key, 'dt dd', words(f.label), words(f.label), read([...f.lines, ...(f.newTab ? [arrow] : [])]), read(f.lines)]));
  if (!fields.some((f) => same(got, f))) problems.push(`${where}: the label of its foot says ${show(got)}, expected ${show(fields[0])}`);
  const all = wants.map((want, i) => words([want.name, ...fields[i].flatMap((f) => [f[2], f[4]])].join(' ')));
  if (!all.includes(textIn(foot))) problems.push(`${where}: its foot says ${show(textIn(foot))}, expected ${show(all[0])}`);
  const links = inside.filter(isLink).map((n) => [n.parent.parent?.attrs['data-foot-field'] ?? null, n.attrs.href, n.attrs.target ?? null, readText(n)]);
  const leads = wants[0].fields.filter((f) => f.href).map((f) => [f.key, f.href, f.newTab ? '_blank' : null, read(f.lines)]);
  if (!same(links, leads)) problems.push(`${where}: the links of its foot are ${show(links)}, expected ${show(leads)}`);
  return problems;
}

/**
 * @param {string} html a page of dist/, read in one language
 * @param {string} where
 * @param {{ home: boolean, site: any, pitch: string, builds: Array<{ date: string, rev: string | null, version: string | null }>, engineHref: string | null, stock: number }} want
 *   `site` content/site.yml and `pitch` content/home/pitch.md, in the reader's language, `builds` the
 *   builds the foot may say, each with the version of the engine, `stock` the products in stock (src/lib/foot-label.mjs, inStock)
 */
export function frameProblems(html, where, { home, site, pitch, builds, engineHref, stock }) {
  const problems = headerProblems(html, where, home, site, pitch);
  const [foot, ...others] = elementsWith(html, 'data-footer');
  if (!foot || others.length) return [...problems, `${where}: ${others.length + (foot ? 1 : 0)} foot(s) [data-footer], expected one`];
  return [...problems, ...footProblems(foot, { site, builds, engineHref, stock }, where)];
}

/** The lines of a page, from its first, that hold the listing. */
const LISTING_LINES = 20;

/**
 * The problems of the listing for the curious (src/lib/listing.mjs) in a page as it is served: whole in a
 * comment of its first lines, said by one script to the console, and nothing before the doctype, which would
 * take the page out of the standards mode.
 * @param {string} html
 * @param {string} where
 * @param {string} listing content/'s, siteListing
 */
export function listingProblems(html, where, listing) {
  const problems = [];
  if (!/^<!doctype html>/i.test(html)) problems.push(`${where}: does not start with <!doctype html>`);
  const comment = listingComment(listing);
  const { comments } = treeOf(html);
  const at = comments.find((c) => c.text === comment)?.at ?? -1;
  if (at < 0) problems.push(`${where}: no comment holds the listing ${show(listing)}${comments.filter((c) => /\bPRINT\b/.test(c.text)).map((c) => `, one holds ${show(c.text)}`).join('')}`);
  else {
    const last = html.slice(0, at + comment.length).split('\n').length;
    if (last > LISTING_LINES) problems.push(`${where}: the comment of the listing ends on line ${last}, expected in the first ${LISTING_LINES}`);
  }
  const said = descendants(treeOf(html)).filter((n) => n.tag === 'script' && !Object.keys(n.attrs).length && n.inner === listingScript(listing)).length;
  if (said !== 1) problems.push(`${where}: ${said} script(s) say the listing in the console, expected one`);
  return problems;
}

// --- The box and the label of a product, wherever they stand ---------------------------------------

/** The problems of the box of `product` in `html`: one image, its own poster or the drawn box, its alt text. */
export function boxProblems(html, product, options, where) {
  const boxes = elementsWith(html, 'data-box');
  if (boxes.length !== 1) return [`${where}: ${boxes.length} box(es) [data-box], expected one`];
  const [{ attrs }] = boxes;
  const want = productBox(product, options);
  const problems = [];
  if (attrs['data-slug'] !== product.slug) problems.push(`${where}: its box is ${show(attrs['data-slug'])}'s`);
  if (attrs['data-box'] !== (want.own ? 'own' : 'provisional')) problems.push(`${where}: its box is ${show(attrs['data-box'])}, the catalog ${want.own ? 'carries its poster' : 'carries no poster'}`);
  if (!want.own && (attrs.src !== want.src || 'srcset' in attrs)) problems.push(`${where}: its box shows ${show(attrs.src ?? null)}, expected the one the site draws, ${want.src}, alone`);
  if (attrs.alt !== words(want.alt)) problems.push(`${where}: the alt text of its box is ${show(attrs.alt ?? null)}, expected ${show(want.alt)}`);
  return problems;
}

/** The problems of the shelf label of `product` in `html`: its name, and its four data, no other, each with its tooltip when it has one. */
export function labelProblems(html, product, options, where) {
  const labels = elementsWith(html, 'data-label');
  if (labels.length !== 1) return [`${where}: ${labels.length} shelf label(s) [data-label], expected one`];
  const [label] = labels;
  const want = shelfLabel(product, options);
  const problems = saysProblems(label, 'data-label-name', want.name, where);
  const data = elementsWith(label, 'data-label-field');
  const got = data.map((el) => [el.attrs['data-label-field'], textIn(el)]);
  const fields = want.fields.map((f) => [f.key, words(f.value)]);
  if (!same(got, fields)) problems.push(`${where}: its shelf label says ${show(got)}, expected ${show(fields)}`);
  const titles = data.map((el) => el.attrs.title ?? null);
  const wanted = want.fields.map((f) => (f.title ? words(f.title) : null));
  if (!same(titles, wanted)) problems.push(`${where}: the tooltips of its shelf label are ${show(titles)}, expected ${show(wanted)}`);
  const terms = descendants(label).filter((n) => n.tag === 'dt').map((n) => textIn(n));
  if (!same(terms, want.fields.map((f) => words(f.label)))) problems.push(`${where}: its shelf label names its data ${show(terms)}, expected ${show(want.fields.map((f) => f.label))}`);
  return problems;
}

// --- The way to the page of a product -------------------------------------------------------------

const isLink = (n) => n.tag === 'a' && 'href' in n.attrs;
/** Whether the keyboard stops on `n`. */
const isStop = (n) => ('tabindex' in n.attrs ? Number(n.attrs.tabindex) >= 0 : isLink(n) || ['button', 'input', 'select', 'textarea', 'summary'].includes(n.tag));
const isHidden = (n) => pathOf(n).some((p) => p.attrs['aria-hidden'] === 'true');
const wholeText = (n) => textOf([n, ...descendants(n)].map((x) => x.text).join(' '));

/**
 * The problems of the way to the page of a product, from the place `scope` of the home page: its box
 * leads there, by the link [data-box-link] laid over it (that it covers the box is check-clicks.mjs's,
 * areaProblems); what is beside the box, by the link `own`, the one stop of the keyboard and the one link
 * of a screen reader, named `name`; no other link; the box and the label still read.
 * @param {any} scope an element of the page (html.mjs)
 * @param {{ slug: string, name: string, own: (n: any) => boolean, what: string }} want
 */
function wayProblems(scope, { slug, name, own, what }, where) {
  const inside = descendants(scope);
  const href = `/${slug}/`;
  const problems = [];
  const box = inside.find((n) => 'data-box' in n.attrs);
  const over = inside.filter((n) => 'data-box-link' in n.attrs);
  const beside = inside.filter((n) => isLink(n) && own(n));
  const leads = (links) => links.length === 1 && isLink(links[0]) && links[0].attrs.href === href;
  if (!leads(over) || over[0].parent !== box?.parent) problems.push(`${where}: its box does not lead to ${href}: it has ${show(over.map((n) => n.attrs.href ?? null))} [data-box-link] beside it, expected one link`);
  if (!leads(beside)) problems.push(`${where}: its ${what} does not lead to ${href}: its links are ${show(beside.map((n) => n.attrs.href))}, expected one`);
  const others = inside.filter((n) => isLink(n) && !over.includes(n) && !beside.includes(n));
  if (others.length) problems.push(`${where}: another link, to ${show(others.map((n) => n.attrs.href))}`);
  const stops = inside.filter(isStop);
  if (stops.length !== 1 || stops[0] !== beside[0]) problems.push(`${where}: the keyboard stops ${stops.length} time(s) in it, on ${show(stops.map((n) => n.attrs.href ?? n.tag))}, expected once, on the link of its ${what}`);
  const read = inside.filter((n) => isLink(n) && !isHidden(n)).map((n) => n.attrs['aria-label'] ?? ('aria-labelledby' in n.attrs ? `#${n.attrs['aria-labelledby']}` : wholeText(n)));
  if (!same(read, [words(name)])) problems.push(`${where}: a screen reader has the links ${show(read)}, expected one, ${show(name)}`);
  for (const n of inside.filter((x) => 'data-box' in x.attrs || 'data-label' in x.attrs)) if (isHidden(n)) problems.push(`${where}: its ${'data-box' in n.attrs ? 'box' : 'label'} is hidden from a screen reader (aria-hidden)`);
  return problems;
}

/** The problems of the ways of the home page: from the product put forward, from each place of the catalog, and from nowhere else in it. */
function homeWayProblems(html, { products, featured, site }, where) {
  const body = descendants(treeOf(html));
  const part = (id) => body.find((n) => n.attrs['data-home'] === id);
  const problems = featured ? wayProblems(part('new'), { slug: featured.slug, name: site.home.tellMore, own: (n) => 'data-new-link' in n.attrs && pathOf(n).some((p) => 'data-plate' in p.attrs), what: 'plate' }, `${where}, the product put forward`) : [];
  for (const p of products) {
    const slot = descendants(part('catalog')).find((n) => n.attrs['data-slot'] === p.slug);
    if (slot) problems.push(...wayProblems(slot, { slug: p.slug, name: p.name, own: (n) => pathOf(n).some((x) => 'data-label' in x.attrs), what: 'label' }, `${where}, the place of ${p.slug}`));
  }
  const stray = descendants(part('catalog')).filter((n) => (isLink(n) || isStop(n)) && !pathOf(n).some((p) => 'data-slot' in p.attrs));
  if (stray.length) problems.push(`${where}: the catalog leads somewhere out of the places of its products: ${show(stray.map((n) => n.attrs.href ?? n.tag))}`);
  return problems;
}

/** The problems of the box and of the label on the page of their product: no link leads from them to the page one is on. */
function noWayProblems(html, where) {
  const parts = descendants(treeOf(html)).filter((n) => 'data-box' in n.attrs || 'data-label' in n.attrs);
  const linked = parts.filter((n) => [...pathOf(n), ...descendants(n), ...n.parent.children].some(isLink));
  return linked.map((n) => `${where}: its ${'data-box' in n.attrs ? 'box' : 'label'} is a link, on the page it would lead to`);
}

// --- The home page -------------------------------------------------------------------------------

/** The problems of the languages of the home page: it holds every one a field it shows of a product is written in, `featured` the product put forward (null: none). */
export function homeLanguageProblems(html, products, featured) {
  const missing = missingLanguages(html, products.flatMap((p) => slotFieldsOf(p, p === featured).map((f) => [f, p[f]])));
  return missing.length ? [`dist/index.html: holds no version in ${missing.join(', ')}, which a sheet writes`] : [];
}

/** The languages `fields` (`[name, value]`) are written in and `html` does not hold: in its texts, or, for an alt text, in its attributes. */
function missingLanguages(html, fields) {
  const [texts, attributes] = [pageLanguages(html), attributeLanguages(html)];
  const unheld = ([name, value]) => pageLangs([value]).filter((l) => !texts.includes(l) && !(name === 'posterAlt' && attributes.includes(l)));
  return [...new Set(fields.flatMap(unheld))];
}

/**
 * @param {string} html dist/index.html, read in one language
 * @param {{ products: any[], shelves: Array<{ id: string, title: string, products: any[] }>, site: any,
 *   options: any }} want in the reader's language
 */
export function homeProblems(html, { products, shelves, site, options }) {
  const where = 'dist/index.html';
  const problems = [];
  const featured = featuredOf(products, site.featured);
  const order = [...(featured ? ['new'] : []), 'catalog', 'low'];
  const parts = elementsWith(html, 'data-home');
  const foot = elementsWith(html, 'data-footer')[0];
  if (!same(parts.map((p) => p.attrs['data-home']), order) || !(elementsWith(html, 'data-fascia').at(-1)?.at < parts[0]?.at && parts.at(-1)?.at < foot?.at)) {
    return [`${where}: its parts are ${show(parts.map((p) => p.attrs['data-home']))}, expected the header, ${order.join(', ')}, the foot`];
  }
  const part = Object.fromEntries(parts.map((p) => [p.attrs['data-home'], p]));
  const heads = (el) => descendants(el).filter((n) => n.tag === 'h2').map((n) => textIn(n));
  for (const [id, title] of [['new', site.home.newTitle], ['catalog', site.home.catalogTitle]]) {
    if (part[id] !== undefined && !same(heads(part[id]), [words(title)])) problems.push(`${where}: the part ${id} is titled ${show(heads(part[id]))}, expected ${show(title)}`);
  }
  if (featured) {
    const slug = parts.find((p) => p.attrs['data-home'] === 'new').attrs['data-product'];
    if (slug !== featured.slug) problems.push(`${where}: the product put forward is ${show(slug)}, expected ${show(featured.slug)} (content/site.yml \`featured\`, else the latest release, else the first)`);
    problems.push(
      ...boxProblems(part.new, featured, options, `${where}, the product put forward`),
      ...saysProblems(part.new, 'data-new-name', featured.name, where),
      ...saysProblems(part.new, 'data-new-tagline', featured.tagline, where),
      ...saysProblems(part.new, 'data-new-category', featured.category, where),
      ...saysProblems(part.new, 'data-new-slogan', featured.slogan, where),
      ...saysProblems(part.new, 'data-soon', soonText(featured, options), where),
      ...saysProblems(part.new, 'data-new-link', site.home.tellMore, where),
    );
  }
  // A section is titled when there are two or more: alone, the title of the part says it.
  const got = elementsWith(part.catalog, 'data-shelf').map((s) => [s.attrs['data-shelf'], said(s, 'data-shelf-title').join() || null, elementsWith(s, 'data-slot').map((x) => x.attrs['data-slot'])]);
  const want = shelves.map((s) => [s.id, shelves.length > 1 ? words(s.title) : null, s.products.map((p) => p.slug)]);
  if (!same(got, want)) problems.push(`${where}: its shelves are ${show(got)}, expected ${show(want)}`);
  for (const p of products) {
    const [slot] = elementsWith(part.catalog, 'data-slot', p.slug);
    if (!slot) continue;
    const at = `${where}, the place of ${p.slug}`;
    problems.push(...boxProblems(slot, p, options, at), ...labelProblems(slot, p, options, at));
    if (!(elementsWith(slot, 'data-box')[0]?.at < elementsWith(slot, 'data-label')[0]?.at)) problems.push(`${at}: its box is not over its label`);
  }
  problems.push(...homeWayProblems(html, { products, featured, site }, where));
  problems.push(...saysProblems(html, 'data-more-title', site.home.moreTitle, where), ...saysProblems(html, 'data-more', site.home.moreText, where), ...endProblems(html, where), ...pictureProblems(html, 'sticker', site.home.sticker, 'new', where), ...pictureProblems(html, 'carton', site.home.carton, 'low', where), ...lowShelfProblems(html, where), ...ornamentProblems(html, where));
  return problems;
}

/** The problems of the end of the catalog: « More software » at the place after the last product, then free places alone, which say nothing and are hidden from a screen reader. */
function endProblems(html, where) {
  const places = descendants(treeOf(html)).filter((n) => ['data-slot', 'data-reserved', 'data-free'].some((name) => name in n.attrs));
  const at = places.findIndex((n) => 'data-reserved' in n.attrs);
  const problems = [];
  if (at < 0 || places.filter((n) => 'data-reserved' in n.attrs).length > 1 || places.some((n, i) => (i < at) !== 'data-slot' in n.attrs) || places[at].parent !== places[at - 1]?.parent || !descendants(places[at]).some((n) => 'data-more' in n.attrs)) {
    problems.push(`${where}: the place kept for the next releases [data-reserved] is not the one after the last product`);
  }
  for (const n of places.filter((x) => 'data-free' in x.attrs)) {
    if (n.attrs['aria-hidden'] !== 'true') problems.push(`${where}: a free place is not hidden from a screen reader (aria-hidden)`);
    if ([n, ...descendants(n)].some((x) => x.text || x.tag === 'a' || x.tag === 'img')) problems.push(`${where}: a free place is not empty`);
  }
  return problems;
}

/** Whether an element acts: a link, a button, or what the keyboard may reach. */
const acts = (n) => ['a', 'button'].includes(n.tag) || 'tabindex' in n.attrs;

/**
 * The problems of a picture the home page shows as a decoration, [data-sticker] or [data-carton]: one image, in its
 * part of the page, its alt text read by everyone, neither in a link nor in a button.
 * @param {'sticker' | 'carton'} name
 * @param {string} alt its alt text, in the reader's language
 * @param {string} part the part of the page it is in ([data-home])
 */
function pictureProblems(html, name, alt, part, where) {
  const pictures = descendants(treeOf(html)).filter((n) => `data-${name}` in n.attrs);
  if (pictures.length !== 1) return [`${where}: ${pictures.length} ${name}(s) [data-${name}], expected one`];
  const [picture] = pictures;
  const path = pathOf(picture);
  const problems = [];
  if (picture.tag !== 'img' || picture.attrs.alt !== words(alt)) problems.push(`${where}: the ${name} is a <${picture.tag}> whose alt text is ${show(picture.attrs.alt ?? null)}, expected an <img>, ${show(alt)}`);
  if (!path.some((n) => n.attrs['data-home'] === part)) problems.push(`${where}: the ${name} is not in the part ${part}`);
  if (path.some((n) => n.attrs['aria-hidden'] === 'true' || 'hidden' in n.attrs)) problems.push(`${where}: the ${name} is hidden: its alt text is read by nobody`);
  if (path.some(acts)) problems.push(`${where}: the ${name} is in a link or a button`);
  return problems;
}

/**
 * The problems of the low shelf, the last level [data-home="low"]: in the unit, between the catalog and
 * the plinth, with the furniture of a shelf; a decoration, which says nothing but the alt text of its
 * carton, and where nothing is to be clicked; its image waits for the reader, its room kept.
 */
function lowShelfProblems(html, where) {
  const low = descendants(treeOf(html)).find((n) => n.attrs['data-home'] === 'low');
  const at = `${where}: the low shelf`;
  const unit = low.parent.children;
  const inside = descendants(low);
  const [before, after] = [-1, 1].map((step) => unit[unit.indexOf(low) + step]);
  const carton = inside.find((n) => 'data-carton' in n.attrs);
  return [
    ...(before?.attrs['data-home'] === 'catalog' && after?.attrs['data-ornament'] === 'plinth' ? [] : [`${at} is not between the catalog and the plinth, in one unit`]),
    ...['data-depth', 'data-edge'].filter((part) => inside.filter((n) => part in n.attrs).length !== 1).map((part) => `${at} has not the furniture of a shelf, one [${part}]`),
    ...([low, ...inside].some((n) => n.text || /^h[1-6]$/.test(n.tag)) ? [`${at} says something`] : []),
    ...([low, ...inside].some(acts) ? [`${at} holds a link or a button`] : []),
    ...(carton && (carton.attrs.loading !== 'lazy' || !carton.attrs.width || !carton.attrs.height) ? [`${at}: its carton is loaded at once, or its room is not kept (loading, width, height)`] : []),
  ];
}

/** The problems of the ornaments of the page ([data-ornament]: the pegs of the plate, its stripes, the shade of the carton, the plinth): each is hidden from a screen reader, says nothing, and is neither a link nor a button, nor in one. */
function ornamentProblems(html, where) {
  return descendants(treeOf(html)).filter((n) => 'data-ornament' in n.attrs).flatMap((n) => {
    const at = `${where}: the ornament ${n.attrs['data-ornament']}`;
    const inside = [n, ...descendants(n)];
    return [
      ...(n.attrs['aria-hidden'] === 'true' ? [] : [`${at} is not hidden from a screen reader (aria-hidden)`]),
      ...(inside.some((x) => x.text || x.tag === 'img') ? [`${at} says something`] : []),
      ...(inside.some(acts) || pathOf(n).some(acts) ? [`${at} is a link or a button, or is in one`] : []),
    ];
  });
}

// --- The page of a product -----------------------------------------------------------------------

/**
 * @param {string} html dist/<slug>/index.html
 * @param {any} product a product of the built catalog, with the site's interpretation
 * @param {any} options pageOptionsIn, by language (optionsFor)
 */
export function productPageProblems(html, product, options) {
  const where = `dist/${product.slug}/index.html`;
  const missing = missingLanguages(html, shownFieldsOf(product).map((f) => [f, product[f]]));
  const problems = missing.length ? [`${where}: holds no version in ${missing.join(', ')}, which its sheet writes`] : [];
  // On the page as it is served, every language in it: two versions of a text with one id are two ids for a browser.
  const ids = elementsWith(html, 'id').map((n) => n.attrs.id);
  for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) problems.push(`${where}: the id ${show(id)} is there more than once: its anchor is lost`);
  return [...problems, ...problemsInEachLanguage(html, (page, lang) => inOneLanguage(page, inLanguage(product, lang ?? SITE_LANG, PAGE_FIELDS), optionsFor(options, lang), where))];
}

function linkProblems(html, name, want, where) {
  const found = elementsWith(html, name);
  if (!want) return found.length ? [`${where}: a link [${name}] to ${show(found[0].attrs.href)}, the catalog gives none`] : [];
  const ok = found.length === 1 && found[0].tag === 'a' && found[0].attrs.href === want.href && textIn(found[0]) === words(`${want.text} ${want.arrow}`);
  return ok ? [] : [`${where}: [${name}] is ${show(found.map((l) => [textIn(l), l.attrs.href]))}, expected one link ${show(want)}`];
}

function inOneLanguage(html, product, options, where) {
  const want = productPage(product, options);
  const problems = [
    ...boxProblems(html, product, options, where),
    ...labelProblems(html, product, options, where),
    ...noWayProblems(html, where),
    ...saysProblems(html, 'data-information', want.information, where),
    ...saysProblems(html, 'data-product-name', want.name, where),
    ...saysProblems(html, 'data-tagline', want.tagline, where),
    ...saysProblems(html, 'data-soon', want.soon, where),
    ...linkProblems(html, 'data-copy', want.copy, where),
    ...linkProblems(html, 'data-source', want.source, where),
  ];
  const details = elementsWith(html, 'data-detail').map((d) => [d.attrs['data-detail'], textIn(d)]);
  // The full name of a licence is read there, not in a tooltip.
  const facts = want.details.map((d) => [d.key, words([d.value, d.title].filter(Boolean).join(' '))]);
  if (!same(details, facts)) problems.push(`${where}: its details are ${show(details)}, expected ${show(facts)}`);

  // The blocks, in their order, each anchored and titled; the list that leads to them.
  const blocks = elementsWith(html, 'data-block');
  const got = blocks.map((b) => [b.attrs['data-block'], b.attrs.id, said(b, 'data-section-title').join()]);
  if (!same(got, want.blocks.map((b) => [b.id, b.id, words(b.title)]))) problems.push(`${where}: its blocks are ${show(got)}, expected ${show(want.blocks.map((b) => [b.id, b.id, b.title]))}`);
  const links = elementsWith(html, 'data-contents').slice(0, 1).flatMap(descendants).filter(isLink).map((n) => [n.attrs.href, textIn(n)]);
  if (!same(links, want.contents.links.map((l) => [l.href, words(l.text)]))) problems.push(`${where}: the list of its blocks is ${show(links)}, expected ${show(want.contents.links)}`);

  problems.push(...saysProblems(html, 'data-command', want.install?.command ?? null, where));
  if (want.install && !elementsWith(html, 'data-command').every((c) => pathOf(c).some((n) => n.tag === 'pre' && classesOf(n).includes('screen')))) problems.push(`${where}: its install command is not on a screen`);
  problems.push(...measurementProblems(html, want.measurements, where));

  const entries = elementsWith(html, 'data-file-status').slice(0, 1).flatMap((n) => elementsWith(n, 'data-entry')).map((e) => [e.attrs['data-state'], said(e, 'data-state-label')[0], said(e, 'data-entry-text')[0]]);
  const wanted = (want.fileStatus?.entries ?? []).map((e) => [e.state, words(e.label), words(e.text)]);
  if (!same(entries, wanted)) problems.push(`${where}: its file status says ${show(entries)}, expected ${show(wanted)}`);
  return problems;
}

/** The problems of the measurements: every row, the conditions, the stamp of a measurement or the words of test data. */
function measurementProblems(html, want, where) {
  const problems = [
    ...saysProblems(html, 'data-conditions', want?.conditions ?? null, where),
    ...saysProblems(html, 'data-valid', want?.valid ?? null, where),
    ...saysProblems(html, 'data-stamp', want?.stamp ?? null, where),
    ...saysProblems(html, 'data-specimen', want?.specimen ?? null, where),
    ...saysProblems(html, 'data-illustrative', want?.notice ?? null, where),
  ];
  const rows = elementsWith(html, 'data-measure').map((r) => [
    ...['quantity', 'reference', 'value'].map((k) => said(r, 'data-cell', k)[0]),
    elementsWith(r, 'data-protocol')[0]?.attrs.href ?? null,
    said(r, 'data-gap')[0],
    said(r, 'data-wins')[0] ?? null,
    r.attrs['data-winner'] ?? null,
  ]);
  const wanted = (want?.rows ?? []).map((r) => [words(r.quantity), words(r.reference), words(r.value), r.protocol, words(r.gap), r.wins && words(r.wins), r.winner]);
  if (!same(rows, wanted)) problems.push(`${where}: its measurements say ${show(rows)}, expected ${show(wanted)}`);
  for (const q of elementsWith(html, 'data-cell', 'quantity')) if (q.tag !== 'th' || q.attrs.scope !== 'row') problems.push(`${where}: the quantity ${show(textIn(q))} is a <${q.tag}> of scope ${show(q.attrs.scope ?? null)}, expected a <th scope="row">: the header of its row`);
  const fields = elementsWith(html, 'data-field').map((f) => [f.attrs['data-field'], textIn(f)]);
  if (!same(fields, (want?.fields ?? []).map((f) => [f.key, words(f.value)]))) problems.push(`${where}: the conditions one by one are ${show(fields)}, expected ${show((want?.fields ?? []).map((f) => [f.key, f.value]))}`);
  const block = elementsWith(html, 'data-measurements')[0];
  if (want && !(block && elementsWith(block, 'id', ANCHORS.conditions).length)) problems.push(`${where}: no #${ANCHORS.conditions} in the block of the measurements`);
  return problems;
}

// --- The language of what a member writes ---------------------------------------------------------

/** What says each text a sheet may write by language, on the page of its product or on the plate of the one put forward. */
const SAID = {
  tagline: (a) => 'data-tagline' in a || 'data-new-tagline' in a,
  category: (a) => a['data-detail'] === 'category' || 'data-new-category' in a,
  slogan: (a) => 'data-new-slogan' in a,
  installCommand: (a) => 'data-command' in a,
  measurements: (a) => a['data-cell'] === 'quantity' || 'data-written' in a,
  fileStatus: (a) => 'data-entry-text' in a,
};

/**
 * The problems of the language a screen reader speaks the words of a member in: each is marked with one its
 * sheet writes it in, English when it writes it once (src/lib/languages.mjs, memberLang) — by itself or by
 * its version, <html> aside, whose language is the reader's —; so is the statistic, a word of the sheet in
 * sentences of the site; and the alt text of a poster.
 * @param {string} html a page of dist/ as it is served, every language in it
 * @param {any} said the product whose texts the page says: its own, or the one put forward (null: none)
 * @param {any[]} products those whose boxes it shows
 * @param {string} where
 */
export function memberLangProblems(html, said, products, where) {
  const nodes = descendants(treeOf(html));
  const langOf = (n) => pathOf(n).findLast((p) => p.tag !== 'html' && 'lang' in p.attrs)?.attrs.lang ?? null;
  const problems = [];
  const written = (value) => (pageLangs([value]).length ? pageLangs([value]) : [WRITTEN_ONCE]);
  for (const [field, says] of said ? Object.entries(SAID) : []) {
    for (const n of nodes.filter((x) => says(x.attrs)).flatMap((x) => [x, ...descendants(x)]).filter((x) => x.text)) {
      if (!written(said[field]).includes(langOf(n))) problems.push(`${where}: « ${n.text.slice(0, 60)} » (${field}) is marked lang=${show(langOf(n))}, its sheet writes it in ${show(written(said[field]))}`);
    }
  }
  if (said?.measurements) {
    const sentences = nodes.filter((n) => ('data-conditions' in n.attrs ? false : n.attrs['data-field'] === 'passes' || ('lang' in n.attrs && pathOf(n).some((p) => 'data-conditions' in p.attrs) && !('data-written' in n.attrs))));
    for (const n of sentences) {
      const lang = langOf(n);
      if (pageLangs([said.measurements]).includes(lang)) continue;
      const { statistic } = inLanguage(said, lang, SHEET_DATA).measurements.conditions;
      const apart = descendants(n).filter((x) => 'data-written' in x.attrs).map((x) => words(textOf(x.text)));
      if (!same(apart, [words(statistic)])) problems.push(`${where}: the statistic ${show(statistic)} is not marked with its language in a sentence in ${show(lang)}`);
    }
  }
  for (const n of nodes.filter((x) => 'data-box' in x.attrs)) {
    const p = products.find((x) => x.slug === n.attrs['data-slug']);
    const want = p?.posterPath && p.posterAlt && !pageLangs([p.posterAlt]).length ? WRITTEN_ONCE : null;
    if ((n.attrs.lang ?? null) !== want) problems.push(`${where}: the alt text of the box of ${p?.slug} is marked lang=${show(n.attrs.lang ?? null)}, expected ${show(want)}`);
  }
  return [...new Set(problems)];
}

// --- The pictures --------------------------------------------------------------------------------

/** The files images name: each `src`, and each candidate of a `srcset`. */
const urlsOf = (images) => [...new Set(images.flatMap((el) => [el.attrs.src, ...(el.attrs.srcset ?? '').split(',').map((c) => c.trim().split(/\s+/)[0])].filter(Boolean)))];

/** The files the images [data-box] of `html` name, of the product `slug`. */
export const boxUrlsOf = (html, slug) => urlsOf(elementsWith(html, 'data-box').filter((el) => el.attrs['data-slug'] === slug));

/** The side, in pixels, of the square two pictures are compared at, and the most they may differ to be one picture. */
export const PICTURE_SIDE = 16;
export const SAME_PICTURE = 0.05;

/**
 * How far apart two pictures are: the mean of the absolute differences of their channels, 0 (the
 * same pixels) to 1, each picture its raw RGB pixels at PICTURE_SIDE × PICTURE_SIDE. Encodings,
 * sizes and qualities of one picture stay under SAME_PICTURE (0.03 at most on the simulator's posters);
 * two different posters do not (0.08 at least).
 * @param {Uint8Array} a
 * @param {Uint8Array} b
 */
export function pictureDistance(a, b) {
  if (a.length !== b.length || a.length === 0) return 1;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length / 255;
}

/** How far the proportions of an image may be from its source's: one pixel of rounding at the smallest width served. */
export const SAME_SHAPE = 0.01;

/**
 * The problems of the pictures of a product's own poster — every file its boxes name on `pages`, and
 * brand/posters/<slug>.webp and brand/shelf/<slug>.webp: each shows the poster of the repository, whole,
 * in its own proportions, on its transparent ground when it has one.
 * @param {string[]} pages the pages that show the product
 * @param {any} product a product of the built catalog
 * @param {string} distDir
 * @param {string} source the file of its poster, beside the snapshot
 * @param {(file: string) => Promise<{ width: number, height: number, small: Uint8Array, opaque: boolean }>} measure its size, its raw RGB pixels at PICTURE_SIDE × PICTURE_SIDE, and whether every pixel is opaque
 */
export async function posterPictureProblems(pages, product, distDir, source, measure) {
  const own = await measure(source);
  const problems = [];
  const urls = [...new Set([...['posters', 'shelf'].map((folder) => `/brand/${folder}/${product.slug}.webp`), ...pages.flatMap((html) => boxUrlsOf(html, product.slug))])];
  for (const url of urls) {
    const file = join(distDir, decodeURIComponent(url).replace(/^\/+/, ''));
    if (!existsSync(file)) {
      problems.push(`${product.slug}: ${url} is not a file of dist/`);
      continue;
    }
    const image = await measure(file);
    const [got, want] = [image.width / image.height, own.width / own.height];
    if (Math.abs(got / want - 1) > SAME_SHAPE) problems.push(`${product.slug}: ${url} is ${image.width} × ${image.height}, its poster is ${own.width} × ${own.height}: cropped, or stretched`);
    const d = pictureDistance(own.small, image.small);
    if (d > SAME_PICTURE) problems.push(`${product.slug}: ${url} is not its poster (${d.toFixed(3)} apart, at most ${SAME_PICTURE})`);
    if (image.opaque && !own.opaque) problems.push(`${product.slug}: ${url} has lost its transparent ground`);
  }
  return { problems, files: urls.length };
}

/**
 * The problems of the files of a picture of the home page, the sticker or the carton — every one it
 * names there —: each shows the original whole, in its proportions, on a transparent ground; no other page names one.
 * @param {'sticker' | 'carton'} name its mark: data-<name>
 * @param {string} home dist/index.html
 * @param {Record<string, string>} others the HTML of each other page, by its path
 * @param {string} distDir
 * @param {string} source the original, in the repository
 * @param {(file: string) => Promise<{ width: number, height: number, small: Uint8Array, opaque: boolean }>} measure posterPictureProblems's
 */
export async function decorPictureProblems(name, home, others, distDir, source, measure) {
  const own = await measure(source);
  const problems = [];
  const urls = urlsOf(elementsWith(home, `data-${name}`));
  if (!urls.length) problems.push(`dist/index.html: the ${name} names no file`);
  for (const url of urls) {
    const file = join(distDir, decodeURIComponent(url).replace(/^\/+/, ''));
    if (!existsSync(file)) {
      problems.push(`the ${name}: ${url} is not a file of dist/`);
      continue;
    }
    const image = await measure(file);
    if (Math.abs(image.width / image.height / (own.width / own.height) - 1) > SAME_SHAPE) problems.push(`the ${name}: ${url} is ${image.width} × ${image.height}, the original ${own.width} × ${own.height}: cropped, or stretched`);
    const d = pictureDistance(own.small, image.small);
    if (d > SAME_PICTURE) problems.push(`the ${name}: ${url} is not the original (${d.toFixed(3)} apart, at most ${SAME_PICTURE})`);
    if (image.opaque) problems.push(`the ${name}: ${url} has lost its transparent ground`);
  }
  for (const [page, html] of Object.entries(others)) if (elementsWith(html, `data-${name}`).length || urls.some((url) => html.includes(url))) problems.push(`dist/${page}: shows the ${name}, which is the home page's`);
  return { problems, files: urls.length };
}
