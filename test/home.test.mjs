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
import { cascadeOf, splitTop, widthsOf } from '../scripts/lib/cascade.mjs';
import { pageInLanguage } from '../scripts/lib/check-languages.mjs';
import { PAGE_FIELDS, frameProblems, homeProblems } from '../scripts/lib/check-page.mjs';
import { reflowCheck } from '../scripts/lib/check-reflow.mjs';
import { descendants, elementsWith, parseHtml, pathOf, textOf } from '../scripts/lib/html.mjs';
import { NOT_BUILT, ROOT, STOCK, builds, catalog, cssOf, homePage, mutant, optionsIn, pageOf, pxAt, withFeatured } from './support.mjs';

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

test('8. the free places that end the last row, after « More software »: as many as each length of row needs, none on a row of one', () => {
  const shown = (taken, places) => freePlaces(taken).filter((p) => p.includes(places)).length;
  for (const [taken, want] of [[1, [0, 1, 2, 3]], [2, [0, 0, 1, 2]], [4, [0, 0, 2, 0]], [5, [0, 1, 1, 3]], [12, [0, 0, 0, 0]]]) assert.deepEqual([1, 2, 3, 4].map((places) => shown(taken, places)), want, `${taken} taken`);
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
        let room = Math.min(width, 1180) - 2 * 20;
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

test('14. one width where the whole home page goes from its telephone version to its computer one, the header\'s: the plate, the rows, the uprights, the shelves, the canopies, the sticker, the low shelf and its carton, the widths the images tell the browser; one of them that changes at another width too fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  const nodes = descendants(parseHtml(html));
  const READ = [
    ['full-row', 'grid-template-columns'], ['new-level', 'grid-template-columns'], ['new-plate', 'grid-area'], ['new-place', '--box-width'],
    ['data-rows', '--places'], ['data-rows', '--box-width'], ['html', '--post'], ['html', '--rack-side'], ['html', '--cheek'], ['html', '--deck'],
    ['canopy-face', 'padding'], ['canopy-face', 'min-height'], ['data-sticker', 'width'], ['low-inside', 'height'], ['carton', 'width'],
  ];
  /** The widths where each changes, up to 859 px: from 860, the rows and the plate grow with the window. */
  const turns = (sheet) => {
    const cascade = cascadeOf(sheet);
    return READ.map(([name, property]) => {
      const node = nodes.find((n) => n.tag === name || name in n.attrs || n.attrs.class?.split(' ').includes(name));
      const says = (width) => cascade(node, [property], width)?.value;
      return [name, property, ...widthsOf(sheet).filter((w) => w > 320 && w < 860 && says(w) !== says(w - 1))];
    });
  };
  const [[, , turn]] = turns(css);
  const once = READ.map((read) => [...read, turn]);
  assert.deepEqual(turns(css), once);
  const told = [...html.matchAll(/ sizes="\(max-width: (\d+)px\)/g)].map((m) => Number(m[1]));
  assert.ok(told.length >= 5, `${told.length} images`);
  assert.deepEqual([...new Set(told)], [turn - 1]);
  assert.notDeepEqual(turns(`${css}@media (width >= 700px){main .rack .low .carton{width:200px}}`), once);
});

/** The data of the foot of a build, [what it is, its value, its link], written here by hand; the name of the parent company never cut. */
const FOOT = {
  en: (date, rev, stock) => [['Maker', 'A zUrp\u00a0Industries company'], ['Shelves by', 'zurp-o-matic'], ['Restocked', rev ? `${date} rev ${rev}` : date], ['Source code', 'GitHub', 'https://github.com/zUrp-SoftWorks'], ['In stock', stock]],
  fr: (date, rev, stock) => [['Fabricant', 'Une société de zUrp\u00a0Industries'], ['Rayons par', 'zurp-o-matic'], ['Réassort', rev ? `${date} rév. ${rev}` : date], ['Code source', 'GitHub', 'https://github.com/zUrp-SoftWorks'], ['En stock', stock]],
};
/** A text as the guard reads a page: a space that does not break is a space. */
const plain = (text) => text.replaceAll('\u00a0', ' ');

test('15. the foot of every page, the label of the shop, in both languages: its name, then its maker, the whole sentence, its engine, a link when it has a page, its day and its commit, the day alone when the commit is not known, its source code, and its stock, the products that have a release: none, one or several (built, none: test/single.test.mjs, one: test/featured.test.mjs); no label of a product', skip, async () => {
  const [day, rev] = ['2026-12-28', 'bf1d663'];
  const [none, one] = [{ release: null }, { release: { tag: 'v0.1.0', publishedAt: '2026-12-01T00:00:00Z' } }];
  assert.deepEqual([[], [none], [none, none], [one], [none, one, none], [one, one], [one, none, one, one]].map(inStock), [0, 0, 0, 1, 1, 2, 3]);
  assert.equal(inStock(await catalog()), STOCK);
  for (const lang of ['en', 'fr']) {
    const said = (build) => {
      const { name, fields } = footLabel(siteContent(ROOT, lang), { date: day, rev, engineHref: null, stock: 0, ...build });
      assert.equal(name, 'zUrp SoftWorks');
      return fields.map((f) => [f.label, f.lines.join(' '), ...(f.href ? [f.href] : [])]);
    };
    assert.deepEqual(said({}), FOOT[lang](day, rev, '0'));
    assert.deepEqual(said({ rev: null, stock: 12 }), FOOT[lang](day, null, '12'));
    assert.deepEqual(said({ engineHref: '/zurp-o-matic/' })[1], [...FOOT[lang](day, rev, '0')[1], '/zurp-o-matic/']);
  }
  for (const [where, html] of [['home', homePage()], ...(await catalog()).map((p) => [p.slug, pageOf(p.slug)])]) {
    for (const lang of ['en', 'fr']) {
      const [foot] = elementsWith(pageInLanguage(html, lang), 'data-footer');
      const cells = elementsWith(foot.inner, 'data-foot-field').map((c) => [...c.inner.matchAll(/<(dt|dd)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => textOf(m[2].replace(/<[^>]*>/g, ' '))));
      const wanted = builds().map((b) => JSON.stringify(FOOT[lang](b.date, b.rev, '3').map(([term, value]) => [term, value === 'GitHub' ? 'GitHub ↗' : plain(value)])));
      assert.ok(wanted.includes(JSON.stringify(cells)), `${where}, ${lang}: ${JSON.stringify(cells)}`);
      assert.deepEqual(elementsWith(foot.inner, 'data-label'), [], where);
    }
  }
});

test('16. the guard of the foot bites, on the home page and on a product\'s, in both languages: a datum missing, one more, out of its order, its term or its value wrong or in the other language, a term that is not tied to its value; the sentence of the maker cut short; another number in stock; another name, anything beside the label; the link to GitHub elsewhere, in the same tab, its arrow read; the engine a link without a page, or none when it has one', skip, () => {
  for (const [html, home] of [[homePage(), true], [pageOf('starminator'), false]]) {
    for (const lang of ['en', 'fr']) {
      const page = pageInLanguage(html, lang);
      const problems = (text, over = {}) => frameProblems(text, 'p', { home, site: siteContent(ROOT, lang), pitch: readMarkdown('home/pitch.md', ROOT, lang).trim(), builds: builds(), engineHref: null, stock: STOCK, ...over }).join('\n');
      const start = page.search(/<footer\b/);
      const foot = page.slice(start);
      const cell = (key) => foot.match(new RegExp(`<div\\b[^>]*\\sdata-foot-field="${key}"[\\s\\S]*?</div>`))[0];
      const bites = (from, to, re, over) => assert.match(problems(page.slice(0, start) + mutant(foot, from, to), over), re, `${lang}: ${from}`);
      assert.equal(problems(page), '', lang);
      const { date, rev } = builds()[0];
      const own = FOOT[lang](date, rev, '3');
      const other = FOOT[lang === 'en' ? 'fr' : 'en'](date, rev, '3');
      const LABEL = /the label of its foot says \[.*\], expected \[/;
      ['maker', 'shelves', 'restocked', 'source', 'stock'].forEach((key, i) => {
        const inCell = (from, to, re = LABEL) => bites(cell(key), (x) => mutant(x, from, to), re);
        bites(cell(key), '', LABEL);
        bites(cell(key), (x) => x + x, LABEL);
        inCell(own[i][0], 'Price');
        inCell(own[i][0], other[i][0]);
        const value = { maker: 'zUrp\u00a0Industries', restocked: /20\d\d-\d\d-\d\d/, stock: /(?<=<dd\b[^>]*>\s*)3(?=\s*<)/ }[key] ?? own[i][1];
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
      bites('>zUrp SoftWorks<', '>Somebody<', /its foot says "Somebody .*", expected "zUrp SoftWorks /);
      bites('</footer>', '<p>$0.00</p></footer>', /its foot says ".* \$0\.00", expected /);
      bites('data-foot-label', 'data-foot', /0 label\(s\) of the shop \[data-foot-label\] in its foot/);
      const links = (what) => new RegExp(`the links of its foot are ${what}`);
      bites('href="https://github.com/zUrp-SoftWorks"', 'href="https://github.com/somebody"', links('\\[\\["source","https://github.com/somebody"'));
      bites(' target="_blank"', '', links('\\[\\["source","https://github.com/zUrp-SoftWorks",null,'));
      bites(/(<span) aria-hidden="true"([^>]*>↗)/, '$1$2', links('.*"GitHub ↗"\\]\\], expected'));
      const linked = [cell('shelves'), (x) => mutant(x, 'zurp-o-matic', '<a href="/zurp-o-matic/">zurp-o-matic</a>')];
      bites(...linked, links('.*"/zurp-o-matic/"'));
      assert.equal(problems(page.slice(0, start) + mutant(foot, ...linked), { engineHref: '/zurp-o-matic/' }), '');
      assert.match(problems(page, { engineHref: '/zurp-o-matic/' }), links('.*, expected .*"/zurp-o-matic/"'));
    }
  }
});

test('17. the label of the shop is under the first label of the page, from 720 px up, on the home page and on a product\'s, and follows it: each measure of the furniture they share is written once, and changed there moves both', skip, () => {
  /** What the CSS gives `el` at `width`, its variables resolved. */
  const reading = (css) => {
    const cascade = cascadeOf(css);
    const said = (el, property, width) => cascade(el, [property], width)?.value.replace(/var\((--[\w-]+)\)/g, (_, name) => said(pathOf(el).findLast((n) => cascade(n, [name], width)), name, width)) ?? null;
    return said;
  };
  /** Where the left side of `el` is on a screen `width` px wide: what each element around it leaves on its left. */
  const leftOf = (el, css, width) => {
    const said = reading(css);
    let [left, room] = [0, width];
    for (const n of pathOf(el)) {
      const px = (value) => pxAt(value, width, { '%': room / 100 });
      const most = said(n, 'max-width', width);
      const wide = Math.min(px(said(n, 'width', width) ?? '100%'), most ? px(most) : Infinity);
      if (/\bauto$/.test(said(n, 'margin', width) ?? '')) left += (room - wide) / 2;
      if (n === el) return left;
      const [top, right = top, , before = right] = splitTop(said(n, 'padding', width) ?? '0', ' ');
      left += px(before);
      room = wide - px(before) - px(right);
    }
  };
  const SHARED = { home: ['--rack', '--rack-side', '--post', '--cheek', '--label-side'], product: ['--aisle', '--aisle-side', '--band', '--cheek', '--label-side'] };
  for (const [where, html] of [['home', homePage()], ['product', pageOf('basilisk')]]) {
    const css = cssOf(html);
    const nodes = descendants(parseHtml(html));
    const [label, foot] = [nodes.find((n) => 'data-label' in n.attrs), nodes.find((n) => 'data-foot-label' in n.attrs)];
    const lefts = (sheet, width) => [label, foot].map((el) => Math.round(leftOf(el, sheet, width) * 1000) / 1000);
    for (const width of [720, 860, 1099, 1100, 1280, 1920]) assert.equal(...lefts(css, width), `${where}, at ${width} px`);
    for (const measure of SHARED[where]) {
      // The widest a piece may be shows on a wide screen, the room beside it on a narrow one.
      const width = /^--(rack|aisle)$/.test(measure) ? 1920 : 900;
      const moved = lefts(`${css}:root{${measure}:50px}`, width);
      assert.equal(...moved, `${where}, ${measure} changed`);
      assert.notEqual(moved[0], lefts(css, width)[0], `${where}: ${measure} moves nothing`);
    }
  }
});
