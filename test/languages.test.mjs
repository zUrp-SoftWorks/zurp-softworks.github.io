// The languages of zUrp SoftWorks's pages (zurp-o-matic 7ec8e70, ticket #57; the site's own texts,
// ticket #62), in the dist/ the build wrote from the simulator. Every text a page takes from the
// site's sources is written in English and in French (content/ and content/fr/, src/lib/translations.mjs
// SHOWN_TEXTS — test 10 enumerates them), so every page holds both, in groups of the engine's
// mechanism (zurp-o-matic/lang/page.mjs), English — the site's default, SITE_LANG — shown without
// JavaScript; its head holds the mechanism after the <title>; the button proposes them. Basilisk
// writes its tagline, its category and its three data in English and in French, and its manual's
// Overview in both: its page holds both languages of each. The inline script of the built page,
// played on a page made for the occasion, shows the reader's language — the one chosen with the
// button, else the browser's, else English —, and keeps the choice from page to page (test 3: a
// mutant of that order, made from the page's own script, is caught; test 11: what a French reader
// sees of the home page and of product pages, the style the script writes applied). The three data
// by language are judged language by language (src/lib/interpretation.mjs); a page is checked as the
// reader of each language sees it, the mechanism by scripts/lib/check-languages.mjs
// (langPageProblems), and no French shows without JavaScript (noScriptProblems, test 12).
//
// Run with `npm test`, after the build (the `## Test` sequence of CLAUDE.md builds first): without
// dist/, the tests that read it are skipped, saying so.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import yaml from 'js-yaml';

