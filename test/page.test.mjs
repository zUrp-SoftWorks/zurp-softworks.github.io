// The page of a product: what the model says of it (src/lib/sheet-page.mjs), against texts written here
// by hand, and what the built pages show, held by a guard that bites (scripts/lib/check-page.mjs,
// productPageProblems). Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { siteContent } from '../src/lib/content.mjs';
import { formatFactor, productBox, productPage, productTexts, releaseUrl, shelfLabel, soonText } from '../src/lib/sheet-page.mjs';
import { memberLang } from '../src/lib/languages.mjs';
import { featuredOf } from '../src/lib/shelves.mjs';
import { cascadeOf } from '../scripts/lib/cascade.mjs';
import { pageInLanguage } from '../scripts/lib/check-languages.mjs';
import { memberLangProblems, productPageProblems } from '../scripts/lib/check-page.mjs';
import { descendants, elementsWith, nameOf, parseHtml, pathOf } from '../scripts/lib/html.mjs';
import { NOT_BUILT, ROOT, catalog, cssOf, cutWords, homePage, labelField, mutant, optionsIn, pageOf, product, sheets } from './support.mjs';

const skip = { skip: NOT_BUILT };
const OPTIONS = optionsIn('en');
/** A product with nothing but what every product has. */
const BARE = { name: 'Gizmo', slug: 'gizmo', status: 'wip', repo: 'https://github.com/zUrp-SoftWorks/gizmo', release: null, license: null, hardwareLicense: null, posterPath: null, manual: null, measurements: null, fileStatus: null, installCommand: null };
const RELEASE = { tag: 'v1.2.0+b', publishedAt: '2026-12-01T00:00:00Z' };
const fields = (p, options = OPTIONS) => shelfLabel(p, options).fields.map((f) => [f.key, f.label, f.value, f.title ?? null]);
const problems = (html, p) => productPageProblems(html, p, optionsIn).join('\n');

test('1. the shelf label: always the licence, the version, the status and the price, in this order; without a licence NONE, in both languages, without a tooltip; without a release, that there is none; nothing made up', () => {
  assert.deepEqual(fields(BARE), [['licence', 'Licence', 'NONE', null], ['version', 'Version', 'No release', null], ['status', 'Status', 'WIP', null], ['price', 'Price', '$0.00', null]]);
  assert.deepEqual(fields({ ...BARE, release: RELEASE, license: { spdx_id: 'GPL-3.0', name: 'GNU General Public License v3.0' } }), [
    ['licence', 'Licence', 'GPL-3.0', 'GNU General Public License v3.0'],
    ['version', 'Version', 'v1.2.0+b', null],
    ['status', 'Status', 'WIP', null],
    ['price', 'Price', '$0.00', null],
  ]);
  const other = { ...BARE, license: { spdx_id: 'NOASSERTION', name: 'Other' }, status: 'retired' };
  assert.deepEqual(fields(other), [['licence', 'Licence', 'Other licence', null], ['version', 'Version', 'No release', null], ['status', 'Status', 'retired', null], ['price', 'Price', '$0.00', null]], 'a licence GitHub does not recognise, a status out of the vocabulary: said, no name made up');
  assert.deepEqual(fields(BARE, optionsIn('fr')), [['licence', 'Licence', 'NONE', null], ['version', 'Version', 'Aucune version', null], ['status', 'Statut', 'En chantier', null], ['price', 'Prix', '$0.00', null]]);
  assert.deepEqual(fields(other, optionsIn('fr'))[0], ['licence', 'Licence', 'Autre licence', null]);
});

