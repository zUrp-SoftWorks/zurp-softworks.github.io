// The home page: the product put forward, deduced from the catalog or chosen by content/site.yml
// `featured` (its builds: test/featured.test.mjs, test/check-dist.test.mjs); the shelves; the guard that holds
// the page (scripts/lib/check-page.mjs, homeProblems and frameProblems; the header: test/header.test.mjs);
// the foot of every page, the label of the shop.
// Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import { readMarkdown, sentenceSpans, siteContent } from '../src/lib/content.mjs';
import { catalogContent } from '../src/lib/vocabulary.mjs';
import { footLabel, inStock } from '../src/lib/foot-label.mjs';
import { inLanguage } from '../src/lib/languages.mjs';
import { featuredOf, featuredWarning, freePlaces, shelvesOf } from '../src/lib/shelves.mjs';
import { lineWidth } from '../src/lib/word-width.mjs';
import { cascadeOf, cssRules, splitTop, widthsOf } from '../scripts/lib/cascade.mjs';
import { pageInLanguage } from '../scripts/lib/check-languages.mjs';
import { PAGE_FIELDS, frameProblems, homeProblems } from '../scripts/lib/check-page.mjs';
import { reflowCheck } from '../scripts/lib/check-reflow.mjs';
import { descendants, elementsWith, nameOf, parseHtml, pathOf, textOf } from '../scripts/lib/html.mjs';
import { NOT_BUILT, ROOT, STOCK, builds, catalog, cssOf, engineLines, homePage, mutant, optionsIn, pageOf, pxAt, withFeatured } from './support.mjs';

const skip = { skip: NOT_BUILT };
const at = (slug, publishedAt) => ({ slug, section: 'software', release: publishedAt && { tag: 'v1', publishedAt } });
/** The product the catalog of the simulator puts forward by itself: the latest release, 2026-10-08. */
const LATEST = 'basilisk';
/** The one the built home page puts forward: the one content/site.yml chooses, when it is a product's slug. */
const forward = async () => {
  const setting = String(siteContent(ROOT).featured ?? '').trim();
  return (await catalog()).some((p) => p.slug === setting) ? setting : LATEST;
};