import { LANG_BOOT, LANG_STORAGE_KEY, LANG_STYLE } from '../zurp-o-matic/lang/page.mjs';
import { SNAPSHOT_CONTRACT, artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { readMarkdown, siteContent } from '../src/lib/content.mjs';
import { SHOWN_PROSE, SHOWN_TEXTS, siteTexts, translationProblems } from '../src/lib/translations.mjs';
import { catalogContent } from '../src/lib/vocabulary.mjs';
import { pageOptionsIn, productPage } from '../src/lib/sheet-page.mjs';
import { shelvesOf } from '../src/lib/shelves.mjs';
import { PAGE_FIELDS, frameProblems, homeProblems, productPageProblems } from '../scripts/lib/check-page.mjs';
import { SITE_LANG, SITE_LANGS, fixedOf, inLanguage, inSiteLangs, pageLangsOf, siteLangOf, versionsOf, withSiteLangs } from '../src/lib/languages.mjs';
import { sheetDataOf, withInterpretation } from '../src/lib/interpretation.mjs';
import { langPageProblems, noScriptProblems, pageInLanguage, pageLanguages, problemsInEachLanguage } from '../scripts/lib/check-languages.mjs';
import { elementsWith, outermost, treeOf } from '../scripts/lib/html.mjs';
import { STOCK, builds, catalog, withFeatured } from './support.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const SIM = join(ROOT, 'catalog-simulator');
const built = !existsSync(join(DIST, 'basilisk', 'index.html')) && 'no dist/: run the build first';

/** A sheet of the simulator, parsed. */
const sheet = (slug) => yaml.load(readFileSync(join(SIM, 'repos', slug, '9_Assets', 'zurp.yml'), 'utf8'));
const page = (slug) => readFileSync(join(DIST, slug, 'index.html'), 'utf8');
const homePage = () => readFileSync(join(DIST, 'index.html'), 'utf8');
/** The product pages of dist/, by slug. */
const productSlugs = () => readdirSync(DIST, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(DIST, d.name, 'index.html'))).map((d) => d.name);
/** The text of an HTML fragment: its tags left out, its entities of Astro decoded, its blanks folded. */
const text = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
/** The languages of each group of the mechanism in `html`. */
const groupLangs = (html) => [...html.matchAll(/\bdata-lang-group="([^"]+)"/g)].map((m) => m[1].split(' '));
/** Each version of a group of inline text in `html` — a <span> marked with its `lang` —: its language, whether it is hidden without JavaScript, its text. */
const spans = (html) => [...html.matchAll(/<span\b([^>]*\blang="([^"]+)"[^>]*)>([^<]*)<\/span>/g)].map((m) => [m[2], /\bdata-lang-off\b/.test(m[1]), text(m[3])]);
/** The inline script of the mechanism in the head of `html`. */
const scriptOf = (html) => {
  const head = html.slice(0, html.indexOf('</head>'));
  return [...head.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.startsWith(`(${LANG_BOOT})(window, `));
};

test('1. Basilisk\'s page holds its tagline and its category in English and in French, each in one group, English shown without JavaScript; the head holds the mechanism after the <title>, given the page\'s languages and English; the button proposes them; the meta description is English', { skip: built }, () => {
  const basilisk = sheet('basilisk');
  assert.deepEqual([Object.keys(basilisk.tagline), Object.keys(basilisk.category)], [['en', 'fr'], ['en', 'fr']], 'the simulator writes them by language');
  assert.equal(SITE_LANG, 'en', 'the default language of the site: English');
  const html = page('basilisk');
  assert.match(html, /<html lang="en"/, '<html lang> without JavaScript: the site\'s language');

  const tagline = html.match(/<p\b[^>]*data-tagline[^>]*>([\s\S]*?)<\/p>/)[1];
  assert.deepEqual(groupLangs(tagline), [['en', 'fr']], 'one group, both languages');
  assert.deepEqual(spans(tagline), [
    ['en', false, basilisk.tagline.en],
    ['fr', true, basilisk.tagline.fr],
  ], 'both values in the HTML, the French one hidden without JavaScript');
  const category = html.match(/<dd\b[^>]*data-detail="category"[^>]*>([\s\S]*?)<\/dd>/)[1];
  assert.deepEqual(spans(category), [
    ['en', false, 'Adapter'],
    ['fr', true, 'Adaptateur'],
  ]);

  // The head: the <title>, then the style and the script of the mechanism, with the page's languages.
  const head = html.slice(0, html.indexOf('</head>'));
  const title = head.indexOf('<title>');
  const style = head.indexOf(`<style>${LANG_STYLE}</style>`);
  const script = head.indexOf(`<script>(${LANG_BOOT})(window, `);
  assert.ok(title >= 0 && style > title && script > style, `the <title>, then the style, then the script (${title}, ${style}, ${script})`);
  assert.doesNotMatch(head.slice(script, head.indexOf('</script>', script)), /<script\b[^>]*\ssrc=/, 'inline, no request');
  const cfg = JSON.parse(scriptOf(html).slice(`(${LANG_BOOT})(window, `.length).replace(/\);\s*$/, ''));
  assert.deepEqual([cfg.langs, cfg.defaultLang], [['en', 'fr'], 'en']);
  assert.deepEqual(pageLanguages(html), ['en', 'fr'], 'the languages of the page');
  // The button: a native button per language of the page, English pressed without JavaScript, in a named <nav>.
  const choices = [...html.matchAll(/<button\b([^>]*\bdata-lang-choice="([^"]+)"[^>]*)>\s*([^<]*?)\s*<\/button>/g)].map((m) => [m[2], m[1].match(/aria-pressed="([^"]+)"/)[1], m[3]]);
  assert.deepEqual(choices, [['en', 'true', 'EN'], ['fr', 'false', 'FR']]);
  assert.match(html, /<nav class="lang-choices" aria-label="Language" data-lang-attrs="\{&quot;aria-label&quot;:\{&quot;en&quot;:&quot;Language&quot;,&quot;fr&quot;:&quot;Langue&quot;\}\}" data-langs>/, 'named in English without JavaScript, in French for a French reader');
  assert.equal(text(html.match(/<meta name="description" content="([^"]*)"/)[1]), basilisk.tagline.en, 'the meta description, which cannot change with the reader: English');
  assert.equal(fixedOf(basilisk.tagline), basilisk.tagline.en);
  assert.ok(!html.includes('[object Object]'));
});

test('2. every page holds the site\'s texts in English and in French — the home page and every product page, its sheet written once or by language —: a group of the mechanism per text, English shown without JavaScript, the button and the mechanism in its head; the home page holds the tagline of the product put forward in each language its sheet writes; a field written once stays one text', { skip: built }, () => {
  const home = homePage();
  // The product put forward: Basilisk, by language, unless content/site.yml `featured` chooses another.
  const { tagline } = sheet(elementsWith(home, 'data-home', 'new')[0].attrs['data-product']);
  const tile = home.match(/<p\b[^>]*data-new-tagline[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '';
  if (tagline?.en) {
    assert.deepEqual(groupLangs(tile), [['en', 'fr']]);
    assert.deepEqual(spans(tile), [['en', false, tagline.en], ['fr', true, tagline.fr]]);
  } else assert.deepEqual([groupLangs(tile), text(tile)], [[], tagline ?? '']);
  const slugs = productSlugs();
  assert.ok(slugs.includes('kraken') && slugs.includes('gremlin') && slugs.includes('chimera'));
  const [en, fr] = SITE_LANGS.map((lang) => siteContent(ROOT, lang));
  for (const [where, html] of [['index.html', home], ...slugs.map((slug) => [slug, page(slug)])]) {
    assert.deepEqual(pageLanguages(html), ['en', 'fr'], `${where}: the site's languages`);
    assert.ok(/data-lang-choice="en"/.test(html) && /data-lang-choice="fr"/.test(html), `${where}: the button`);
    assert.ok(html.includes(`<style>${LANG_STYLE}</style>`) && scriptOf(html), `${where}: the mechanism`);
    // The first datum of the foot, a text of the site: both languages, French hidden without JavaScript.
    const foot = html.slice(html.indexOf('data-footer'));
    assert.deepEqual(spans(foot)[0], ['en', false, en.footer.maker.label], where);
    assert.deepEqual(spans(foot)[1], ['fr', true, fr.footer.maker.label], where);
  }
  // A product written once: its fields once, as written — no group of their own.
  const kraken = page('kraken');
  assert.equal(versionsOf(sheet('kraken').tagline), null);
  assert.deepEqual(groupLangs(kraken.match(/<p\b[^>]*data-tagline[^>]*>([\s\S]*?)<\/p>/)[1]), [], 'Kraken\'s tagline, written once: no group');
  assert.equal(text(kraken.match(/<p\b[^>]*data-tagline[^>]*>([\s\S]*?)<\/p>/)[1]), sheet('kraken').tagline);
  assert.equal(text(kraken.match(/data-detail="category"[^>]*>([\s\S]*?)<\/dd>/)[1]), sheet('kraken').category, 'its category, once');
});

/**
 * The inline script of a page, played as a browser plays it, on a page made for the occasion: the
 * browser's languages, a storage shared between the pages of a visit, the button's choices. Returns
 * the language shown, the root's `lang`, and `click(lang)`, a click on a choice.
 */
function play(script, { languages, storage }) {
  const attributes = {};
  const root = { getAttribute: (n) => attributes[n] ?? null, setAttribute: (n, v) => (attributes[n] = String(v)) };
  const handlers = {};
  const button = (lang) => {
    const own = { 'data-lang-choice': lang };
    const b = { getAttribute: (n) => own[n] ?? null, setAttribute: (n, v) => (own[n] = String(v)), closest: () => b, own };
    return b;
  };
  const buttons = ['en', 'fr'].map(button);
  const doc = {
    documentElement: root,
    head: { appendChild: (c) => c },
    readyState: 'complete',
    createElement: () => ({ textContent: '' }),
    querySelector: () => null,
    querySelectorAll: (q) => (q === '[data-lang-choice]' ? buttons : []),
    addEventListener: (type, fn) => (handlers[type] = fn),
  };
  const localStorage = { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => (storage[k] = String(v)) };
  const api = runInNewContext(script, { window: { document: doc, navigator: { languages }, addEventListener() {}, localStorage } });
  return {
    shown: () => [api.lang(), attributes.lang, attributes['data-lang-shown']],
    pressed: () => buttons.map((b) => [b.own['data-lang-choice'], b.own['aria-pressed']]),
    click: (lang) => handlers.click({ target: buttons.find((b) => b.own['data-lang-choice'] === lang) }),
  };
}

/** The scenarios of the order: the browser's language, else English; a choice with the button prime over the browser, kept from page to page. */
function orderProblems(script, home) {
  const problems = [];
  const expect = (what, got, want) => JSON.stringify(got) !== JSON.stringify(want) && problems.push(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  expect('a browser announcing French', play(script, { languages: ['fr-FR', 'en'], storage: {} }).shown(), ['fr', 'fr', 'fr']);
  expect('a browser announcing German', play(script, { languages: ['de-DE'], storage: {} }).shown(), ['en', 'en', 'en']);
  expect('a browser announcing nothing', play(script, { languages: [], storage: {} }).shown(), ['en', 'en', 'en']);
  // A visit: a French browser, English chosen with the button; the choice primes, on this page and the next.
  const storage = {};
  const first = play(script, { languages: ['fr'], storage });
  first.click('en');
  expect('the choice of English with the button, on a French browser', first.shown(), ['en', 'en', 'en']);
  expect('the button pressed', first.pressed(), [['en', 'true'], ['fr', 'false']]);
  expect('the choice kept', storage[LANG_STORAGE_KEY], 'en');
  expect('the next page of the visit, on the same French browser', play(home, { languages: ['fr'], storage }).shown(), ['en', 'en', 'en']);
  // French chosen on an English browser: kept as well.
  expect('French chosen before, on an English browser', play(script, { languages: ['en-US'], storage: { [LANG_STORAGE_KEY]: 'fr' } }).shown(), ['fr', 'fr', 'fr']);
  return problems;
}

test('3. the script of the built page shows the reader\'s language: the browser\'s (French for fr-FR), else English; a choice with the button primes over the browser and is kept from page to page — the order button → browser → default; the mutants of that order, made from the page\'s own script, are caught', { skip: built }, () => {
  const script = scriptOf(page('basilisk'));
  const home = scriptOf(homePage());
  assert.ok(script && home, 'the mechanism on Basilisk\'s page and on the home page');
  assert.deepEqual(orderProblems(script, home), []);
  // The French version is the page's: a reader shown French reads Basilisk's French tagline.
  const fr = pageInLanguage(page('basilisk'), 'fr');
  assert.ok(text(fr).includes(sheet('basilisk').tagline.fr), 'the French tagline, read in French');
  // Mutants of the order, made from the page's own script: each is caught by the same scenarios.
  const chosen = '(langs.indexOf(s) >= 0 ? s : null) || preferred() || cfg.defaultLang';
  assert.ok(script.includes(chosen), 'the order of the engine, in the page');
  for (const [name, order] of [
    ['the browser before the button', 'preferred() || (langs.indexOf(s) >= 0 ? s : null) || cfg.defaultLang'],
    ['no browser', '(langs.indexOf(s) >= 0 ? s : null) || cfg.defaultLang'],
    ['no button', 'preferred() || cfg.defaultLang'],
  ]) {
    assert.notDeepEqual(orderProblems(script.replace(chosen, order), home.replace(chosen, order)), [], `the mutant « ${name} » is caught`);
  }
  // Another default than English given to the mechanism is caught too.
  assert.notDeepEqual(orderProblems(script.replace('"defaultLang":"en"', '"defaultLang":"fr"'), home), [], 'a default of French is caught');
});

test('4. one of the three optional data written by language is judged language by language: each that is right published in its table of languages, in the sheet\'s order; one that is wrong left out alone, named with its language; none left, the datum null; written once, as before', () => {
  const product = (data) => ({ origin: 'repository gizmo', repo: 'https://github.com/zUrp-SoftWorks/gizmo', ...data });
  const both = sheetDataOf(product({ installCommand: { fr: ' pio pkg install fr ', en: 'pio pkg install en' } }));
  assert.deepEqual([both.data.installCommand, both.problems], [{ fr: 'pio pkg install fr', en: 'pio pkg install en' }, []], 'every language, judged (trimmed), in its order');
  const status = sheetDataOf(product({ fileStatus: { fr: [{ state: 'done', text: 'Fait' }], de: [{ state: 'finished', text: 'Fertig' }] } }));
  assert.deepEqual(status.data.fileStatus, { fr: [{ state: 'done', text: 'Fait' }] }, 'the German entry, of no state, left out: its language too');
  assert.deepEqual(status.problems.map((p) => [p.kind, p.field, p.message]), [
    ['org-left-out', 'fileStatus', 'repository gizmo (9_Assets/zurp.yml): field `fileStatus.de`, entry 1: `state`: "finished" is not one of: done, in-progress, not-started, out-of-scope — not published'],
  ]);
  const none = sheetDataOf(product({ installCommand: { fr: '', en: 12 } }));
  assert.deepEqual([none.data.installCommand, none.problems.map((p) => p.message)], [null, [
    'repository gizmo (9_Assets/zurp.yml): field `installCommand.fr`: must be a non-empty text — not published',
    'repository gizmo (9_Assets/zurp.yml): field `installCommand.en`: must be a non-empty text — not published',
  ]], 'no language left: null');
  const once = sheetDataOf(product({ installCommand: 'pio pkg install' }));
  assert.deepEqual([once.data.installCommand, once.problems], ['pio pkg install', []], 'written once: as before');
});

test('5. a page read in one language (scripts/lib/check-languages.mjs): each group replaced by its version of that language, else the one shown without JavaScript; the languages of a page, those of its groups; the languages of a product page, those of its fields and of its tabs written in two', () => {
  const html = '<p>a<span data-lang-group="en fr"><span lang="en">A</span><span lang="fr" data-lang-off>B</span></span>c<div data-lang-group="de en"><div lang="de"><div>D</div></div><div lang="en" data-lang-off><div>E</div></div></div></p>';
  assert.deepEqual(pageLanguages(html), ['en', 'fr', 'de']);
  assert.equal(pageInLanguage(html, 'en'), '<p>aAc<div>E</div></p>');
  assert.equal(pageInLanguage(html, 'fr'), '<p>aBc<div>D</div></p>');
  assert.equal(pageInLanguage(html, 'ja'), '<p>aAc<div>D</div></p>', 'a language no group has: what each shows without JavaScript');
  assert.deepEqual(problemsInEachLanguage(html, (p) => (p.includes('B') ? ['B seen'] : [])), ['B seen (read in fr)']);
  assert.deepEqual(problemsInEachLanguage('<p>x</p>', (p, lang) => [String(lang)]), ['null'], 'a page written once: read once, as it is');
  // A « > » in a value, as a member may write it, ends no tag; an attribute the element has not is given to it.
  const marked = `<p data-x="a > b" data-lang-attrs="{&#34;title&#34;:{&#34;en&#34;:&#34;A > B&#34;,&#34;fr&#34;:&#34;B > A&#34;}}">c</p>`;
  assert.deepEqual(elementsWith(pageInLanguage(marked, 'fr'), 'data-x').map((n) => [n.attrs.title, n.attrs['data-x'], n.inner]), [['B > A', 'a > b', 'c']]);
  const tabs = (...langs) => [{ files: langs.map((lang) => ({ lang })) }];
  assert.deepEqual(pageLangsOf({ tagline: 'once' }, tabs('fr')), [], 'a tab in one language: one content, no language of the page');
  assert.deepEqual(pageLangsOf({ tagline: 'once' }, tabs('en', 'fr')), ['en', 'fr'], 'a tab in two');
  assert.deepEqual(pageLangsOf({ category: { fr: 'x', de: 'y' }, measurements: { en: {} } }, []), ['fr', 'de', 'en'], 'the fields, in their order');
});

test('6. Basilisk\'s three data by language (dist/): the install command, the measurements and the file status hold a version per language, English shown without JavaScript, each its language\'s words; the conditions\' sentence, its anchor and the blocks once', { skip: built }, () => {
  const html = page('basilisk');
  const command = html.match(/<code\b[^>]*data-command[^>]*>([\s\S]*?)<\/code>/)[1];
  assert.deepEqual(spans(command), [
    ['en', false, 'pio pkg install --library "zurp-embedded/basilisk"'],
    ['fr', true, 'pio pkg install -l "zurp-embedded/basilisk"'],
  ]);
  const conditions = html.match(/<p\b[^>]*data-conditions[^>]*>([\s\S]*?)<\/p>/)[1];
  assert.deepEqual(spans(conditions).map(([lang, off, said]) => [lang, off, /médiane/.test(said)]), [['en', false, false], ['fr', true, true]]);
  for (const [lang, words] of [['en', 'Focus travel, end to end'], ['fr', 'Course de mise au point, de bout en bout']]) {
    const reader = pageInLanguage(html, lang);
    assert.ok(reader.includes(words), `${lang}: its measurement`);
    assert.equal((reader.match(/\bdata-stamp[\s>=]/g) ?? []).length, 1, `${lang}: one stamp`);
    assert.equal((reader.match(/\bdata-entry[\s>=]/g) ?? []).length, 2, `${lang}: its two entries`);
  }
  assert.equal((html.match(/\bid="conditions"/g) ?? []).length, 1, 'one anchor of the conditions');
  for (const id of ['installation', 'measurements', 'status']) assert.equal((html.match(new RegExp(`<section\\b[^>]*\\bid="${id}"`, 'g')) ?? []).length, 1, `one section #${id}`);
});

test('7. the guard of the mechanism (langPageProblems): every built page passes; a page in two languages without its style, its script after the <title>, a script with a src, another default, a choice missing or not a <button>, a group showing French without JavaScript fails; a page without the French of the site\'s texts, or without its button, fails', { skip: built }, () => {
  assert.deepEqual(langPageProblems(homePage(), 'index.html'), [], 'the home page');
  for (const slug of productSlugs()) assert.deepEqual(langPageProblems(page(slug), slug), [], slug);
  const html = page('basilisk');
  const fails = (h, re) => assert.match(langPageProblems(h, 'p').join('\n'), re);
  fails(html.replace(`<style>${LANG_STYLE}</style>`, ''), /expected the engine's <style> \(LANG_STYLE\) once in its head/);
  const script = `<script>${scriptOf(html)}</script>`;
  fails(html.replace(script, '').replace('<title>', `${script}<title>`), /expected the engine's inline <script> \(LANG_BOOT\) once in its head, after its <title>/);
  fails(html.replace(script, '').replace('</body>', `${script}</body>`), /expected the engine's inline <script> \(LANG_BOOT\) once in its head/);
  fails(html.replace(script, script.replace('<script>', '<script src="/lang.js">')), /has a src: it is inline, it makes no request/);
  fails(html.replace('"defaultLang":"en"', '"defaultLang":"fr"'), /given the default "fr", the site's is "en"/);
  fails(html.replace(/<button\b[^>]*data-lang-choice="fr"[^>]*>[\s\S]*?<\/button>/, ''), /the choices of language are \["en"\], the page holds \["en","fr"\]/);
  fails(html.replace(/<button type="button"([^>]*data-lang-choice="fr"[^>]*)>([\s\S]*?)<\/button>/, '<span$1>$2</span>'), /the choice of fr is a <span>/);
  fails(html.replace('<span class="lang-version" lang="fr" data-lang-off>', '<span class="lang-version" lang="fr">').replace('<span class="lang-version" lang="en">', '<span class="lang-version" lang="en" data-lang-off>'), /shows \["fr"\] without JavaScript, expected "en"/);
  // Every page holds the languages of the site: Kraken's page — its sheet written once — reduced to
  // its English texts fails, and so does it without its button.
  const kraken = page('kraken');
  assert.deepEqual(langPageProblems(kraken, 'p'), []);
  fails(pageInLanguage(kraken, 'en'), /holds \[\], no version in en, fr: every page holds the site's texts in each language of the site \(en, fr\)/);
  fails(kraken.replace(/<nav class="lang-choices"[\s\S]*?<\/nav>/, ''), /the choices of language are \[\], the page holds \["en","fr"\]/);
  fails(kraken.replaceAll(/data-lang-group="en fr"/g, 'data-lang-group="en"').replaceAll(/<span class="lang-version" lang="fr" data-lang-off>[^<]*<\/span>/g, ''), /no version in fr/);
});

test('8. the snapshot the build wrote is of contract 16 (zurp-o-matic v1.2.0), Basilisk\'s tagline in it as the sheet writes it; the README kit of the site, from it: the organisation README writes Basilisk\'s tagline in both languages, in the sheet\'s order, never [object Object]; a tagline written once as before', { skip: built }, () => {
  const snapshot = JSON.parse(readFileSync(join(ROOT, '.zurp-catalog', 'remote.json'), 'utf8'));
  assert.equal(SNAPSHOT_CONTRACT, 16);
  assert.equal(snapshot.contract, 16, 'the snapshot of the build: contract 16');
  assert.deepEqual(snapshot.products.find((p) => p.slug === 'basilisk').tagline, sheet('basilisk').tagline, 'a table of languages, kept as written');
  const out = mkdtempSync(join(tmpdir(), 'zurp-kit-'));
  try {
    execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--root', ROOT, '--out', out], { cwd: ROOT, stdio: 'pipe' });
    const org = readFileSync(join(out, 'profile', 'README.md'), 'utf8');
    const html = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const basilisk = sheet('basilisk');
    const line = org.split('\n').find((l) => l.includes('>Basilisk</a>'));
    assert.ok(line, 'Basilisk\'s line');
    assert.ok(line.includes(`${html(basilisk.tagline.en)} / ${html(basilisk.tagline.fr)}`), `both languages, joined, in the sheet's order:\n${line}`);
    assert.ok(org.includes(html(sheet('kraken').tagline)), 'written once: as before');
    assert.ok(!org.includes('[object Object]'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('9. the guard of a product page read in each language (scripts/lib/check-page.mjs): Basilisk\'s built page passes, a version per language of its category, install command, measurements and file status, its blocks and anchors once; a French version wrong is caught in French only, a language missing is caught', { skip: built }, async () => {
  const { products } = await loadBuiltCatalog({ root: ROOT });
  const basilisk = withInterpretation(products.find((p) => p.slug === 'basilisk'), (sha256) => readFileSync(artifactFile(ROOT, sha256)));
  assert.deepEqual(basilisk.category, { en: 'Adapter', fr: 'Adaptateur' });
  assert.deepEqual(['measurements', 'fileStatus', 'installCommand'].map((k) => Object.keys(basilisk[k])), [['en', 'fr'], ['en', 'fr'], ['en', 'fr']], 'the three data, judged, by language');
  const options = (lang) => pageOptionsIn(ROOT, lang);
  const problems = (h) => productPageProblems(h, basilisk, options).join('\n');
  const html = page('basilisk');
  assert.equal(problems(html), '', 'as the catalog says, in each language');
  const count = (re) => (html.match(re) ?? []).length;
  for (const part of ['data-contents', 'data-measurements', 'data-file-status', 'data-command', 'data-conditions']) assert.equal(count(new RegExp(`\\s${part}[\\s>=]`, 'g')), 1, `${part}: once`);
  for (const [part, n] of [['data-stamp', 2], ['data-measure', 2], ['data-entry', 4]]) assert.equal(count(new RegExp(`\\s${part}[\\s>=]`, 'g')), n, `${part}: one per language`);
  assert.match(problems(html.replace('>Adaptateur<', '>Adapteur<')), /its details are \[\["category","Adapteur"\],.*expected \[\["category","Adaptateur"\],.*\(read in fr\)/);
  // A word of the site in French wrong: caught in French only.
  const label = problems(html.replace('>Statut<', '>Status<'));
  assert.match(label, /its shelf label names its data .*"Status".* \(read in fr\)/);
  assert.doesNotMatch(label, /\(read in en\)/);
  assert.match(problems(html.replace('Mise au point et ouverture pilotées par USB.', 'Autre chose.')), /its file status says .* \(read in fr\)/);
  assert.match(problems(html.replace('pio pkg install -l', 'pio pkg install -x')), /\[data-command\] says .* \(read in fr\)/);
  const quantity = problems(html.replace('Course de mise au point, de bout en bout', 'Course'));
  assert.match(quantity, /\(read in fr\)/);
  assert.doesNotMatch(quantity, /\(read in en\)/, 'the English reader sees the English version, intact');
  assert.match(problems(html.replaceAll(/data-lang-group="en fr"/g, 'data-lang-group="en"')), /holds no version in fr, which its sheet writes/);
});

// 10 -----------------------------------------------------------------------------------------------
/** The template of an .astro file: what follows its frontmatter, its <style>, <script> and comments left out. */
const templateOf = (source) => {
  const parts = source.split(/^---\s*$/m);
  return parts.slice(2).join('---').replace(/<style\b[\s\S]*?<\/style>/g, '').replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');
};
/**
 * The words a template writes itself: each run of text between a tag or an expression and the next
 * (`>` or `}` … `<` or `{`) that holds a letter and none of the tokens of the code around JSX
 * (`(`, `)`, `?`, `&&`, `||`, `;`) nor of an attribute (`=`) — a heuristic, which reads the templates of this site.
 */
const wordsOf = (template) => [...template.matchAll(/[>}]([^<>{}]*)(?=[<{])/g)].map((m) => m[1].trim()).filter((w) => /\p{L}/u.test(w) && !/[()?;=]|&&|\|\|/.test(w));
const astroFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? astroFiles(join(dir, d.name)) : d.name.endsWith('.astro') ? [join(dir, d.name)] : []));

test('10. every text a page takes from the site\'s sources is written in English and in French: each text of content/site.yml, content/catalog.yml and content/licences.yml is one a page shows (SHOWN_TEXTS), its French in content/fr/, or one it does not, said why (UNSHOWN_TEXTS); the pitch in content/fr/home/pitch.md; no word written in a template of src/; a French text missing, or one no page shows, fails, named', () => {
  for (const rel of Object.keys(SHOWN_TEXTS)) {
    const { shown, unshown, unclassified } = siteTexts(rel, ROOT);
    assert.deepEqual(unclassified.map((t) => t.at), [], `${rel}: every text said shown on a page or not (SHOWN_TEXTS, UNSHOWN_TEXTS)`);
    assert.ok(shown.length > 0 && unshown.every((t) => t.why.trim()), rel);
    for (const lang of SITE_LANGS.filter((l) => l !== SITE_LANG)) assert.deepEqual(translationProblems(rel, lang, ROOT), [], `content/${lang}/${rel}`);
  }
  const shownAt = (rel) => siteTexts(rel, ROOT).shown.map((t) => t.at);
  // The texts a reader of the pages reads, among them.
  for (const at of ['header.homeLabel', 'header.subtitle', 'footer.maker.label', 'footer.maker.phrase', 'footer.restocked.rev', 'footer.stock.label', 'languages.label', 'home.newTitle', 'home.tellMore', 'home.catalogTitle', 'home.moreTitle', 'home.moreText', 'home.sticker', 'home.carton', 'label.noLicence', 'label.noRelease', 'label.amount', 'box.alt', 'box.provisional', 'product.information', 'product.copy', 'product.soon', 'product.source', 'product.measurements.illustrative', 'product.fileStatus.title', 'product.manual.label', 'product.manual.tabs[usage].title', 'product.manual.fallback.fr']) {
    assert.ok(shownAt('site.yml').includes(at), `site.yml: ${at} is shown, and written in French`);
  }
  assert.deepEqual(shownAt('catalog.yml'), ['sections[software].title', 'statuses.wip.label', 'statuses.future.label', 'statuses.released.label']);
  assert.deepEqual(shownAt('licences.yml'), ['software.unrecognised', 'hardware.unrecognised']);
  // What stays English, on purpose: the name, the <title>, the meta description, the README kit's, the images'.
  for (const at of ['name', 'tagline', 'description', 'product.title', 'signature']) assert.ok(!shownAt('site.yml').includes(at), at);
  // Read in French: the French of each text a page shows, the rest the English file's.
  const [en, fr] = SITE_LANGS.map((lang) => siteContent(ROOT, lang));
  // The table of the texts of the charter, written here by hand, in both languages.
  const of = (x) => [x.home.catalogTitle, x.home.newTitle, x.home.tellMore, x.product.information, x.product.manual.label, x.product.copy, x.product.source, x.product.soon, x.home.moreTitle, x.home.moreText, x.label.noLicence, x.label.noRelease, x.label.amount];
  assert.deepEqual(of(en), ['Software department', 'New on the shelf', 'Tell me more!', 'Product information', "User's manual", 'Get your copy', 'Source code included', 'Coming to a shelf near you', 'More software', 'Shelf space reserved for future releases.', 'NONE', 'No release', '$0.00']);
  assert.deepEqual(of(fr), ['Rayon logiciels', 'Nouveau en rayon', 'Dites-m’en plus\u00a0!', 'Fiche produit', 'Mode d’emploi', 'Prenez votre exemplaire', 'Code source inclus', 'Bientôt dans votre rayon', 'Autres logiciels', 'Emplacement réservé aux prochaines sorties.', 'NONE', 'Aucune version', '$0.00']);
  assert.deepEqual([fr.name, fr.tagline, fr.description, fr.product.title, fr.org.url], [en.name, en.tagline, en.description, en.product.title, en.org.url], 'names, tagline of the README, address, <title> and meta description: English');
  assert.deepEqual(catalogContent(ROOT, 'fr').sections.map((s) => s.id), catalogContent(ROOT).sections.map((s) => s.id), 'the sections keep their ids and order');
  for (const rel of SHOWN_PROSE) assert.ok(readMarkdown(rel, ROOT, 'fr').trim() && readMarkdown(rel, ROOT, 'fr') !== readMarkdown(rel, ROOT), `content/fr/${rel}`);

  // A copy of content/ whose French misses a text, or writes one no page shows: named, and the build's reader fails.
  const root = mkdtempSync(join(tmpdir(), 'zurp-content-'));
  try {
    cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
    const frSite = join(root, 'content', 'fr', 'site.yml');
    const written = readFileSync(frSite, 'utf8');
    writeFileSync(frSite, written.replace('  newTitle: Nouveau en rayon\n', ''));
    assert.deepEqual(translationProblems('site.yml', 'fr', root), ['`home.newTitle` missing']);
    assert.throws(() => siteContent(root, 'fr'), /content\/fr\/site\.yml: `home\.newTitle` missing/);
    writeFileSync(frSite, `${written}name: zUrp Embarqué\n`);
    assert.deepEqual(translationProblems('site.yml', 'fr', root), ['`name` is no text a page shows in content/site.yml (SHOWN_TEXTS)']);
    const frCatalog = join(root, 'content', 'fr', 'catalog.yml');
    writeFileSync(frCatalog, readFileSync(frCatalog, 'utf8').replace('    title: SoftWare\n', ''));
    assert.deepEqual(translationProblems('catalog.yml', 'fr', root), ['`sections[software].title` missing']);
    rmSync(join(root, 'content', 'fr', 'home', 'pitch.md'));
    assert.throws(() => readMarkdown('home/pitch.md', root, 'fr'), /missing file content\/fr\/home\/pitch\.md/);
    // The setting `featured` (a slug) is no text a page shows: said so, and not to write in French.
    const enSite = join(root, 'content', 'site.yml');
    writeFileSync(enSite, withFeatured(readFileSync(enSite, 'utf8'), 'starminator'));
    assert.deepEqual(siteTexts('site.yml', root).unclassified, []);
    assert.ok(siteTexts('site.yml', root).unshown.some((t) => t.at === 'featured'));
    // A text added to an English file and said neither shown nor not: unclassified.
    writeFileSync(join(root, 'content', 'site.yml'), `${readFileSync(join(root, 'content', 'site.yml'), 'utf8')}\nfootnote: A new text.\n`);
    assert.deepEqual(siteTexts('site.yml', root).unclassified.map((t) => t.at), ['footnote']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }

  // No word of the site written in a template of src/: every text a page shows comes from content/.
  const offenders = [];
  for (const file of astroFiles(join(ROOT, 'src'))) {
    const template = templateOf(readFileSync(file, 'utf8'));
    for (const w of wordsOf(template)) offenders.push(`${file.slice(ROOT.length + 1)}: « ${w} »`);
    for (const m of template.matchAll(/\s(alt|title|aria-label|placeholder)="([^"]*)"/g)) if (/\p{L}/u.test(m[2])) offenders.push(`${file.slice(ROOT.length + 1)}: ${m[1]}="${m[2]}"`);
  }
  assert.deepEqual(offenders, [], 'a word written in a template');
  // The scan bites: a word and a name written in a template are found.
  const planted = templateOf(readFileSync(join(ROOT, 'src', 'components', 'LangChoice.astro'), 'utf8')).replace('{c.name}', '{c.name} language').replace('</nav>', '<span>Choose</span></nav>');
  assert.deepEqual(wordsOf(planted), ['language', 'Choose']);
});

// 11 -----------------------------------------------------------------------------------------------
const OPEN_TAG = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi;
const ATTR = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const attrsOf = (t) => Object.fromEntries([...t.matchAll(ATTR)].map((a) => [a[1].toLowerCase(), a[2] ?? a[3] ?? a[4] ?? '']));
const decodeAttr = (v) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const encodeAttr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The rules of the mechanism's styles this test reads: `html` marked or not, a group having or lacking a language, its versions hidden (`data-lang-off`, or not of a language). */
const RULE = /^html(?::not\(\[([\w-]+)\]\)|\[([\w-]+)\]) \[([\w-]+)(?:~="([^"]+)")?\](?::not\(\[([\w-]+)~="([^"]+)"\]\))? > (?:\[([\w-]+)\]|:not\(\[lang="([^"]+)"\]\))$/;
/** Each rule of `css` as a predicate (root, group, version) → hidden; a rule of another form fails the test: it would not be read. */
function hidesOf(css) {
  return css.split('}').map((r) => r.trim()).filter(Boolean).map((rule) => {
    const [selector, declarations] = rule.split('{');
    assert.equal(declarations.replace(/\s/g, ''), 'display:none!important', rule);
    const m = RULE.exec(selector.trim());
    assert.ok(m, `a rule of the mechanism this test reads: ${selector}`);
    const [, rootLacks, rootHas, groupAttr, groupHas, lacksAttr, groupLacks, versionAttr, versionNotLang] = m;
    const langsOf = (group, attr) => (group[attr] ?? '').split(/\s+/).filter(Boolean);
    return (root, group, version) =>
      (rootLacks ? !(rootLacks in root) : rootHas in root) &&
      groupAttr in group &&
      (groupHas === undefined || langsOf(group, groupAttr).includes(groupHas)) &&
      (groupLacks === undefined || !langsOf(group, lacksAttr).includes(groupLacks)) &&
      (versionAttr ? versionAttr in version : version.lang !== versionNotLang);
  });
}

/**
 * The inner HTML of `el`, each group in it replaced by that of the versions `kept` keeps, in their order, down the
 * groups they hold: what a browser shows of the groups once a style hides the others.
 */
function groupsKept(el, kept) {
  let out = '';
  let pos = el.open;
  for (const g of outermost(el, 'data-lang-group')) {
    out += el.html.slice(pos, g.at) + outermost(g, 'lang').filter((v) => kept(g.attrs, v.attrs)).map((v) => groupsKept(v, kept)).join('');
    pos = g.end;
  }
  return out + el.html.slice(pos, el.close);
}

/**
 * A built page in a browser: its own inline script played (or not: `script: false`) on a page made
 * for the occasion — the browser's languages, a storage shared by the pages of a visit, the elements
 * the script reads (the choices of the button, the elements of an attribute written by language) —,
 * then the page as the reader sees it: the engine's <style> of the head and the style the script
 * wrote applied to the groups (groupsKept), the attributes the script set written in. `click(lang)`
 * chooses with the button.
 */
function browse(html, { languages = [], storage = {}, script = true } = {}) {
  const head = html.slice(0, html.indexOf('</head>'));
  const own = [...head.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).filter((css) => css === LANG_STYLE);
  assert.equal(own.length, 1, 'the engine\'s <style> in the head');
  const root = {};
  const styles = [];
  const handlers = {};
  const element = (attrs) => ({ attrs, getAttribute: (n) => attrs[n] ?? null, setAttribute: (n, v) => (attrs[n] = String(v)), closest() { return this; } });
  const tags = [...html.matchAll(OPEN_TAG)].map((m) => ({ at: m.index, end: m.index + m[0].length, name: m[1], el: element(Object.fromEntries(Object.entries(attrsOf(m[2])).map(([k, v]) => [k, decodeAttr(v)]))) }));
  const buttons = tags.filter((t) => 'data-lang-choice' in t.el.attrs).map((t) => t.el);
  const valued = tags.filter((t) => 'data-lang-attrs' in t.el.attrs);
  const doc = {
    documentElement: { getAttribute: (n) => root[n] ?? null, setAttribute: (n, v) => (root[n] = String(v)) },
    head: { appendChild: (c) => c },
    readyState: 'complete',
    createElement: () => {
      const style = { textContent: '' };
      styles.push(style);
      return style;
    },
    querySelector: () => null,
    querySelectorAll: (q) => (q === '[data-lang-choice]' ? buttons : q === '[data-lang-attrs]' ? valued.map((t) => t.el) : []),
    addEventListener: (type, fn) => (handlers[type] = fn),
  };
  const api = script
    ? runInNewContext(scriptOf(html), { window: { document: doc, navigator: { languages }, addEventListener() {}, localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => (storage[k] = String(v)) } } })
    : null;
  const view = () => {
    const hides = hidesOf([...own, ...styles.map((s) => s.textContent)].join(''));
    // The attributes the script set, written in their tags.
    let out = '';
    let pos = 0;
    for (const t of valued) {
      const text = Object.entries(t.el.attrs).map(([k, v]) => ` ${k}="${encodeAttr(v)}"`).join('');
      out += `${html.slice(pos, t.at)}<${t.name}${text}>`;
      pos = t.end;
    }
    out += html.slice(pos);
    return groupsKept(treeOf(out), (group, version) => !hides.some((hidden) => hidden(root, group, version)));
  };
  return {
    lang: () => (api ? api.lang() : null),
    root: () => ({ ...root }),
    view,
    click: (lang, nth = 0) => handlers.click({ target: buttons.filter((b) => b.attrs['data-lang-choice'] === lang)[nth] }),
    pressed: () => buttons.map((b) => [b.attrs['data-lang-choice'], b.attrs['aria-pressed']]),
  };
}

/** The built catalog, with the site's interpretation, by slug. */
const builtProducts = async () => Object.fromEntries((await catalog()).map((p) => [p.slug, p]));

/**
 * The problems of `seen`, a page as its reader sees it, against the site's texts in `lang`: its frame,
 * and the home page's shelves or the product, as the guards of check-dist read them, in that language.
 */
function readerProblems(seen, lang, product, all) {
  const where = product ? product.slug : 'index.html';
  const site = siteContent(ROOT, lang);
  const problems = frameProblems(seen, where, { home: !product, site, pitch: readMarkdown('home/pitch.md', ROOT, lang).trim(), builds: builds(), engineHref: null, stock: STOCK });
  const options = pageOptionsIn(ROOT, lang);
  if (product) return [...problems, ...productPageProblems(seen, inLanguage(product, lang, PAGE_FIELDS), options)];
  const products = all.map((p) => inLanguage(p, lang, PAGE_FIELDS));
  return [...problems, ...homeProblems(seen, { products, shelves: shelvesOf(catalogContent(ROOT, lang).sections, products), site, options })];
}

test('11. a French reader sees the site in French (the script of the built page played, the style it writes applied): the home page, its frame and its shelves; the page of a product — its sheet written once, by language, its own poster without an alt text, no poster —; without JavaScript, all in English; a choice with the button primes over the browser and is kept from page to page; a French version taken out of the page is caught', { skip: built }, async () => {
  const bySlug = await builtProducts();
  const all = Object.values(bySlug);
  const pages = [['index.html', homePage(), null], ...['kraken', 'basilisk', 'gremlin', 'wyvern', 'berserker', 'starminator'].map((slug) => [slug, page(slug), bySlug[slug]])];
  for (const [where, html, product] of pages) {
    const french = browse(html, { languages: ['fr-FR', 'fr', 'en'] });
    assert.equal(french.lang(), 'fr', where);
    assert.deepEqual([french.root().lang, french.root()['data-lang-shown']], ['fr', 'fr'], where);
    assert.deepEqual(readerProblems(french.view(), 'fr', product, all), [], `${where}, a French browser`);
    for (const [who, options] of [['an English browser', { languages: ['en-GB'] }], ['a German browser: English', { languages: ['de-DE'] }], ['without JavaScript: English', { script: false }]]) {
      assert.deepEqual(readerProblems(browse(html, options).view(), 'en', product, all), [], `${where}, ${who}`);
    }
  }
  // The French words, seen: a few written here by hand. An attribute's English version stays in the
  // store of the mechanism (`data-lang-attrs`), which no reader sees.
  const shown = (html) => browse(html, { languages: ['fr'] }).view().replace(/\sdata-lang-attrs="[^"]*"/g, '');
  const seen = shown(homePage());
  for (const words of ['Notre labeur. Votre bonheur.', 'Nouveau en rayon', 'Rayon logiciels', '>Fabricant<', '>Réassort<', 'Emplacement réservé aux prochaines sorties.', '>On a tout refait.<', '>Encore.<']) assert.ok(seen.includes(words), words);
  for (const words of ['Our pain.', 'Software department', '>Maker<', '>Restocked<', 'Rewritten from scratch.', 'Again.']) assert.ok(!seen.includes(words), `no ${words}`);
  const starminator = shown(page('starminator'));
  for (const words of ['>NONE<', '>Aucune version<', '>En chantier<', '>Fiche produit<', '>Bientôt dans votre rayon<', '>Code source inclus ','alt="La boîte de Starminator"']) assert.ok(starminator.includes(words), words);

  // The button primes over the browser, and the choice is kept from page to page.
  const storage = {};
  const visit = browse(page('kraken'), { languages: ['fr'], storage });
  visit.click('en');
  assert.equal(visit.lang(), 'en');
  assert.deepEqual(readerProblems(visit.view(), 'en', bySlug.kraken, all), [], 'English chosen on a French browser');
  assert.equal(storage[LANG_STORAGE_KEY], 'en');
  assert.deepEqual(readerProblems(browse(homePage(), { languages: ['fr'], storage }).view(), 'en', null, all), [], 'the next page of the visit: English');
  assert.deepEqual(readerProblems(browse(page('gremlin'), { languages: ['en-US'], storage: { [LANG_STORAGE_KEY]: 'fr' } }).view(), 'fr', bySlug.gremlin, all), [], 'French chosen before, on an English browser');

  // A French version taken out of the page: the French reader sees no title, or the English word — caught.
  const noTitle = homePage().replaceAll('<span class="lang-version" lang="fr" data-lang-off>Rayon logiciels</span>', '');
  assert.match(readerProblems(browse(noTitle, { languages: ['fr'] }).view(), 'fr', null, all).join('\n'), /the part catalog is titled \[""\], expected "Rayon logiciels"/);
  const noLabel = page('kraken').replace('>En chantier<', '>WIP<');
  assert.notEqual(noLabel, page('kraken'));
  assert.match(readerProblems(browse(noLabel, { languages: ['fr'] }).view(), 'fr', bySlug.kraken, all).join('\n'), /its shelf label says .*\["status","WIP"\].*expected .*\["status","En chantier"\]/);
  const noAlt = page('wyvern').replaceAll('La boîte de Wyvern', 'The box of Wyvern');
  assert.notEqual(noAlt, page('wyvern'));
  assert.match(readerProblems(browse(noAlt, { languages: ['fr'] }).view(), 'fr', bySlug.wyvern, all).join('\n'), /the alt text of its box is "The box of Wyvern", expected "La boîte de Wyvern"/);
});

// 12 -----------------------------------------------------------------------------------------------
test('12. no French without JavaScript (scripts/lib/check-languages.mjs, noScriptProblems): every built page passes — Basilisk\'s Setup, a tab only written in French, outside the groups —; a French version not hidden, the engine\'s <style> gone, <html lang="fr">, or an attribute in French as served fails', { skip: built }, () => {
  for (const [where, html] of [['index.html', homePage()], ...productSlugs().map((slug) => [slug, page(slug)])]) assert.deepEqual(noScriptProblems(html, where), [], where);
  const kraken = page('kraken');
  const fails = (h, re) => assert.match(noScriptProblems(h, 'p').join('\n'), re);
  fails(kraken.replace('<span class="lang-version" lang="fr" data-lang-off>Statut</span>', '<span class="lang-version" lang="fr">Statut</span>'), /the group "en fr" \(« Status Statut »\) shows \["en","fr"\] without JavaScript, expected its English version alone/);
  fails(kraken.replace(`<style>${LANG_STYLE}</style>`, ''), /its head has not the engine's <style> \(LANG_STYLE\)/);
  fails(kraken.replace('<html lang="en"', '<html lang="fr"'), /<html lang="fr">, expected "en"/);
  fails(kraken.replace('aria-label="Language"', 'aria-label="Langue"'), /a <nav>'s aria-label is "Langue" without JavaScript, expected its English "Language"/);
  // Without English, the first language it writes: what the mechanism shows without JavaScript.
  const link = (href) => kraken.replace('</main>', `<a href="${href}" data-lang-attrs="{&quot;href&quot;:{&quot;de&quot;:&quot;#a&quot;,&quot;fr&quot;:&quot;#b&quot;}}">x</a></main>`);
  assert.deepEqual(noScriptProblems(link('#a'), 'p'), []);
  fails(link('#b'), /a <a>'s href is "#b" without JavaScript, expected its first "#a"/);
});

// 13 -----------------------------------------------------------------------------------------------
test('13. the site\'s texts in every language of the site as one value (inSiteLangs): a text the same in each stays one, a text that differs a table of languages, lists and mappings item by item; a language the site does not write reads English', () => {
  assert.deepEqual(SITE_LANGS, ['en', 'fr']);
  const v = inSiteLangs((lang) => ({ name: 'Kraken', label: lang === 'en' ? 'STATUS' : 'STATUT', motto: lang === 'en' ? ['Measured.', 'Filed.'] : ['Mesuré.', 'Filed.'], n: 2, tagline: { en: 'a', fr: 'b' } }));
  assert.deepEqual(v, { name: 'Kraken', label: { en: 'STATUS', fr: 'STATUT' }, motto: [{ en: 'Measured.', fr: 'Mesuré.' }, 'Filed.'], n: 2, tagline: { en: 'a', fr: 'b' } });
  assert.deepEqual(versionsOf(v.label).versions.map((x) => [x.lang, x.shown]), [['en', true], ['fr', false]], 'English shown without JavaScript');
  assert.deepEqual(inSiteLangs((lang) => (lang === 'en' ? ['a'] : ['a', 'b'])), { en: ['a'], fr: ['a', 'b'] }, 'lists of another length: a table');
  assert.deepEqual([siteLangOf('fr'), siteLangOf('de'), siteLangOf(null)], ['fr', 'en', 'en']);
  assert.deepEqual(withSiteLangs(['fr', 'de']), ['en', 'fr', 'de']);
  // The page's texts of a product in French: its sections titled by content/fr/site.yml.
  const fr = productPage({ name: 'X', status: 'wip', slug: 'x', repo: 'https://x', release: null, measurements: null, fileStatus: [{ state: 'done', text: 't' }], manual: null }, pageOptionsIn(ROOT, 'fr'));
  assert.deepEqual([fr.blocks.map((b) => b.title), fr.label.fields.map((f) => [f.label, f.value])], [['État du dossier'], [['Licence', 'NONE'], ['Version', 'Aucune version'], ['Statut', 'En chantier'], ['Prix', '$0.00']]]);
});