test('2. « Get your copy » leads to the release, and exists only with one; without one, « Coming to a shelf near you » for a status still to come, and no other', () => {
  const page = (p) => productPage({ ...BARE, ...p }, OPTIONS);
  assert.deepEqual(page({ release: RELEASE }).copy, { href: 'https://github.com/zUrp-SoftWorks/gizmo/releases/tag/v1.2.0%2Bb', text: 'Get your copy', arrow: '↗' });
  assert.equal(page({}).copy, null);
  assert.equal(releaseUrl(BARE), null);
  assert.deepEqual(['wip', 'future', 'released', 'retired'].map((status) => page({ status }).soon), ['Coming to a shelf near you', 'Coming to a shelf near you', null, null]);
  assert.equal(soonText({ ...BARE, release: RELEASE }, OPTIONS), null);
  assert.deepEqual(page({}).source, { href: BARE.repo, text: 'Source code included', arrow: '↗' });
});

test('3. a part exists only with its datum: nothing but a name, a status and a repository makes a page without a block, a detail nor a tagline', () => {
  const page = productPage(BARE, OPTIONS);
  assert.deepEqual([page.tagline, page.details, page.blocks, page.contents.links, page.install, page.measurements, page.fileStatus], [null, [], [], [], null, null, null]);
  assert.deepEqual(productPage({ ...BARE, category: 'Tool', hardwareLicense: { title: 'Open Community License (OCL v1.1)' } }, OPTIONS).details, [
    { key: 'category', label: 'Category', value: 'Tool' },
    { key: 'hardware', label: 'Hardware licence', value: 'OCL v1.1', title: 'Open Community License v1.1' },
  ]);
});

test('4. the box: the poster of the repository, named by its sheet, else by the site; without a poster, the one the site draws, never named by the poster that is missing', () => {
  assert.deepEqual(productBox({ ...BARE, posterPath: '9_Assets/a.png', posterAlt: 'A box.' }, OPTIONS), { own: true, src: null, alt: 'A box.' });
  assert.deepEqual(productBox({ ...BARE, posterPath: '9_Assets/a.png' }, OPTIONS).alt, 'The box of Gizmo');
  assert.deepEqual(productBox({ ...BARE, posterAlt: 'A box.' }, OPTIONS), { own: false, src: '/gizmo/box.webp', alt: 'Provisional box of Gizmo' });
});

test('5. a gap is the catalog\'s, one decimal, whole from 10; the winner said in words, the reference or a tie too', () => {
  const t = OPTIONS.texts.product;
  assert.deepEqual([500, 12.4, 9.96, 9.94, 2, 1.449].map((f) => formatFactor(f, t)), ['×500', '×12', '×10', '×9.9', '×2.0', '×1.4']);
  const row = (winner) => ({ quantity: 'Q', value: 1, unit: 's', protocol: { ref: 'P.md', url: 'https://x/P.md' }, comparison: { name: 'Upstream', value: 2, better: 'lower', factor: 2, winner } });
  const m = { illustrative: false, conditions: { machine: 'M', runs: 5, statistic: 'median', date: '2026-01-01', commit: 'abcdef1' }, results: ['product', 'reference', 'tie'].map(row) };
  assert.deepEqual(productPage({ ...BARE, measurements: m }, OPTIONS).measurements.rows.map((r) => r.wins), ['Gizmo wins', 'Upstream wins', 'Tie']);
});

test('6. test data are never stamped measured, and say so in words, in both languages; measurements are stamped, with their conditions whole', skip, async () => {
  const words = { en: ['MEASURED', 'SPECIMEN', 'ILLUSTRATIVE DATA — NOT A MEASUREMENT'], fr: ['MESURÉ', 'SPÉCIMEN', 'DONNÉES ILLUSTRATIVES — PAS UNE MESURE'] };
  const [mirage, chimera] = [await product('mirage'), await product('chimera')];
  for (const [lang, [measured, specimen, notice]] of Object.entries(words)) {
    const test = productPage(mirage, optionsIn(lang)).measurements;
    assert.deepEqual([test.stamp, test.specimen, test.notice], [null, specimen, notice]);
    const real = productPage(chimera, optionsIn(lang)).measurements;
    assert.deepEqual([real.stamp, real.specimen, real.notice], [measured, null, null]);
    assert.equal(real.fields.find((f) => f.key === 'commit').value.length, 40, 'the commit, whole');
    // On the built page: visible, in each language.
    assert.ok(pageOf('mirage').includes(`>${notice}</p>`), notice);
  }
  assert.doesNotMatch(pageOf('mirage'), /MEASURED<|MESURÉ</);
});