/** Whether a file of the site names the product of the first release, the setting `featured` of content/site.yml aside. */
const namesIt = (file, text) => /starminator/i.test(file === 'content/site.yml' ? text.replace(/^featured:[ \t]*(["']?)[\w-]+\1/m, '') : text);

test('1. the product put forward: the latest release, wherever it is in the catalog; without a release, the first; without a product, none; the simulator\'s named nowhere in the code nor in content/ but in the setting `featured` of content/site.yml', () => {
  assert.equal(featuredOf([at('a', '2026-01-01T00:00:00Z'), at('b'), at('c', '2026-03-01T00:00:00Z'), at('d', '2026-02-01T00:00:00Z')]).slug, 'c');
  assert.equal(featuredOf([at('b'), at('a')]).slug, 'b');
  assert.equal(featuredOf([]), null);
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  const files = ['src', 'content'].flatMap((d) => walk(join(ROOT, d))).filter((f) => /\.(astro|mjs|ts|css|ya?ml|md)$/.test(f));
  const texts = files.map((f) => [relative(ROOT, f).replaceAll('\\', '/'), readFileSync(f, 'utf8')]);
  assert.deepEqual(texts.filter(([f, text]) => namesIt(f, text)).map(([f]) => f), []);
  // The setting may name it; the same file elsewhere, and any other file, may not.
  const yml = texts.find(([f]) => f === 'content/site.yml')[1];
  for (const value of ['starminator', '"starminator"', "'starminator' # the choice of the month"]) assert.equal(namesIt('content/site.yml', withFeatured(yml, value)), false, value);
  for (const text of [mutant(yml, 'newTitle: New on the shelf', 'newTitle: Starminator'), `${yml}# Starminator\n`, `${yml}  featured: starminator\n`, withFeatured(yml, 'starminator # Starminator')]) assert.equal(namesIt('content/site.yml', text), true);
  for (const file of ['content/fr/site.yml', 'content/catalog.yml', 'src/pages/index.astro']) assert.equal(namesIt(file, 'featured: starminator\n'), true, file);
});

/** The problems of the home page read in `lang`, against the built catalog and content/ — its texts and settings replaced by `over`. */
async function problemsOf(html, lang = 'en', over = {}) {
  const products = (await catalog()).map((p) => inLanguage(p, lang, PAGE_FIELDS));
  const site = { ...siteContent(ROOT, lang), ...over };
  const page = pageInLanguage(html, lang);
  return [
    ...homeProblems(page, { products, shelves: shelvesOf(catalogContent(ROOT, lang).sections, products), site, options: optionsIn(lang) }),
    ...frameProblems(page, 'home', { home: true, site, pitch: readMarkdown('home/pitch.md', ROOT, lang).trim(), builds: builds(), engineHref: null, stock: STOCK }),
  ].join('\n');
}

test('2. the built home page, in both languages: the header, with the motto and the pitch, the product put forward, with the sticker, every product a box over its label, a title to each of the two sections, « More software » after the last product, the foot', skip, async () => {
  const html = homePage();
  for (const lang of ['en', 'fr']) assert.equal(await problemsOf(html, lang), '', lang);
  // The plate: held by four pegs, the button to the page of its product in each language, as the human asked it.
  const [pegs] = elementsWith(html, 'data-ornament', 'pegs');
  assert.equal(pegs.inner.match(/class="peg\b/g).length, 4);
  const button = (lang) => elementsWith(pageInLanguage(html, lang), 'data-new-link').map((a) => [a.inner.replace(/<[^>]*>/g, '').trim(), a.attrs.href]);
  assert.deepEqual([button('en'), button('fr')], [[['Tell me more!', `/${await forward()}/`]], [['Dites-m’en plus\u00a0!', `/${await forward()}/`]]]);
  assert.equal(elementsWith(html, 'data-home', 'new')[0].attrs['data-product'], await forward());
  const shelves = elementsWith(html, 'data-shelf').map((s) => [s.attrs['data-shelf'], elementsWith(s.inner, 'data-slot').length]);
  assert.deepEqual(shelves, [['software', 14], ['observatories', 1]], 'a section out of the vocabulary has its shelf, after the others');
  // Two sections: each has its title (alone, a section has none: test/single.test.mjs).
  assert.deepEqual(elementsWith(html, 'data-shelf-title').map((t) => t.inner.replace(/<[^>]*>/g, ' ').trim()), ['SoftWare', 'observatories']);
});

test('3. the guard bites: a part out of its place, a product missing, another put forward, a text wrong; a title of section missing; « More software » elsewhere, a free place read or filled; the sticker missing, twice, elsewhere, hidden, in a link, without its alt text; the pegs of the plate read by a screen reader, saying something, in a link', skip, async () => {
  const html = homePage();
  const part = (id) => {
    const start = html.search(new RegExp(`<section\\b[^>]*data-home="${id}"`));
    const [{ inner }] = elementsWith(html, 'data-home', id);
    return html.slice(start, html.indexOf(inner, start) + inner.length + '</section>'.length);
  };
  const shown = await forward();
  const other = shown === 'kraken' ? 'gremlin' : 'kraken';
  const [title] = html.match(/<h3\b[^>]*\sdata-shelf-title\b[^>]*>[\s\S]*?<\/h3>/);
  const [reserved] = html.match(/<li\b[^>]*\sdata-reserved\b[^>]*>[\s\S]*?<\/li>/);
  const [slot] = html.match(/<li\b[^>]*\sdata-slot="sphinx"[^>]*>[\s\S]*?<\/li>/);
  const [pegs] = html.match(/<div\b[^>]*\sdata-ornament="pegs"[^>]*>[\s\S]*?<\/div>/);
  const [sticker] = html.match(/<img\b[^>]*\sdata-sticker\b[^>]*>/);
  const cases = [
    [sticker, '', /0 sticker\(s\) \[data-sticker\], expected one/],
    [sticker, (x) => x + x, /2 sticker\(s\)/],
    [sticker, (x) => `<a href="/">${x}</a>`, /the sticker is in a link or a button/],
    [sticker, (x) => `<div aria-hidden="true">${x}</div>`, /the sticker is hidden/],
    [sticker, (x) => x.replace(/\salt="[^"]*"/, ' alt=""').replace(/\sdata-lang-attrs="[^"]*"/, ''), /the sticker is a <img> whose alt text is ""/],
    [part('new'), '', /its parts are \["catalog","low"\], expected .*new/],
    [title, '', /its shelves are \[\["software",null,.*expected \[\["software","SoftWare"/],
    [reserved, '', /the place kept for the next releases \[data-reserved\] is not the one after the last product/],
    [`${slot}${html.slice(html.indexOf(slot) + slot.length, html.indexOf(reserved))}${reserved}`, (x) => `${reserved}${x.slice(0, -reserved.length)}`, /\[data-reserved\] is not the one after the last product/],
    [/(<li\b[^>]*) aria-hidden="true"([^>]*\sdata-free)/, '$1$2', /a free place is not hidden from a screen reader/],
    [/<span class="holder-empty"[^>]*>/, (x) => `${x}Soon`, /a free place is not empty/],
    [`data-product="${shown}"`, `data-product="${other}"`, new RegExp(`the product put forward is "${other}", expected "${shown}"`)],
    ['>Tell me more!<', '>Product information<', /\[data-new-link\] says \["Product information"\], expected \["Tell me more!"\]/],
    [pegs, (x) => x.replace(' aria-hidden="true"', ''), /the ornament pegs is not hidden from a screen reader/],
    [pegs, (x) => x.replace('</div>', 'Peg</div>'), /the ornament pegs says something/],
    [pegs, (x) => `<a href="/">${x}</a>`, /the ornament pegs is a link or a button, or is in one/],
    [/<span class="stripes" aria-hidden="true"/, '<span class="stripes"', /the ornament stripes is not hidden/],
    ['data-slot="kraken"', 'data-slot="krakens"', /its shelves are .*krakens/],
    ['>Shelf space reserved for future releases.<', '>Soon.<', /\[data-more\] says \["Soon\."\]/],
    ['alt="zUrp SoftWorks" sizes', 'alt="" sizes', /the sign \[data-sign\]/],
    [part('catalog'), (x) => x.replace('src="/berserker/box.webp"', 'src="/kraken/box.webp"'), /the place of berserker: its box shows "\/kraken\/box\.webp"/],
  ];
  for (const [from, to, re] of cases) assert.match(await problemsOf(mutant(html, from, to)), re, String(re));
  assert.match(await problemsOf(mutant(mutant(html, sticker, ''), '<div class="rack"', (x) => `${sticker}${x}`)), /the sticker is not in the part new/);
  assert.match(await problemsOf(mutant(mutant(html, sticker, ''), '<div class="plinth"', (x) => `${sticker}${x}`)), /the sticker is not in the part new/);
  // The order: the catalog before the product put forward.
  const swapped = html.replace(part('new'), '@@').replace(part('catalog'), part('new')).replace('@@', () => part('catalog'));
  assert.match(await problemsOf(swapped), /its parts are \["catalog","new","low"\]/);
});

test('8. the free places that end the last row, after « More software »: as many as each length of row needs, none on a row of one, three places at most', () => {
  const shown = (taken, places) => freePlaces(taken).filter((p) => p.includes(places)).length;
  for (const [taken, want] of [[1, [0, 1, 2]], [2, [0, 0, 1]], [3, [0, 1, 0]], [4, [0, 0, 2]], [5, [0, 1, 1]], [12, [0, 0, 0]]]) {
    assert.deepEqual([1, 2, 3].map((places) => shown(taken, places)), want, `${taken} taken`);
    assert.deepEqual(freePlaces(taken).flat().filter((places) => places > 3), [], 'no row is longer');
  }
});

test('4. the frame of a product\'s page: the small sign leads home; the anchor of the catalog, an address already shared, is there', skip, () => {
  const site = siteContent(ROOT);
  const html = pageInLanguage(pageOf('starminator'), 'en');
  const want = { home: false, site, pitch: readMarkdown('home/pitch.md', ROOT).trim(), builds: builds(), engineHref: null, stock: STOCK };
  assert.deepEqual(frameProblems(html, 'p', want), []);
  assert.match(frameProblems(mutant(html, '<a class="sign" href="/"', '<a class="sign" href="/x/"'), 'p', want).join('\n'), /the small sign is not a link to the home page/);
  assert.match(homePage(), /<section\b[^>]*\bid="catalog"/);
});

test('5. the sticker, on the home page alone: its alt text in each language, as the human asked it, written here by hand', skip, async () => {
  const alt = (lang) => elementsWith(pageInLanguage(homePage(), lang), 'data-sticker').map((s) => s.attrs.alt);
  assert.deepEqual(alt('en'), ['Worn sticker: Low-Tech & DIY, 100% DIY compatible, with a pixel cat trailing a rainbow.']);
  assert.deepEqual(alt('fr'), ['Autocollant usé : Low-Tech & DIY, 100 % compatible DIY, avec un chat en pixels qui traîne un arc-en-ciel.']);
  for (const p of await catalog()) assert.deepEqual(elementsWith(pageOf(p.slug), 'data-sticker'), [], p.slug);
});

test('11. the low shelf, the last level of the unit, on the home page alone: the furniture of a shelf, and a carton, a decoration whose alt text is, in each language, as the human asked it, written here by hand; elsewhere, without its furniture, saying something, clicked, its carton missing, hidden, without its alt text or loaded at once, it fails', skip, async () => {
  const html = homePage();
  const alt = (lang) => elementsWith(pageInLanguage(html, lang), 'data-carton').map((s) => s.attrs.alt);
  assert.deepEqual(alt('en'), ['Small cardboard box from zUrp Industries, set down upside down: its “This side up” arrows point at the floor.']);
  assert.deepEqual(alt('fr'), ["Petit carton zUrp Industries posé à l'envers : les flèches de son étiquette « This side up » pointent vers le sol."]);
  for (const p of await catalog()) for (const [name, value] of [['data-carton'], ['data-home', 'low']]) assert.deepEqual(elementsWith(pageOf(p.slug), name, value), [], p.slug);
  const start = html.search(/<div\b[^>]*\sdata-home="low"/);
  const plinth = html.slice(start).match(/<div\b[^>]*\sdata-ornament="plinth"[^>]*><\/div>/)[0];
  const low = html.slice(start, html.indexOf(plinth));
  const [carton] = low.match(/<img\b[^>]*\sdata-carton\b[^>]*>/);
  const inLow = (from, to) => [low, mutant(low, from, to)];
  const cases = [
    [low, '', /its parts are \["new","catalog"\], expected .*low/],
    [`${low}${plinth}`, `${plinth}${low}`, /the low shelf is not between the catalog and the plinth/],
    [low, `<div>${low}</div>`, /the low shelf is not between the catalog and the plinth/],
    [...inLow(' data-depth', ''), /the low shelf has not the furniture of a shelf, one \[data-depth\]/],
    [...inLow(' data-edge', ''), /the low shelf has not the furniture of a shelf, one \[data-edge\]/],
    [...inLow(carton, (x) => `${x}<p>Toys</p>`), /the low shelf says something/],
    [...inLow(carton, (x) => `${x}<button></button>`), /the low shelf holds a link or a button/],
    [...inLow(carton, (x) => `<a href="/">${x}</a>`), /the carton is in a link or a button/],
    [...inLow(carton, (x) => x.replace('<img', '<img tabindex="0"')), /the carton is in a link or a button/],
    [...inLow(carton, ''), /0 carton\(s\) \[data-carton\], expected one/],
    [...inLow(carton, (x) => `<div aria-hidden="true">${x}</div>`), /the carton is hidden/],
    [...inLow(carton, (x) => x.replace(/\salt="[^"]*"/, ' alt=""').replace(/\sdata-lang-attrs="[^"]*"/, '')), /the carton is a <img> whose alt text is ""/],
    [...inLow('loading="lazy"', 'loading="eager"'), /its carton is loaded at once/],
    [...inLow(carton, (x) => x.replace(/\sheight="\d+"/, '')), /its room is not kept/],
  ];
  for (const [from, to, re] of cases) assert.match(await problemsOf(mutant(html, from, to)), re, String(re));
  assert.match(await problemsOf(mutant(mutant(html, carton, ''), '<div class="rack"', (x) => `${carton}${x}`)), /the carton is not in the part low/);
});

test('6. the setting `featured`: absent or empty, the catalog\'s choice; the slug of a product, that product, without a release while another has one; any other value, the catalog\'s choice and a warning naming the key, the value and the product', () => {
  const products = [at('b'), at('a', '2026-01-01T00:00:00Z'), at('c', '2026-03-01T00:00:00Z'), at('2048')];
  for (const setting of [undefined, null, '', '  ']) {
    assert.equal(featuredOf(products, setting).slug, 'c', JSON.stringify(setting));
    assert.equal(featuredOf([at('b'), at('a')], setting).slug, 'b', JSON.stringify(setting));
    assert.equal(featuredOf([], setting), null);
    assert.equal(featuredWarning(products, setting), null);
  }
  for (const [setting, slug] of [['b', 'b'], ['a', 'a'], ['c', 'c'], [2048, '2048']]) {
    assert.equal(featuredOf(products, setting).slug, slug);
    assert.equal(featuredWarning(products, setting), null);
  }
  for (const setting of ['nobody', 'B', 7]) {
    assert.equal(featuredOf(products, setting).slug, 'c');
    assert.equal(featuredWarning(products, setting), `content/site.yml: \`featured\` is "${setting}", the slug of no product of the catalog — "c" is put forward instead`);
  }
  assert.equal(featuredOf([], 'nobody'), null);
  assert.match(featuredWarning([], 'nobody'), /`featured` is "nobody".*no product is put forward/);
});

test('7. the guard expects the product the setting `featured` chooses, and the catalog\'s without one: a page putting another forward fails', skip, async () => {
  const none = mutant(homePage(), `data-product="${await forward()}"`, 'data-product="none"');
  for (const [featured, slug] of [[undefined, LATEST], [null, LATEST], ['', LATEST], ['starminator', 'starminator'], ['kraken', 'kraken'], ['nobody', LATEST]]) {
    for (const lang of ['en', 'fr']) assert.match(await problemsOf(none, lang, { featured }), new RegExp(`the product put forward is "none", expected "${slug}"`), `${featured}, ${lang}`);
  }
});

test('9. the way to a product, in both languages: its box and its label lead to its page, with or without a poster, the box and the plate of the product put forward to its own; one stop of the keyboard and one link for a screen reader, the name of the product, the text of the button; a way lost, a second stop, another name, a link elsewhere fails', skip, async () => {
  const html = homePage();
  const slot = (slug, page = html) => page.match(new RegExp(`<li\\b[^>]*\\sdata-slot="${slug}"[^>]*>[\\s\\S]*?</li>`))[0];
  const over = /<a class="box-link"[^>]*><\/a>/;
  // Written by hand: Berserker has no poster, Kraken has one.
  for (const [slug, name] of [['berserker', 'Berserker'], ['kraken', 'Kraken']]) {
    for (const lang of ['en', 'fr']) {
      const links = [...slot(slug, pageInLanguage(html, lang)).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attrs, text]) => [attrs.match(/href="([^"]*)"/)[1], /tabindex="-1"/.test(attrs), /aria-hidden="true"/.test(attrs), text]);
      assert.deepEqual(links, [[`/${slug}/`, true, true, ''], [`/${slug}/`, false, false, name]], `${slug}, ${lang}`);
    }
  }
  const bites = async (from, to, re, page = html) => {
    for (const lang of ['en', 'fr']) assert.match(await problemsOf(mutant(page, from, to), lang), re, String(re));
  };
  for (const slug of ['berserker', 'kraken']) {
    const place = slot(slug);
    const change = (from, to) => [place, mutant(place, from, to)];
    const at = `the place of ${slug}: `;
    await bites(...change(over, ''), new RegExp(`${at}its box does not lead to /${slug}/`));
    await bites(...change(over, (x) => x.replace(` href="/${slug}/"`, '')), new RegExp(`${at}its box does not lead to /${slug}/`));
    await bites(...change(over, (x) => x.replace(`/${slug}/`, '/chimera/')), new RegExp(`${at}its box does not lead to /${slug}/: it has \\["/chimera/"\\]`));
    await bites(...change(/(<a class="box-link"[^>]*><\/a>)<\/span>/, '</span>$1'), new RegExp(`${at}its box does not lead to /${slug}/`));
    await bites(...change(/(data-label-name[^>]*><a href=")[^"]*/, '$1/chimera/'), new RegExp(`${at}its label does not lead to /${slug}/`));
    await bites(...change(/(data-label-name[^>]*>)<a [^>]*>([^<]*)<\/a>/, '$1$2'), new RegExp(`${at}its label does not lead to /${slug}/`));
    await bites(...change(' tabindex="-1"', ''), new RegExp(`${at}the keyboard stops 2 time\\(s\\) in it`));
    await bites(...change(' tabindex="-1"', ' tabindex="0"'), new RegExp(`${at}the keyboard stops 2 time\\(s\\) in it`));
    await bites(...change('<dl class="label-data"', '<dl class="label-data" tabindex="0"'), new RegExp(`${at}the keyboard stops 2 time\\(s\\) in it`));
    await bites(...change(/(data-label-name[^>]*><a) /, '$1 tabindex="-1" '), new RegExp(`${at}the keyboard stops 0 time\\(s\\) in it`));
    await bites(...change(/(<a class="box-link"[^>]*) aria-hidden="true"/, '$1'), new RegExp(`${at}a screen reader has the links \\["",`));
    await bites(...change(/(data-label-name[^>]*><a) /, '$1 aria-label="The whole label" '), new RegExp(`${at}a screen reader has the links \\["The whole label"\\]`));
    await bites(...change('class="box-frame"', 'class="box-frame" aria-hidden="true"'), new RegExp(`${at}its box is hidden from a screen reader`));
    await bites(...change('class="label paper"', 'class="label paper" aria-hidden="true"'), new RegExp(`${at}its label is hidden from a screen reader`));
    await bites(...change('</dl>', '</dl><a href="/">Home</a>'), new RegExp(`${at}its label does not lead to`));
  }
  const start = html.search(/<section\b[^>]*data-home="new"/);
  const part = html.slice(start, html.search(/<section\b[^>]*data-home="catalog"/));
  const change = (from, to) => [part, mutant(part, from, to)];
  const own = `the product put forward: `;
  const page = `/${await forward()}/`;
  await bites(...change(over, ''), new RegExp(`${own}its box does not lead to ${page}`));
  await bites(...change(' tabindex="-1"', ''), new RegExp(`${own}the keyboard stops 2 time`));
  await bites(...change(/(<a class="button" href=")[^"]*/, '$1/x/'), new RegExp(`${own}its plate does not lead to ${page}: its links are \\["/x/"\\]`));
  await bites(...change(' data-plate', ''), new RegExp(`${own}its plate does not lead to ${page}`));
  await bites(...change(/(<a class="button")/, '$1 aria-label="Basilisk, adapter"'), new RegExp(`${own}a screen reader has the links \\["Basilisk, adapter"\\]`));
  // Nothing else of the catalog is a link: the place kept for the next releases.
  await bites(/(<[^>]* data-more\b[^>]*>)([\s\S]*?)<\/p>/, '$1<a href="/x/">$2</a></p>', /the catalog leads somewhere out of the places of its products: \["\/x\/"\]/);
});

test('10. the motto, on one line in both languages and in both forms of the header, on the home page and on a product\'s: the text of content/; the whole of it holds from 320 to 1920 px, in the font of the site; a longer one wraps, the page no wider', skip, () => {
  // Written by hand.
  const MOTTO = { en: 'Our pain. Your gain.', fr: 'Notre labeur. Votre bonheur.' };
  const html = homePage();
  const css = cssOf(html);
  for (const [where, page, count] of [['home', html, 2], ['product', pageOf('starminator'), 1]]) {
    const cascade = cascadeOf(cssOf(page));
    const mottos = descendants(parseHtml(page)).filter((n) => 'data-motto' in n.attrs);
    assert.equal(mottos.length, count, where);
    for (const [lang, line] of Object.entries(MOTTO)) {
      assert.equal(siteContent(ROOT, lang).header.subtitle, line, lang);
      for (const { inner } of elementsWith(pageInLanguage(page, lang), 'data-motto')) {
        assert.equal(textOf(inner), line, lang);
        assert.doesNotMatch(inner, /<(?!\/?span\b)/, `${lang}: nothing in the motto breaks its line`);
      }
    }
    for (const motto of mottos) {
      const row = pathOf(motto).find((n) => n.attrs.class?.split(' ').includes('aisle'));
      const inBar = pathOf(motto).some((n) => n.attrs['data-fascia'] === 'bar');
      for (let width = 320; width <= 1920; width++) {
        const size = pxAt(cascade(motto, ['font-size'], width).value, width);
        let room = Math.min(width, 1020) - 2 * 20;
        // In the bar, unless it has a row of its own under them, on one row with the sign and the languages: what
        // the two leave, and the gaps. The column of the languages is as wide as their keys.
        const alone = inBar && /(["'])words( words)*\1/.test(cascade(row, ['grid-template-areas'], width).value);
        if (inBar && !alone) {
          const [sign, , last] = splitTop(cascade(row, ['grid-template-columns'], width).value, ' ');
          assert.equal(last, 'auto', `${where}, at ${width} px`);
          const px = (node, property) => pxAt(splitTop(cascade(node, [property], width).value, ' ').at(-1), width);
          const langs = row.children.find((n) => 'data-langs' in n.attrs);
          const keys = langs.children.reduce((sum, key) => sum + px(key, 'min-width'), (langs.children.length - 1) * px(langs, 'gap'));
          room -= pxAt(sign, width) + keys + px(langs, 'margin-left') + 2 * px(row, 'gap');
        }
        for (const line of Object.values(MOTTO)) {
          const wide = lineWidth(line) * size;
          // And 1 % more, for the rounding of a browser.
          assert.ok(wide * 1.01 <= room, `${where}: « ${line} » is ${wide.toFixed(1)} px wide in ${inBar ? 'the bar' : 'the full header'}, which leaves it ${room} px, at ${width} px`);
        }
      }
    }
  }
  // A longer motto, one word of it wider than a phone; in English, which reflowCheck reads: the version shown without JavaScript.
  const longer = html.replaceAll(MOTTO.en, `${MOTTO.en} ${'Incomprehensibilities'.repeat(3)}.`);
  assert.notEqual(longer, html);
  assert.deepEqual(reflowCheck(longer, css, 'p').problems, []);
  assert.match(reflowCheck(longer, `${css}[data-motto]{white-space:nowrap}`, 'p').problems.join('\n'), /« Our pain\. .*never wraps \(white-space: nowrap\)/);
});

test('12. the pitch, in both languages, in the two forms of the header, on the home page and on a product\'s: the text of content/ to the blank; it breaks between its sentences, each kept whole while it holds on a line', skip, () => {
  // Written by hand.
  const PITCH = { en: ['Rewritten from scratch.', 'Again.'], fr: ['On a tout refait.', 'Encore.'] };
  for (const [lang, sentences] of Object.entries(PITCH)) assert.equal(readMarkdown('home/pitch.md', ROOT, lang).trim(), sentences.join(' '), lang);
  for (const [where, html, count] of [['home', homePage(), 2], ['product', pageOf('starminator'), 1]]) {
    const css = cssOf(html);
    const cascade = cascadeOf(css);
    for (const [lang, sentences] of Object.entries(PITCH)) {
      const page = pageInLanguage(html, lang);
      // textOf puts nothing in the place of a tag: a blank lost between the sentences is seen.
      assert.deepEqual(elementsWith(page, 'data-pitch').map((p) => textOf(p.inner)), Array(count).fill(sentences.join(' ')), `${where}, ${lang}`);
      for (const pitch of descendants(parseHtml(page)).filter((n) => 'data-pitch' in n.attrs)) {
        const boxes = descendants(pitch).filter((n) => n.text.trim());
        assert.deepEqual(boxes.map((n) => n.text.trim()), sentences, `${where}, ${lang}: a box for each sentence`);
        // A box in the line goes whole to the next one, and wraps inside only when it is wider than the column.
        for (const width of widthsOf(css)) for (const n of boxes) assert.equal(cascade(n, ['display'], width)?.value, 'inline-block', `${where}: « ${n.text} » at ${width} px`);
      }
    }
  }
  assert.equal(sentenceSpans('One.'), '<span class="sentence">One.</span>');
  assert.equal(sentenceSpans(' Hardware & software.  « Yes.\u00a0» No! '), '<span class="sentence">Hardware &amp; software.</span> <span class="sentence">« Yes.\u00a0» No!</span>');
});

test('13. the description of a page, for search engines and shared links: what the house does, on the home page and on the page of a product whose sheet has no tagline; else the tagline of the sheet', skip, () => {
  // Written by hand.
  const HOUSE = 'Professional software for the personal computer.';
  const { description, tagline, header } = siteContent(ROOT);
  assert.equal(description, HOUSE);
  assert.ok(![tagline, header.subtitle].includes(HOUSE), 'not the motto');
  const described = (html) => [...html.matchAll(/<meta (?:name|property)="((?:og:|twitter:)?description)" content="([^"]*)"/g)].map((m) => [m[1], textOf(m[2])]);
  const said = (text) => [['description', text], ['og:description', text], ['twitter:description', text]];
  assert.deepEqual(described(homePage()), said(HOUSE));
  assert.deepEqual(described(pageOf('wyvern')), said(HOUSE), 'Wyvern, a sheet without a tagline');
  assert.deepEqual(described(pageOf('starminator')), said("I'll be stack."));
});

test('14. the widths where the home page changes: the header, in its two forms and on every page, from its telephone version to its computer one at 860 px; the rows of the catalog at 720 and 1040 px; the furniture, the low shelf and its carton at 720 px; the widths the images tell the browser with what they are in; one of them that changes at another width too fails (the first level: test 18)', skip, () => {
  // Written by hand.
  const READ = [
    ['full-row', 'grid-template-columns', 860], ['full', '--tall', 860], ['bar-row', 'grid-template-columns', 860], ['bar-row', 'min-height', 860],
    ['data-rows', '--places', 720, 1040], ['data-rows', '--box-width', 720], ['html', '--post', 720], ['html', '--rack-side', 720], ['html', '--cheek', 720], ['html', '--deck', 720],
    ['canopy-face', 'padding', 720], ['canopy-face', 'min-height', 720], ['low-inside', 'height', 720], ['carton', 'width', 720],
  ];
  /** The widths where each part of `read` changes on the page `html`, styled by `css`. */
  const turns = (html, css, read) => {
    const nodes = descendants(parseHtml(html));
    const cascade = cascadeOf(css);
    return read.map(([name, property]) => {
      const node = nodes.find((n) => n.tag === name || name in n.attrs || n.attrs.class?.split(' ').includes(name));
      const says = (width) => cascade(node, [property], width)?.value;
      return [name, property, ...widthsOf(css).filter((w) => w > 320 && says(w) !== says(w - 1))];
    });
  };
  const html = homePage();
  const css = cssOf(html);
  assert.deepEqual(turns(html, css, READ), READ);
  const bar = READ.filter(([name]) => name === 'bar-row');
  assert.deepEqual(turns(pageOf('starminator'), cssOf(pageOf('starminator')), bar), bar);
  const told = descendants(parseHtml(html)).filter((n) => n.tag === 'img' && /max-width/.test(n.attrs.sizes)).map((n) => [pathOf(n).some((p) => 'data-fascia' in p.attrs || p.attrs['data-home'] === 'new'), Number(n.attrs.sizes.match(/^\(max-width: (\d+)px\)/)[1])]);
  assert.ok(told.length >= 5, `${told.length} images`);
  for (const [large, most] of told) assert.equal(most, large ? 859 : 719);
  for (const rule of ['@media (width >= 700px){main .rack .low .carton{width:200px}}', '@media (width >= 720px){header.full .full-row{grid-template-columns:1fr 450px 1fr}}', '@media (width >= 1200px){main .rack .rows.rows{--places:4}}']) assert.notDeepEqual(turns(html, `${css}${rule}`, READ), READ, rule);
});

/** What `css` gives `el` at `width` for a property, or for the strongest of several, its variables resolved where they are set; null: nothing. */
function readingOf(css) {
  const cascade = cascadeOf(css);
  const said = (el, property, width) =>
    cascade(el, [property].flat(), width)?.value.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (all, name, fallback) => {
      const from = pathOf(el).findLast((n) => cascade(n, [name], width));
      return from ? said(from, name, width) : fallback ?? all;
    }) ?? null;
  return said;
}

/** The boxes the first level is measured with, width over height: Starminator's, as its own repository has it and as the simulator does; then a square one, a high one. */
const STARMINATORS = [369 / 420, 1200 / 1310];
const SHAPES = [...STARMINATORS, 1, 0.8];
/** The widths of the box of Starminator, in px, by the width of the screen, the last one for any wider: the decision of the human, written here by hand. */
const BOX = { 320: 240, 390: 310, 460: 369, 719: 369, 720: 369, 859: 369, 860: 395 };
/** The scroll bars, in px: none, or one that takes its room from the page, as wide as on Windows and on Linux. It counts in the width of a media query and in `vw`. */
const BARS = [0, 15, 17];

/**
 * What is not as the human asked it on the first level of the home page `html`, styled by `css`, at every width
 * from 320 to 1920 px, computed from the widths, the margins and the paddings the CSS gives: the plate under the
 * shelf up to 859 px, as wide as it, beside the box from 860, of one size, its pegs in holes; one size of the
 * button; the sticker and the title of the canopy, which follow the window and never jump, the title up to
 * 1040 px; the box, of one size from 860 up, the air over it and beside it, and the height of the level, one
 * too, whatever the scroll bar takes; the widths told to the browser, the same as the CSS's.
 * Each problem once, with the first width it is met at.
 */
function levelProblems(html, css) {
  const said = readingOf(css);
  const nodes = descendants(parseHtml(html));
  const named = (name) => nodes.find((n) => n.tag === name || name in n.attrs || n.attrs.class?.split(' ').includes(name));
  const [root, rack, level, place, plate, row, button, sticker, canopy, face, title] = ['html', 'rack', 'new-level', 'new-place', 'new-plate', 'new-row', 'data-new-link', 'data-sticker', 'canopy-yellow', 'canopy-face', 'headline'].map(named);
  const box = descendants(place).find((n) => 'data-box' in n.attrs);
  const found = new Map();
  const say = (text, width) => found.has(text) || found.set(text, `${text}, at ${width} px`);

  // No other width where anything of it changes; the furniture, the header's: the depth of the shelf, the room right of the sticker.
  const declared = [...new Set(cssRules(css).filter((r) => r.at.length).flatMap((r) => r.declarations.map((d) => d.property)))];
  const cascade = cascadeOf(css);
  for (const node of [level, ...descendants(level), sticker, title]) {
    for (const property of declared.filter((p) => !(node === level && p === '--deck') && !(node === sticker && p === 'margin-right'))) {
      const at = (width) => cascade(node, [property], width)?.value;
      for (const width of widthsOf(css).filter((w) => w > 320 && w !== 860)) if (at(width) !== at(width - 1)) say(`${property} of ${nameOf(node)} changes`, width);
    }
  }

  const told = (img, width) => {
    for (const source of splitTop(img.attrs.sizes, ',')) {
      const [, most, size] = source.match(/^(?:\(max-width: (\d+)px\) )?(.*)$/);
      if (!most || width <= Number(most)) return pxAt(size, width);
    }
    return NaN;
  };
  const lines = { en: siteContent(ROOT, 'en').home.newTitle, fr: siteContent(ROOT, 'fr').home.newTitle };
  const near = (a, b) => Math.abs(a - b) <= 0.01;
  let before = null;
  /** The height of the level at 860 px, by box and by scroll bar. */
  const firsts = new Map();
  for (let width = 320; width <= 1920; width++) {
    const px = (el, property) => pxAt(said(el, property, width) ?? '0', width);
    /** The four margins, or paddings, of an element: each what the strongest of its properties says. */
    const sides = (el, property) =>
      Object.fromEntries([['top', 'block'], ['right', 'inline'], ['bottom', 'block'], ['left', 'inline']].map(([side, axis], i) => {
        const [top, right = top, bottom = top, left = right] = splitTop(said(el, [property, `${property}-${axis}`, `${property}-${side}`], width) ?? '0', ' ');
        return [side, pxAt([top, right, bottom, left][i], width)];
      }));
    const innerOf = (bar) => Math.min(width - bar - 2 * px(root, '--rack-side'), px(root, '--rack')) - 2 * px(root, '--post');
    const inner = innerOf(0);
    const [cheek, hole, rim] = [px(root, '--cheek'), px(root, '--hole'), px(plate, '--rim')];

    // The button and the sticker.
    const press = ['width', 'padding', 'font-size'].map((property) => said(button, property, width)).join(', ');
    if (press !== '204px, 10px 8px, 1.125rem') say(`the button is of another size: ${press}`, width);
    const stuck = px(sticker, 'width');
    if (width >= 460 && !near(stuck, 170)) say(`the sticker is ${stuck} px wide, expected 170`, width);
    if (width === 320 && !near(stuck, 86)) say(`the sticker is ${stuck} px wide, expected 86`, width);
    if (!near(told(sticker, width), stuck)) say('the sticker is not as wide as its `sizes` say', width);

    // The plate.
    const beside = /^1\s*\/\s*2$/.test(said(plate, 'grid-area', width));
    if (beside !== width >= 860) say(`the plate is ${beside ? 'beside the box' : 'under the shelf'}`, width);
    const around = sides(plate, 'margin');
    const wide = said(plate, 'width', width) === null ? inner - around.left - around.right : px(plate, 'width');
    const aligned = [said(button, ['margin', 'margin-inline', 'margin-left'], width), said(row, 'text-align', width)].join(', ');
    if (beside) {
      if (wide !== 260 || px(plate, 'min-height') !== 372) say(`the plate is ${wide} px wide and ${px(plate, 'min-height')} px high, expected 260 and 372`, width);
      if (aligned !== 'auto, center') say('the button is not in the middle of the plate', width);
      // The middle of the peg in its corner, from the corner of the level, then from the first hole of the panel.
      const [right, top] = [around.right + rim + hole / 2, around.top + rim + hole / 2];
      if (hole !== 28 || said(level, '--holes-from', width) !== '100%' || (right - cheek - hole / 2) % hole || (top - hole / 2) % hole) say('the pegs of the plate are not in holes', width);
      if (right - 8.5 !== 67.5 || top - 8.5 !== 61.5) say(`its peg at the top right is ${right - 8.5} and ${top - 8.5} px from the corner, expected 67.5 and 61.5`, width);
    } else {
      if (!near(wide, inner - 24) || around.left !== 12) say(`the plate leaves ${around.left} px on its left, ${inner - wide - around.left} on its right, expected 12`, width);
      if (!/^(0(px)?)?, (left|start)?$/.test(aligned)) say('the button does not start where the texts do', width);
      // The peg at the bottom left ends a cell, less than a cell over the foot of the plate: 17 px wide, in its middle.
      if (sides(plate, 'padding').bottom < rim + 1.5 * hole + 8.5) say('the line under the button may touch the peg at the bottom left', width);
    }

    // The box: what its bounds and the place beside the plate leave it; it stands at the foot of the level.
    const pad = sides(place, 'padding');
    /** What is left for the box, and the widths of the boxes, beside a scroll bar. */
    const withBar = (bar) => {
      const room = innerOf(bar) - (beside ? wide + around.left + around.right : 0) - pad.left - pad.right;
      return { bar, room, boxes: SHAPES.map((ratio) => Math.min(px(place, '--box-width'), px(place, '--box-height') * ratio, room)) };
    };
    const bars = (beside ? BARS : [0]).map(withBar);
    if (!near(told(box, width), px(place, '--box-width'))) say('the box is not as wide as its `sizes` say', width);
    const beyond = (bar) => (bar ? `, with a scroll bar of ${bar} px` : '');
    for (const { bar, boxes: [own] } of bars) {
      const expected = BOX[Math.min(width, 860)];
      if (Math.abs(own - expected) > 1) say(`the box of Starminator is ${own.toFixed(1)} px wide, expected ${expected}${beyond(bar)}`, width);
    }
    if (beside) {
      if (pad.top < 60 || said(place, 'align-items', width) !== 'flex-end') say(`the air over the box is ${pad.top} px, expected 60`, width);
      const shelf = around.top + px(plate, 'min-height') + around.bottom;
      bars.forEach(({ bar, room, boxes }, b) => {
        STARMINATORS.forEach((ratio, i) => shelf > pad.top + boxes[i] / ratio + pad.bottom && say(`the plate makes the level higher than the box of Starminator, and the air over it${beyond(bar)}`, width));
        for (const [i, wideBox] of boxes.entries()) {
          const shape = `(${SHAPES[i].toFixed(3)})${beyond(bar)}`;
          const gap = (room - wideBox) / 2 + pad.right + around.left;
          if (gap < (width < 1040 ? 10 : 98.5) - 0.01) say(`a box is too close to the plate ${shape}`, width);
          if (width > 860 && wideBox < before.bars[b].boxes[i] - 0.01) say(`a box shrinks as the window grows ${shape}`, width);
          // Over the edge of the shelf, which no width changes.
          const high = Math.max(shelf, pad.top + wideBox / SHAPES[i] + pad.bottom);
          if (width === 860) firsts.set(shape, high);
          else if (Math.abs(high - firsts.get(shape)) > 0.5) say(`the level is not as high as at 860 px ${shape}`, width);
        }
      });
    }

    // The canopy: its title, on one line from 720 px, beside the sticker, with a scroll bar too; its height, that of the higher of the two.
    const size = px(title, 'font-size');
    const [out, edge, inFace] = [sides(canopy, 'margin'), sides(canopy, 'padding'), sides(face, 'padding')];
    const left = inner - out.left - out.right - edge.left - edge.right - inFace.left - inFace.right - px(face, 'gap') - stuck - px(sticker, 'margin-right');
    const highs = Object.values(lines).map((line) => {
      let [count, text] = [1, ''];
      for (const word of line.split(' ')) {
        const longer = `${text} ${word}`.trim();
        if (text && lineWidth(longer) * size * 1.01 > left) [count, text] = [count + 1, word];
        else text = longer;
      }
      if (width >= 720 && (count > 1 || lineWidth(line) * size * 1.01 > left - 17)) say(`« ${line} » does not hold on one line beside the sticker`, width);
      const inside = Math.max((stuck * 1014) / 1442, count * size * 1.02);
      return Math.max(px(face, 'min-height'), inside + inFace.top + inFace.bottom);
    });
    if (width >= 1040 && !near(size, 72.8)) say(`the title of the canopy is ${size.toFixed(1)} px, expected 72.8`, width);
    if (before) {
      if (Math.abs(size - before.size) > 0.1) say(`the title of the canopy jumps from ${before.size.toFixed(1)} to ${size.toFixed(1)} px`, width);
      if (stuck < before.stuck || stuck - before.stuck > 0.61) say(`the sticker jumps from ${before.stuck} to ${stuck} px`, width);
      highs.forEach((high, i) => Math.abs(high - before.highs[i]) > 5 && say(`the canopy jumps from ${before.highs[i].toFixed(1)} to ${high.toFixed(1)} px high`, width));
    }
    before = { size, stuck, highs, bars };
  }
  return [...found.values()].join('\n');
}

test('18. the first level of the home page, as the human asked it, from 320 to 1920 px: one width where it changes, 860 px, the plate under the shelf below it, beside the box above; one size of the plate there, one of the button, one of the sticker from 460 px, a title that never jumps, of one size from 1040 px; one size of the box from 860 px, 60 px of air over it, room beside it, one height of the level, with a scroll bar or without; each of them lost fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.equal(levelProblems(html, css), '');
  const bites = (rule, re) => assert.match(levelProblems(html, `${css}${rule}`), re, rule);
  const [level, place, plate, button, sticker] = ['.new-level.new-level', '.new-place.new-place', '.new-plate.new-plate', '.new-row .button.button', '.canopy .sticker.sticker'].map((name) => `main .rack ${name}`);
  // Another width where it changes: what it was, and a rule as small as can be.
  bites(`@media (720px <= width < 860px){${plate}{grid-area:1/2;width:260px}}`, /grid-area of .* changes, at 720 px[\s\S]*the plate is beside the box, at 720 px/);
  bites('@media (width >= 1000px){main .rack .new-texts.new-texts{gap:7px}}', /gap of .*new-texts.* changes, at 1000 px/);
  // A second width of the plate, by steps or with the window; of the button; of the sticker.
  bites(`@media (width >= 1060px){${level}{--columns:12}}`, /the plate is 344 px wide and 372 px high, expected 260 and 372, at 1060 px/);
  bites(`@media (width >= 860px){${plate}{width:30vw}}`, /the plate is 258 px wide/);
  bites(`@media (width < 860px){${plate}{width:260px}}`, /the plate leaves 12 px on its left/);
  bites(`@media (width >= 720px){${button}{width:176px}}`, /the button is of another size: 176px, .*, at 720 px/);
  bites(`${button}{width:auto}`, /the button is of another size: auto, .*, at 320 px/);
  bites(`@media (width >= 1060px){${sticker}{width:200px}}`, /the sticker is 200 px wide, expected 170, at 1060 px/);
  bites(`${sticker}{width:clamp(86px,60vw - 106px,150px)}`, /the sticker is 150 px wide, expected 170, at 460 px/);
  // A box that shrinks as the window grows; too little air over it, or beside it.
  bites(`@media (width >= 860px){${place}{--box-width:clamp(300px,600px - 25vw,505px)}}`, /a box shrinks as the window grows \(0\.879\), at 861 px/);
  bites(`@media (width >= 960px){${place}{--box-width:380px}}`, /a box shrinks as the window grows \(0\.879\), at 960 px/);
  bites(`@media (width >= 860px){${place}{padding-top:34px}}`, /the air over the box is 34 px, expected 60, at 860 px/);
  bites(`@media (width >= 860px){${place}{--box-width:600px}}`, /a box is too close to the plate \(0\.879\), at 1040 px/);
  // The box that grew with the window, as it was.
  bites(`@media (width >= 860px){${place}{--box-width:clamp(395px,46vw - 47px,505px)}}`, /the box of Starminator is 396\.\d px wide, expected 395/);
  // As wide as the plate leaves it without a scroll bar: with one, the box and the level grow with the window.
  const squeezed = levelProblems(html, `${css}@media (width >= 860px){${place}{--box-width:412px}}`);
  for (const bar of [15, 17]) {
    assert.match(squeezed, new RegExp(`the box of Starminator is 411\\.0 px wide, expected 395, with a scroll bar of ${bar} px, at ${859 + bar} px`));
    assert.match(squeezed, new RegExp(`the level is not as high as at 860 px \\(0\\.879\\), with a scroll bar of ${bar} px, at 861 px`));
  }
  assert.doesNotMatch(squeezed, /the level is not as high as at 860 px \(0\.879\), at/);
  // A plate that leaves more under it than the box of the simulator asks for.
  bites(`@media (width >= 860px){${plate}{margin-bottom:94px}}`, /the plate makes the level higher than the box of Starminator, and the air over it, at 860 px/);
  // The title of the canopy, as it was.
  bites('@media (width >= 720px){main .rack .canopy-yellow .headline.headline{font-size:clamp(3rem,6.6vw,5.4rem)}}', /the title of the canopy jumps from 50\.3 to 48\.0 px, at 720 px/);
  bites('main .rack .canopy-yellow .headline.headline{font-size:clamp(2.25rem,7vw,5.4rem)}', /the title of the canopy is 72\.9 px, expected 72\.8, at 1041 px/);
  // The pegs out of the holes; the button not where the texts start.
  bites(`${level}{--holes-from:0%}`, /the pegs of the plate are not in holes/);
  bites(`${button}{margin-inline:auto}`, /the button does not start where the texts do, at 320 px/);
});

/** The data of the foot of a build, [what it is, its value, its link], written here by hand, but the version of the engine, given; the name of the parent company never cut. */
const FOOT = {
  en: ({ date, rev, version }, stock) => [['Maker', 'A zUrp\u00a0Industries company'], ['Shelves by', version ? `zurp-o-matic ${version}` : 'zurp-o-matic'], ['Restocked', rev ? `${date} rev ${rev}` : date], ['Source code', 'GitHub', 'https://github.com/zUrp-SoftWorks'], ['In stock', stock]],
  fr: ({ date, rev, version }, stock) => [['Fabricant', 'Une société de zUrp\u00a0Industries'], ['Rayons par', version ? `zurp-o-matic ${version}` : 'zurp-o-matic'], ['Réassort', rev ? `${date} rév. ${rev}` : date], ['Code source', 'GitHub', 'https://github.com/zUrp-SoftWorks'], ['En stock', stock]],
};
/** A text as the guard reads a page: a space that does not break is a space. */
const plain = (text) => text.replaceAll('\u00a0', ' ');

test('15. the foot of every page, the label of the shop, in both languages: its name, then its maker, the whole sentence, its engine and, on a second line, the version the engine gives, the name alone when it is not known, one link when it has a page (built: test/featured.test.mjs), its day and its commit, the day alone when the commit is not known, its source code, and its stock, the products that have a release: none, one or several (built, none: test/single.test.mjs, one: test/featured.test.mjs); no label of a product', skip, async () => {
  const build = { date: '2026-12-28', rev: 'bf1d663', version: 'v0.0.7' };
  const [none, one] = [{ release: null }, { release: { tag: 'v0.1.0', publishedAt: '2026-12-01T00:00:00Z' } }];
  assert.deepEqual([[], [none], [none, none], [one], [none, one, none], [one, one], [one, none, one, one]].map(inStock), [0, 0, 0, 1, 1, 2, 3]);
  assert.equal(inStock(await catalog()), STOCK);
  for (const lang of ['en', 'fr']) {
    const label = (over) => footLabel(siteContent(ROOT, lang), { ...build, engineHref: null, stock: 0, ...over });
    const said = (over) => {
      const { name, fields } = label(over);
      assert.equal(name, 'zUrp SoftWorks');
      return fields.map((f) => [f.label, f.lines.join(' '), ...(f.href ? [f.href] : [])]);
    };
    assert.deepEqual(said({}), FOOT[lang](build, '0'));
    assert.deepEqual(said({ rev: null, stock: 12 }), FOOT[lang]({ ...build, rev: null }, '12'));
    assert.deepEqual(said({ version: null }), FOOT[lang]({ ...build, version: null }, '0'));
    assert.deepEqual([{}, { version: null }].map((over) => label(over).fields[1].lines), [['zurp-o-matic', 'v0.0.7'], ['zurp-o-matic']], 'a line each, none empty');
    assert.deepEqual(said({ engineHref: '/zurp-o-matic/' })[1], [...FOOT[lang](build, '0')[1], '/zurp-o-matic/']);
  }
  for (const [where, html] of [['home', homePage()], ...(await catalog()).map((p) => [p.slug, pageOf(p.slug)])]) {
    for (const lang of ['en', 'fr']) {
      const [foot] = elementsWith(pageInLanguage(html, lang), 'data-footer');
      const cells = elementsWith(foot.inner, 'data-foot-field').map((c) => [...c.inner.matchAll(/<(dt|dd)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => textOf(m[2].replace(/<[^>]*>/g, ' '))));
      const wanted = builds().map((b) => JSON.stringify(FOOT[lang](b, '3').map(([term, value]) => [term, value === 'GitHub' ? 'GitHub ↗' : plain(value)])));
      assert.ok(wanted.includes(JSON.stringify(cells)), `${where}, ${lang}: ${JSON.stringify(cells)}`);
      assert.deepEqual(engineLines(foot.inner), ['zurp-o-matic', ...(builds()[0].version ? [builds()[0].version] : [])], `${where}, ${lang}`);
      assert.deepEqual(elementsWith(foot.inner, 'data-label'), [], where);
    }
  }
});

test('16. the guard of the foot bites, on the home page and on a product\'s, in both languages: a datum missing, one more, out of its order, its term or its value wrong or in the other language, the version of the engine missing, wrong or another than the engine\'s, a term that is not tied to its value; the sentence of the maker cut short; another number in stock; another name, anything beside the label; the link to GitHub elsewhere, in the same tab, its arrow read; the engine a link without a page, none when it has one, or a link to each of its lines', skip, () => {
  for (const [html, home] of [[homePage(), true], [pageOf('starminator'), false]]) {
    for (const lang of ['en', 'fr']) {
      const page = pageInLanguage(html, lang);
      const problems = (text, over = {}) => frameProblems(text, 'p', { home, site: siteContent(ROOT, lang), pitch: readMarkdown('home/pitch.md', ROOT, lang).trim(), builds: builds(), engineHref: null, stock: STOCK, ...over }).join('\n');
      const start = page.search(/<footer\b/);
      const foot = page.slice(start);
      const cell = (key) => foot.match(new RegExp(`<div\\b[^>]*\\sdata-foot-field="${key}"[\\s\\S]*?</div>`))[0];
      const bites = (from, to, re, over) => assert.match(problems(page.slice(0, start) + mutant(foot, from, to), over), re, `${lang}: ${from}`);
      assert.equal(problems(page), '', lang);
      const { rev, version } = builds()[0];
      const own = FOOT[lang](builds()[0], '3');
      const other = FOOT[lang === 'en' ? 'fr' : 'en'](builds()[0], '3');
      const LABEL = /the label of its foot says \[.*\], expected \[/;
      ['maker', 'shelves', 'restocked', 'source', 'stock'].forEach((key, i) => {
        const inCell = (from, to, re = LABEL) => bites(cell(key), (x) => mutant(x, from, to), re);
        bites(cell(key), '', LABEL);
        bites(cell(key), (x) => x + x, LABEL);
        inCell(own[i][0], 'Price');
        inCell(own[i][0], other[i][0]);
        const value = { maker: 'zUrp\u00a0Industries', shelves: 'zurp-o-matic', restocked: /20\d\d-\d\d-\d\d/, stock: /(?<=<dd\b[^>]*>\s*)3(?=\s*<)/ }[key] ?? own[i][1];
        inCell(value, { restocked: '1986-01-01', stock: '4' }[key] ?? 'Somebody');
        inCell('<dt', '<dt aria-hidden="true"');
        inCell(/<dt\b([\s\S]*?)<\/dt>/, '<p$1</p>');
      });
      // Each datum in the place of the next.
      for (const pair of [['maker', 'shelves'], ['shelves', 'restocked'], ['restocked', 'source'], ['source', 'stock']]) {
        const [a, b] = pair.map(cell);
        bites(foot.slice(foot.indexOf(a), foot.indexOf(b) + b.length), `${b}${a}`, LABEL);
      }
      // The sentence cut short: without one of its two pieces.
      for (const piece of { en: ['A zUrp\u00a0Industries', 'company'], fr: ['Une société de', 'zUrp\u00a0Industries'] }[lang]) bites(piece, '', LABEL);
      for (const stock of [0, STOCK - 1]) assert.match(problems(page, { stock }), LABEL);
      if (rev) bites(rev, '0000000', LABEL);
      if (version) {
        for (const wrong of ['', 'v0.0.0', `${version}.1`]) bites(cell('shelves'), (x) => mutant(x, version, wrong), LABEL);
        // The page as it is, when the engine is of another version, or does not know its own.
        for (const engine of ['v0.0.0', null]) assert.match(problems(page, { builds: builds().map((b) => ({ ...b, version: engine })) }), LABEL);
      }
      bites('>zUrp SoftWorks<', '>Somebody<', /its foot says "Somebody .*", expected "zUrp SoftWorks /);
      bites('</footer>', '<p>$0.00</p></footer>', /its foot says ".* \$0\.00", expected /);
      bites('data-foot-label', 'data-foot', /0 label\(s\) of the shop \[data-foot-label\] in its foot/);
      const links = (what) => new RegExp(`the links of its foot are ${what}`);
      bites('href="https://github.com/zUrp-SoftWorks"', 'href="https://github.com/somebody"', links('\\[\\["source","https://github.com/somebody"'));
      bites(' target="_blank"', '', links('\\[\\["source","https://github.com/zUrp-SoftWorks",null,'));
      bites(/(<span) aria-hidden="true"([^>]*>↗)/, '$1$2', links('.*"GitHub ↗"\\]\\], expected'));
      const link = (text) => `<a href="/zurp-o-matic/">${text}</a>`;
      const inValue = (change) => [cell('shelves'), (x) => mutant(x, /(<dd\b[^>]*>)([\s\S]*)(<\/dd>)/, (_, open, value, close) => `${open}${change(value)}${close}`)];
      const linked = inValue(link);
      bites(...linked, links('.*"/zurp-o-matic/"'));
      assert.equal(problems(page.slice(0, start) + mutant(foot, ...linked), { engineHref: '/zurp-o-matic/' }), '');
      assert.match(problems(page, { engineHref: '/zurp-o-matic/' }), links('.*, expected .*"/zurp-o-matic/"'));
      if (version) bites(...inValue((value) => value.split(/(<br\b[^>]*>)/).map((part) => (part.startsWith('<br') ? part : link(part))).join('')), links('.*"/zurp-o-matic/".*"/zurp-o-matic/".*, expected'), { engineHref: '/zurp-o-matic/' });
    }
  }
});

/**
 * Where `el` is on a screen `width` px wide, of which a scroll bar takes `bar`: its left side, and its width, by what
 * each element around it leaves it, as `said` reads the CSS (readingOf). The places of a row of the catalog share
 * its width.
 */
function spanOf(el, said, width, bar = 0) {
  let [left, room] = [0, width - bar];
  for (const n of pathOf(el)) {
    if (n.parent && 'data-rows' in n.parent.attrs) room /= Number(said(n.parent, '--places', width));
    const px = (value) => pxAt(value, width, { '%': room / 100 });
    const most = said(n, 'max-width', width);
    const wide = Math.min(px(said(n, 'width', width) ?? '100%'), most ? px(most) : Infinity);
    if (/\bauto$/.test(said(n, 'margin', width) ?? '')) left += (room - wide) / 2;
    if (n === el) return { left, wide };
    const [top, right = top, , before = right] = splitTop(said(n, 'padding', width) ?? '0', ' ');
    left += px(before);
    room = wide - px(before) - px(right);
  }
}

test('17. the label of the shop is under the first label of the page, from 720 px up, on the home page and on a product\'s, and follows it: each measure of the furniture they share is written once, and changed there moves both; the sentence of its maker holds on one line from 576 px up, in French too', skip, () => {
  const SHARED = { home: ['--rack', '--rack-side', '--post', '--cheek', '--card'], product: ['--aisle', '--aisle-side', '--band', '--cheek', '--label-side'] };
  for (const [where, html] of [['home', homePage()], ['product', pageOf('basilisk')]]) {
    const css = cssOf(html);
    const nodes = descendants(parseHtml(html));
    const [label, foot, data] = [nodes.find((n) => 'data-label' in n.attrs), nodes.find((n) => 'data-foot-label' in n.attrs), nodes.find((n) => n.attrs.class?.split(' ').includes('foot-data'))];
    const said = readingOf(css);
    const lefts = (read, width, bar) => [label, foot].map((el) => Math.round(spanOf(el, read, width, bar).left * 1000) / 1000);
    for (const bar of BARS) for (const width of [720, 859, 860, 1039, 1040, 1280, 1920]) assert.equal(...lefts(said, width, bar), `${where}, at ${width} px, with a scroll bar of ${bar} px`);
    assert.equal(spanOf(foot, said, 1920).wide, { home: 800, product: 864 }[where]);
    for (const measure of SHARED[where]) {
      // The widest a piece may be shows on a wide screen, the room beside it on a narrow one.
      const [width, value] = /^--(rack|aisle)$/.test(measure) ? [1920, '900px'] : [900, '50px'];
      const moved = lefts(readingOf(`${css}:root{${measure}:${value}}`), width);
      assert.equal(...moved, `${where}, ${measure} changed`);
      assert.notEqual(moved[0], lefts(said, width)[0], `${where}: ${measure} moves nothing`);
    }
    // Two columns as wide as their longest line, « zurp-o-matic » or « rév. 0123456 », then the sentence; a letter is 0.6 of its size.
    const short = (read) => BARS.flatMap((bar) => Array.from({ length: 1920 - 576 + 1 }, (_, i) => 576 + i).filter((width) => {
      const room = spanOf(foot, read, width, bar).wide - 2 * 14;
      const size = pxAt(read(data, 'font-size', { width, room }), width);
      return (2 * 12 + 'Une société de zUrp Industries'.length) * 0.6 * size + 2 * 14 > room;
    }));
    assert.deepEqual(short(said), [], where);
    if (where === 'home') assert.ok(short(readingOf(`${css}footer dl.foot-data.foot-data{font-size:.875rem}`)).includes(720), 'in the letters of the others, it does not hold at 720 px');
  }
});

/**
 * What is not as the human asked it in the catalog of the home page `html`, styled by `css`, from 320 to 1920 px,
 * beside each scroll bar: the places of a row, the width of the small boxes, that of the labels, the middle both
 * are in. Each problem once, with the first width it is met at.
 */
function catalogProblems(html, css) {
  const said = readingOf(css);
  const nodes = descendants(parseHtml(html));
  const rows = nodes.find((n) => 'data-rows' in n.attrs);
  const [first, reserved, free] = ['data-slot', 'data-reserved', 'data-free'].map((name) => nodes.find((n) => name in n.attrs));
  const place = descendants(first).find((n) => n.attrs.class?.split(' ').includes('place'));
  const box = descendants(first).find((n) => 'data-box' in n.attrs);
  const cards = [['a label', descendants(first).find((n) => 'data-label' in n.attrs), 8], ['« More software »', descendants(reserved).find((n) => n.attrs.class?.split(' ').includes('label')), 8], ['an empty holder', descendants(free).find((n) => n.attrs.class?.split(' ').includes('holder-empty')), 0]];
  const found = new Map();
  const say = (text, width) => found.has(text) || found.set(text, `${text}, at ${width} px`);
  // Where a rule begins or ends, with the pixel on each side of it, and every 4 px.
  const widths = [...new Set([...widthsOf(css), ...Array.from({ length: 401 }, (_, i) => 320 + 4 * i)])].sort((a, b) => a - b);
  for (const bar of BARS) {
    let before = null;
    for (const width of widths) {
      const places = Number(said(rows, '--places', width));
      const want = width < 720 ? 1 : width < 1040 ? 2 : 3;
      if (places !== want) say(`a row has ${places} places, expected ${want}`, width);
      const { left, wide: room } = spanOf(place, said, width, bar);
      const side = pxAt(splitTop(said(place, 'padding', width), ' ')[1], width);
      const boxes = SHAPES.map((ratio) => Math.min(pxAt(said(rows, '--box-width', width), width), pxAt(said(rows, '--box-height', width), width) * ratio, room - 2 * side));
      if (said(place, 'justify-content', width) !== 'center') say('a box is not in the middle of its place', width);
      if (width >= 720) {
        boxes.forEach((wide, i) => {
          if (wide > 240.01) say(`a small box is ${wide.toFixed(1)} px wide, expected 240 at most`, width);
          if (before && wide < before[i] - 0.01) say(`a small box shrinks as the window grows, from ${before[i].toFixed(1)} to ${wide.toFixed(1)} px`, width);
        });
        if (!box.attrs.sizes.endsWith(` ${said(rows, '--box-width', width)}`)) say('a small box is not as wide as its `sizes` say', width);
        before = boxes;
      }
      for (const [what, card, holder] of cards) {
        // Without a free place on a telephone, its holder is not read there.
        if (card === cards[2][1] && width < 720) continue;
        const span = spanOf(card, said, width, bar);
        const wide = span.wide + holder;
        if (wide > 240.01 || (width - bar >= 340 && wide < 239.99)) say(`${what} is ${wide.toFixed(1)} px wide, expected 240`, width);
        // In the same column as the place: each in its own slot.
        if (card === cards[0][1] && Math.abs(span.left + span.wide / 2 - left - room / 2) > 0.01) say(`${what} is not under the middle of its box`, width);
        if (!/\bauto$/.test(said(card, 'margin', width) ?? '')) say(`${what} is not in the middle of its place`, width);
      }
    }
  }
  return [...found.values()].join('\n');
}

test('19. the catalog, as the human asked it, from 320 to 1920 px, with a scroll bar or without: one place to a row, two from 720 px, three from 1040; from 720 px, a small box of 240 px at most, which never shrinks as the window grows; every label, « More software » and the empty holders 240 px wide, their holder included, under the middle of their box; each of them lost fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.equal(catalogProblems(html, css), '');
  const bites = (rule, re) => assert.match(catalogProblems(html, `${css}${rule}`), re, rule);
  const rows = 'main .rack .rows.rows';
  // The rows, as they were: a place more at 920 px and at 1200, in a unit of 1160 px.
  bites(`:root{--rack:1160px}@media (width >= 920px){${rows}{--places:3}}`, /a row has 3 places, expected 2, at 920 px[\s\S]*a small box shrinks as the window grows, from 240\.0 to 2\d\d\.\d px, at 920 px/);
  bites(`:root{--rack:1160px}@media (width >= 1200px){${rows}{--places:4}}`, /a small box shrinks as the window grows, from 240\.0 to 2\d\d\.\d px, at 1200 px/);
  bites(':root{--rack:860px}', /a small box shrinks as the window grows/);
  bites(`@media (width >= 720px){${rows}{--box-width:260px}}`, /a small box is 2\d\d\.\d px wide, expected 240 at most, at 7\d\d px/);
  // The labels as wide as their place, as they were; not in its middle.
  bites(`${rows} .label.label{width:100%}`, /a label is 2\d\d\.\d px wide, expected 240, at 3\d\d px[\s\S]*« More software » is /);
  bites(`${rows} .holder-empty.holder-empty{width:100%}`, /an empty holder is 2\d\d\.\d px wide, expected 240, at 7\d\d px/);
  bites(`${rows} .label.label{margin:0}`, /a label is not under the middle of its box/);
  bites(`${rows} .place.place{justify-content:flex-start}`, /a box is not in the middle of its place/);
});

test('21. no word of a label of the catalog is cut, in both languages, with every product of the simulator: each holds in the 232 px of its paper; a longer one is seen', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  const said = readingOf(css);
  /** The words of the labels of `page` that do not hold: a name on the whole paper, a datum in one of its two columns. A letter of the data is 0.6 of its size; a line may end after a hyphen. */
  const cut = (page) => descendants(parseHtml(page)).filter((n) => n.attrs.class?.split(' ').includes('label') && pathOf(n).some((p) => 'data-rows' in p.attrs)).flatMap((label) => {
    const px = (n, property) => pxAt(splitTop(said(pathOf(n).findLast((p) => said(p, property, 1040) !== null), property, 1040), ' ').at(-1), 1040);
    const room = 232 - 2 * px(label, 'padding');
    return descendants(label).filter((n) => n.text.trim()).flatMap((n) => {
      const data = pathOf(n).find((p) => p.attrs.class?.split(' ').includes('label-data'));
      const titling = pathOf(n).some((p) => p.attrs.class?.split(' ').includes('titling'));
      const most = data ? (room - px(data, 'gap')) / 2 : room;
      // « More software » says a sentence too, in the letters of the page: 0.6 is more than any of its words takes.
      return n.text.trim().split(/\s+|(?<=-)/).filter((word) => (titling ? lineWidth(word) * 1.01 : word.length * 0.6) * px(n, 'font-size') > most);
    });
  });
  for (const lang of ['en', 'fr']) {
    const page = pageInLanguage(html, lang);
    assert.deepEqual(cut(page), [], lang);
    assert.deepEqual(cut(mutant(page, />(\s*)v0\.2\.0(\s*)</, '>$1v0.2.0.20270102$2<')), ['v0.2.0.20270102'], lang);
    assert.deepEqual(cut(mutant(page, />(\s*)Basilisk(\s*)<\/a>/, '>$1Incomprehensibilities$2</a>')), ['Incomprehensibilities'], lang);
  }
});

/** The properties that say how large something is, or how far from another. */
const SIZES = /^(--.*|width|height|(min|max)-(width|height|inline-size|block-size)|inline-size|block-size|font(-size)?|line-height|letter-spacing|padding.*|margin.*|(row-|column-)?gap|grid-(template|auto)-(rows|columns)|flex(-basis)?|top|right|bottom|left|inset.*|translate|scale|border.*)$/;

/** What of the home page `html`, styled by `css`, is not of one size from 1040 to 1920 px, beside each scroll bar: a rule of a wider window; a length that follows the window; the widths of the shelving, 956 px, of the rows of the header, of the label of the foot. */
function growing(html, css) {
  const said = readingOf(css);
  const problems = widthsOf(css).filter((width) => width > 1041).map((width) => `a rule changes at ${width} px`);
  const nodes = descendants(parseHtml(html)).filter((n) => pathOf(n).some((p) => p.tag === 'body'));
  const cascade = cascadeOf(css);
  // Which properties follow the window, read where the CSS writes it: most elements have none.
  const follows = [...new Set(cssRules(css).flatMap((r) => r.declarations.filter((d) => SIZES.test(d.property) && /[\d.](vw|vi|vmin|vmax)\b/.test(d.value)).map((d) => d.property)))];
  assert.ok(follows.length, 'the title of the canopy does, at least');
  for (const n of nodes) {
    for (const property of follows) {
      const value = (width) => cascade(n, [property], width)?.value;
      if (!/[\d.]v(w|i|min|max)\b/.test(value(1040) ?? '')) continue;
      const sizes = (width) => splitTop(value(width), ' ').map((v) => (/[\d.]vw\b/.test(v) ? pxAt(v, width).toFixed(1) : v)).join(' ');
      for (const width of [1100, 1200, 1920]) if (sizes(width) !== sizes(1040)) problems.push(`${property} of ${nameOf(n)} goes from ${sizes(1040)} at 1040 px to ${sizes(width)} at ${width}`);
    }
  }
  const named = (name) => nodes.filter((n) => name in n.attrs || n.attrs.class?.split(' ').includes(name));
  for (const [what, wants, parts] of [['the shelving', 956, named('rack')], ['a row of the header', 1020, named('aisle')], ['the label of the foot', 800, named('data-foot-label')]]) {
    assert.ok(parts.length, what);
    for (const part of parts) for (const bar of BARS) for (const width of [1040, 1100, 1200, 1920]) {
      const { wide } = spanOf(part, said, width, bar);
      if (Math.abs(wide - wants) > 2) problems.push(`${what} is ${wide.toFixed(1)} px wide at ${width} px, with a scroll bar of ${bar} px, expected ${wants}`);
    }
  }
  return problems.join('\n');
}

test('20. the home page has its last size from a window of 1040 px up: nothing of it changes past it but the wall on each side; the shelving, 956 px wide; the languages end where the canopies do, on a product\'s page too; a rule of a wider window, a length that still follows it, a wider piece fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.equal(growing(html, css), '');
  const bites = (rule, re) => assert.match(growing(html, `${css}${rule}`), re, rule);
  bites('@media (width >= 1200px){main .rack .low .carton{width:300px}}', /a rule changes at 1200 px/);
  bites('main .rack .canopy-yellow .headline.headline{font-size:clamp(2.25rem,7vw,5.4rem)}', /font-size of .* goes from 72\.8 at 1040 px to 77\.0 at 1100/);
  bites('main .rack .new-place.new-place{--box-width:clamp(395px,46vw - 47px,505px)}', /--box-width of .* goes from 431\.4 at 1040 px/);
  bites(':root{--rack:1160px}', /the shelving is 1036\.0 px wide at 1100 px/);
  bites(':root{--rack:1000px}', /the shelving is 976\.0 px wide at 1040 px/);
  bites(':root{--aisle:1180px}', /a row of the header is 1040\.0 px wide/);
  bites('footer[data-footer] .foot-label.foot-label[data-foot-label]{width:60%}', /the label of the foot is 1152\.0 px wide at 1920 px/);

  // The right edge of the canopies, which stand out of the unit by --out on each side, and that of the two columns.
  const nodes = descendants(parseHtml(html));
  const page = pageOf('starminator');
  const columns = [[html, css], [page, cssOf(page)]].flatMap(([text, sheet]) => descendants(parseHtml(text)).filter((n) => n.attrs.class?.split(' ').includes('aisle')).map((n) => [n, readingOf(sheet)]));
  assert.equal(columns.length, 4, 'the two forms of the header, the bar of a product\'s page, its column');
  const rack = nodes.find((n) => n.attrs.class?.split(' ').includes('rack'));
  const said = readingOf(css);
  for (const bar of BARS) for (const width of [860, 900, 1039, 1040, 1280, 1920]) {
    const unit = spanOf(rack, said, width, bar);
    const edge = unit.left + unit.wide + pxAt(said(rack, '--out', width), width);
    for (const [column, read] of columns) {
      const { left, wide } = spanOf(column, read, width, bar);
      const [, side] = splitTop(read(column, 'padding', width), ' ');
      assert.ok(Math.abs(left + wide - pxAt(side, width) - edge) < 0.01, `${nameOf(column)}, at ${width} px, with a scroll bar of ${bar} px: ${left + wide - pxAt(side, width)}, expected ${edge}`);
    }
  }
});