test('7. every text is content/\'s: one missing fails, named', () => {
  for (const key of ['label.noLicence', 'label.noRelease', 'box.provisional', 'product.copy', 'product.measurements.illustrative', 'product.fileStatus.states.done']) {
    const site = structuredClone(siteContent(ROOT));
    const path = key.split('.');
    delete path.slice(0, -1).reduce((o, k) => o[k], site)[path.at(-1)];
    assert.throws(() => productTexts(site), new RegExp(`\`${key.replaceAll('.', '\\.')}\` missing`));
  }
});

test('8. the built page of Starminator, the first product of the site: its box, its label, its links, what it has not', skip, () => {
  const html = pageOf('starminator');
  const said = (name, value) => elementsWith(html, name, value).map((el) => el.inner.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  assert.deepEqual(said('data-product-name'), ['Starminator']);
  assert.deepEqual(said('data-tagline'), ['I&#39;ll be stack.']);
  assert.deepEqual(said('data-detail', 'category'), ['Live astronomical imaging']);
  assert.deepEqual(elementsWith(html, 'data-label-field').map((el) => el.attrs['data-label-field']), ['licence', 'version', 'status', 'price']);
  assert.deepEqual(said('data-label-field', 'licence'), ['NONE']);
  assert.deepEqual(elementsWith(html, 'data-source').map((a) => a.attrs.href), ['https://github.com/zUrp-SoftWorks/starminator']);
  for (const name of ['data-copy', 'data-block', 'data-contents']) assert.deepEqual(elementsWith(html, name), [], name);
  assert.equal(said('data-soon').length, 1);
  const [box] = elementsWith(html, 'data-box');
  assert.ok(Math.abs(box.attrs.width / box.attrs.height - 1200 / 1310) < 0.002, `${box.attrs.width} × ${box.attrs.height}`);
});

test('9. the guard of the page passes on every built page, and bites: a part wrong, missing or made up', skip, async () => {
  for (const p of await catalog()) assert.equal(problems(pageOf(p.slug), p), '', p.slug);
  const [s, g, b, m, k] = await Promise.all(['starminator', 'gremlin', 'basilisk', 'mirage', 'kraken'].map(product));
  const [starminator, gremlin, basilisk, mirage, kraken] = ['starminator', 'gremlin', 'basilisk', 'mirage', 'kraken'].map(pageOf);
  const cases = [
    [starminator, s, '>NONE<', '>MIT<', /its shelf label says .*\["licence","MIT"\].*expected .*\["licence","NONE"\]/],
    [starminator, s, labelField('licence'), '', /its shelf label says \[\["version",.*expected \[\["licence","NONE"\]/],
    [starminator, s, 'data-label-field="licence"', 'data-label-field="licence" title="No licence"', /the tooltips of its shelf label are \["No licence",null,null,null\], expected \[null,null,null,null\]/],
    [kraken, k, ' title="GNU General Public License v3.0"', '', /the tooltips of its shelf label are \[null,null,null,null\], expected \["GNU General Public License v3\.0",null,null,null\]/],
    [starminator, s, />No release</, '>v1.0<', /its shelf label says .*\["version","v1\.0"\]/],
    [starminator, s, labelField('price'), '', /its shelf label says .*expected .*\["price","\$0\.00"\]/],
    [starminator, s, '</dl>', '<div><dt>Licence</dt><dd data-label-field="licence">MIT</dd></div></dl>', /its shelf label says .*\["licence","MIT"\]/],
    [starminator, s, 'data-source', 'data-copy href="https://x" data-source', /a link \[data-copy\]|\[data-copy\]/],
    [starminator, s, 'data-box="own"', 'data-box="provisional"', /its box is "provisional", the catalog carries its poster/],
    [starminator, s, 'data-source', 'data-sauce', /\[data-source\] is \[\], expected one link/],
    [basilisk, b, '/releases/tag/v0.2.0', '/releases/tag/v0.1.0', /\[data-copy\] is .*v0\.1\.0.*expected one link .*v0\.2\.0/],
    [gremlin, g, 'id="measurements"', 'id="measures"', /its blocks are .*"measures"/],
    [gremlin, g, 'id="conditions"', 'id="terms"', /no #conditions in the block of the measurements/],
    [gremlin, g, 'class="screen command"', 'class="command"', /its install command is not on a screen/],
    [gremlin, g, '×2.5', '×3.5', /its measurements say .*×3\.5/],
    [gremlin, g, 'data-state="done"', 'data-state="in-progress"', /its file status says/],
    [mirage, m, /<p class="notice[^>]*>[^<]*<\/p>/g, '', /\[data-illustrative\] says \[\], expected \["ILLUSTRATIVE DATA/],
    [starminator, s, /<img\b[^>]*\sdata-box=[^>]*>/, (x) => `<a href="/starminator/">${x}</a>`, /its box is a link, on the page it would lead to/],
    [starminator, s, /<img\b[^>]*\sdata-box=[^>]*>/, (x) => `${x}<a href="/starminator/" data-box-link></a>`, /its box is a link, on the page it would lead to/],
    [starminator, s, /(data-label-name[^>]*>)([^<]*)</, '$1<a href="/starminator/">$2</a><', /its label is a link, on the page it would lead to/],
    [kraken, k, /<dd\b[^>]*data-detail="software"[^>]*>[^<]*<\/dd>/, '', /its details are .*expected .*\["software","GNU General Public License v3\.0"\]/],
    [basilisk, b, /<span class="full-name"[^>]*>[^<]*<\/span>/, '', /its details are .*\["hardware","[^"]*"\].*expected .*\["hardware",/],
    [gremlin, g, /<th scope="row"([^>]*)>([\s\S]*?)<\/th>/, '<td$1>$2</td>', /the quantity "Decode time, 1 KB document" is a <td> of scope null, expected a <th scope="row">/],
    [mirage, m, 'data-specimen', 'data-stamp', /\[data-stamp\] says \["SPECIMEN"\], expected \[\]/],
  ];
  for (const [html, p, from, to, re] of cases) assert.match(problems(mutant(html, from, to), p), re, String(from));
  // A block shown twice loses its anchor.
  assert.match(problems(mutant(gremlin, '</main>', '<p id="status"></p></main>'), g), /the id "status" is there more than once/);
});

test('10. every block is shown without a script: nothing on a page is hidden but the versions of the other languages', skip, async () => {
  const html = pageOf('chimera');
  const cascade = cascadeOf(cssOf(html));
  const hidden = descendants(parseHtml(html)).filter((n) => pathOf(n).some((p) => p.tag === 'main') && !pathOf(n).some((p) => 'data-lang-off' in p.attrs) && ('hidden' in n.attrs || /none/.test(cascade(n, ['display'], 1280)?.value ?? '') || /hidden/.test(cascade(n, ['visibility'], 1280)?.value ?? '')));
  assert.deepEqual(hidden.map(nameOf), []);
  assert.deepEqual(elementsWith(html, 'data-block').map((el) => el.attrs.id), ['installation', 'overview', 'measurements', 'assembly', 'setup', 'usage', 'status']);
  assert.equal([...html.matchAll(/<script\b/g)].length, 3, 'three scripts: the languages, the listing for the curious, the light of the sign');
});

test('11. no word of the name is cut: the widest holds in the column of the title of every product, from 320 to 1920 px, with a scroll bar or without; a title too large for its column is seen', skip, async () => {
  const css = sheets();
  for (const { slug } of await catalog()) assert.deepEqual(cutWords(pageOf(slug), css), [], slug);
  // The size it had: « STARMINATO / R », where the two columns begin.
  const cut = cutWords(pageOf('starminator'), `${css}main[data-product] h1[data-product-name][data-product-name]{font-size:clamp(3rem,10vw,5.5rem)}`);
  assert.match(cut[0], /^860 px: /);
  assert.ok(cut.every((where) => /^(8[6-9]|9\d)\d px/.test(where)), cut.join('\n'));
});

test('12. a text a sheet writes once is marked as English, on every page: a tagline, a category, an alt text, a command, a quantity, a statistic inside a French sentence, an entry of the file status; one written by language has the mark of its version alone, a name and a word of the site have none', skip, async () => {
  const products = await catalog();
  const featured = featuredOf(products, siteContent(ROOT).featured);
  assert.deepEqual(memberLangProblems(homePage(), featured, products, 'p'), []);
  for (const p of products) assert.deepEqual(memberLangProblems(pageOf(p.slug), p, [p], 'p'), [], p.slug);

  const langs = (html, name, value) => elementsWith(html, name, value).map((el) => el.attrs.lang ?? null);
  const starminator = pageOf('starminator');
  for (const [name, value] of [['data-tagline'], ['data-detail', 'category']]) assert.deepEqual(langs(starminator, name, value), ['en'], name);
  // The alt text its sheet writes; without one, the site's, in the reader's language.
  assert.deepEqual([langs(pageOf('gremlin'), 'data-box'), langs(starminator, 'data-box')], [['en'], [null]]);
  const [gremlin, basilisk] = ['gremlin', 'basilisk'].map((slug) => pageInLanguage(pageOf(slug), 'fr'));
  assert.deepEqual([langs(gremlin, 'data-command'), langs(gremlin, 'data-cell', 'quantity'), langs(gremlin, 'data-entry-text')], [['en'], Array(4).fill('en'), Array(4).fill('en')]);
  assert.match(gremlin, /, 50 passes, <span lang="en"[^>]*>median<\/span>\. Chaque grandeur/);
  assert.match(gremlin, /data-field="passes"[^>]*>50 · <span lang="en"[^>]*>median<\/span><\/dd>/);
  for (const [name, value] of [['data-tagline'], ['data-detail', 'category'], ['data-command'], ['data-cell', 'quantity'], ['data-entry-text']]) assert.ok(langs(basilisk, name, value).every((lang) => lang === null), `${name}, by language`);
  assert.equal(elementsWith(basilisk, 'data-written').length, 0);
  // Names, and « Installation », the same word in the two languages of the site.
  for (const [name, value] of [['data-product-name'], ['data-label-name'], ['data-cell', 'reference'], ['data-field', 'machine'], ['data-section-title']]) assert.deepEqual([...new Set(langs(gremlin, name, value))], [null], name);
  assert.ok(elementsWith(gremlin, 'data-section-title').some((el) => el.inner === 'Installation'));

  // In a version of the page the sheet does not write: the language it is read in there.
  assert.deepEqual([memberLang('x'), memberLang('x', 'fr'), memberLang({ fr: 'x' }), memberLang({ en: 'x', fr: 'y' }, 'fr'), memberLang({ fr: 'x' }, 'en'), memberLang({ en: 'x', de: 'y' }, 'fr')], [{ lang: 'en' }, { lang: 'en' }, {}, {}, { lang: 'fr' }, { lang: 'en' }]);

  // The guard bites: a mark lost, one too many.
  const [s, g, b] = await Promise.all(['starminator', 'gremlin', 'basilisk'].map(product));
  const unmarked = (html, re) => mutant(html, re, (tag) => mutant(tag, ' lang="en"', ''));
  for (const [p, html, re] of [
    [s, unmarked(starminator, /<p\b[^>]*data-tagline[^>]*>/), /\(tagline\) is marked lang=null, its sheet writes it in \["en"\]/],
    [g, unmarked(pageOf('gremlin'), /<img\b[^>]*data-box[^>]*>/), /the alt text of the box of gremlin is marked lang=null, expected "en"/],
    [g, pageOf('gremlin').replaceAll(/<th scope="row" lang="en"/g, '<th scope="row"'), /« Decode time, 1 KB document » \(measurements\) is marked lang="fr"/],
    [g, pageOf('gremlin').replaceAll(/<span lang="en"[^>]*data-written[^>]*>([^<]*)<\/span>/g, '$1'), /the statistic "median" is not marked with its language in a sentence in "fr"/],
    [g, pageOf('gremlin').replaceAll(/<td lang="en"/g, '<td'), /\(fileStatus\) is marked lang="fr"/],
    [b, mutant(pageOf('basilisk'), 'lang="fr" data-lang-off>Adaptateur<', 'lang="de" data-lang-off>Adaptateur<'), /« Adaptateur » \(category\) is marked lang="de", its sheet writes it in \["en","fr"\]/],
  ]) assert.match(memberLangProblems(html, p, [p], 'p').join('\n'), re);
});

test('13. the full name of a licence is on the page, in sight: the software one beside its label, the hardware one under its short name; none is made up', () => {
  const details = (p, lang = 'en') => productPage({ ...BARE, ...p }, optionsIn(lang)).details.map((d) => [d.key, d.label, d.value, d.title ?? null]);
  const both = { license: { spdx_id: 'GPL-3.0', name: 'GNU General Public License v3.0' }, hardwareLicense: { title: 'Open Community License (OCL v1.1)' } };
  assert.deepEqual(details(both), [['software', 'Software licence', 'GNU General Public License v3.0', null], ['hardware', 'Hardware licence', 'OCL v1.1', 'Open Community License v1.1']]);
  assert.deepEqual(details(both, 'fr').map((d) => d[1]), ['Licence logicielle', 'Licence matérielle']);
  assert.deepEqual(details({ license: { spdx_id: 'NOASSERTION', name: 'Other' } }), [], 'a licence GitHub does not recognise has no name');
});

test('14. one run is said in the singular, several in the plural, in both languages', () => {
  const said = (runs, lang) => {
    const measurements = { illustrative: false, conditions: { machine: 'M', runs, statistic: 'median', date: '2026-01-01', commit: 'abcdef1' }, results: [{ quantity: 'Q', value: 1, unit: 's', protocol: { ref: 'P.md', url: 'https://x/P.md' }, comparison: null }] };
    return productPage({ ...BARE, measurements }, optionsIn(lang)).measurements.conditions.split('.')[0];
  };
  assert.deepEqual([1, 2].flatMap((runs) => ['en', 'fr'].map((lang) => said(runs, lang))), ['Measurement conditions: M, 1 pass, median', 'Conditions de mesure\u00a0: M, 1 passe, median', 'Measurement conditions: M, 2 passes, median', 'Conditions de mesure\u00a0: M, 2 passes, median']);
});

test('15. the install command is selected alone: the prompt and its blank cannot be, and nothing else is around the command, written once or by language', skip, () => {
  for (const [slug, lang, command] of [['gremlin', 'fr', 'pio pkg install --library "zurp-embedded/gremlin"'], ['basilisk', 'en', 'pio pkg install --library "zurp-embedded/basilisk"'], ['basilisk', 'fr', 'pio pkg install -l "zurp-embedded/basilisk"']]) {
    const html = pageOf(slug);
    const line = pageInLanguage(html, lang).match(/<pre class="screen command"[^>]*>([\s\S]*?)<\/pre>/)[1];
    const [prompt] = elementsWith(line, 'data-prompt');
    assert.equal(prompt.inner, '$ ');
    const text = line.replace(/<[^>]*>/g, '').replaceAll('&quot;', '"');
    assert.equal(text, `$ ${command}`);
    const cascade = cascadeOf(cssOf(html));
    const node = descendants(parseHtml(html)).find((n) => 'data-prompt' in n.attrs);
    for (const property of ['user-select', '-webkit-user-select']) assert.equal(cascade(node, [property], 390)?.value, 'none', property);
  }
});
