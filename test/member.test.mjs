// What a member writes in its sheet or its manual never keeps the site from being published: it is
// published as written, and what is wrong in it is said by the catalog's report. On one copy of the site,
// a build being what the suite has of dearest, every text that once made scripts/check-dist.mjs fail; then,
// in the dist/ it wrote, defects of the site itself, which it still refuses. The anchors, heading by
// heading: test 2, without a build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { catalogReport } from '../zurp-o-matic/catalog/report.mjs';
import { pageInLanguage } from '../scripts/lib/check-languages.mjs';
import { elementsWith } from '../scripts/lib/html.mjs';
import { manualHtml, manualProblems } from '../src/lib/manual.mjs';
import { ASTRO, mutant, offered, withFeatured, withSite } from './support.mjs';

// Starminator: not put forward, its tagline and its category in English and in German, an arrow in its name,
// signs of HTML in its texts, the motto of the site as its category in German, a measurement whose quantity, a
// link, holds an arrow in each language, and a manual. Berserker: no poster, an alt text in Spanish all the same, a section and a status of its own. Kraken: put forward.
const SHEET = `name: Starminator ↗
tagline: { en: 'A low-tech sky, set in Black Ops One.', de: 'Ein Low-Tech-Himmel.' }
category: { en: Bureau of Measures, de: Our pain. Your gain. }
section: software
status: wip
poster: starminator.webp
posterAlt: 'The box -> the "sky".'
installCommand: npm install <package>
measurements:
  en: &measured
    conditions: { machine: Raspberry Pi 5, runs: 20, statistic: median, date: 2026-11-25, commit: 'a1b2c3d' }
    results:
      - { quantity: Boot time ↗ cold, value: 180, unit: ms, protocol: 'BENCHMARKS.md#boot' }
  fr:
    <<: *measured
    results:
      - { quantity: Démarrage à froid ↗, value: 180, unit: ms, protocol: 'BENCHMARKS.md#boot' }
`;
const USAGE_EN = `## Usage

Low-tech, by the Bureau of Measures, in IBM Plex Sans.

[Install it](#installation), [again](#installation-1), [the command](#Installation), [elsewhere ↗](https://example.org/), [**there** \`↗\` &nearr;](https://example.org/there), [setup](setup.en.md), [the top](#), [lost](#nowhere).

## Installation

One.

## Installation

Two: [this tab](#usage), [the other](#setup).
`;
const USAGE_FR = `## Installation

[Étapes](#étapes), [installation](#installation), [perdu](#disparu).

## Étapes

Une.
`;
// Written in one language: every reader reads it, Usage in theirs.
const SETUP_EN = `## Installation

[again](usage.en.md#installation-1), [étapes](usage.fr.md#étapes), [the top](usage.en.md#top), [lost](usage.en.md#étapes).
`;
const hrefsOf = (html) => [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => decodeURIComponent(m[1]));

test('1. words of another style, a tagline and a category in one more language, an alt text without its poster, links to a heading and to nowhere, an arrow in a link, a name or a quantity, a sign of HTML in a text: check-dist passes, each page offers the languages it holds, each link leads to its heading in the language read, the report names what leads nowhere; and a defect of the site is refused still', { timeout: 300_000 }, async () => {
  await withSite(['kraken', 'starminator', 'berserker'], async (root, run, play) => {
    const yml = join(root, 'content', 'site.yml');
    writeFileSync(yml, withFeatured(readFileSync(yml, 'utf8'), 'kraken'));
    const assets = (repo) => join(root, 'catalog-simulator', 'repos', repo, '9_Assets');
    writeFileSync(join(assets('starminator'), 'zurp.yml'), SHEET);
    mkdirSync(join(assets('starminator'), 'manual'));
    for (const [file, text] of [['usage.en.md', USAGE_EN], ['usage.fr.md', USAGE_FR], ['setup.en.md', SETUP_EN]]) writeFileSync(join(assets('starminator'), 'manual', file), text);
    const berserker = join(assets('berserker'), 'zurp.yml');
    const edits = [[/^posterAlt: >-\n(?: {2}.*\n)+/m, 'posterAlt: { en: The berserker., es: El berserker. }\n'], [/^section: \w+/m, 'section: gadgets'], [/^status: \w+/m, 'status: retired']];
    writeFileSync(berserker, edits.reduce((sheet, [from, to]) => mutant(sheet, from, to), readFileSync(berserker, 'utf8')));

    run(ASTRO, 'build');
    run('scripts/check-dist.mjs');

    const file = (page) => join(root, 'dist', page, 'index.html');
    const html = (page) => readFileSync(file(page), 'utf8');
    assert.deepEqual(['', 'kraken', 'berserker', 'starminator'].map((page) => offered(html(page))), [['en', 'fr'], ['en', 'fr'], ['en', 'fr'], ['en', 'fr', 'de']]);
    // A section and a status the site has no word for, as the sheet writes them: in English; the site's own, not marked.
    assert.deepEqual(elementsWith(html(''), 'data-shelf-title').map((el) => el.attrs.lang ?? null), [null, 'en']);
    assert.deepEqual(['berserker', 'kraken'].map((slug) => elementsWith(html(slug), 'data-label-field', 'status')[0].attrs.lang ?? null), ['en', null]);
    const page = html('starminator');
    const said = (name, lang) => elementsWith(pageInLanguage(page, lang), name).map((el) => el.inner.trim());
    assert.deepEqual([said('data-tagline', 'en'), said('data-tagline', 'de')], [['A low-tech sky, set in Black Ops One.'], ['Ein Low-Tech-Himmel.']]);
    assert.deepEqual([said('data-command', 'en'), said('data-label-name', 'en')], [['npm install &lt;package&gt;'], ['Starminator ↗']]);
    assert.ok(page.includes('Low-tech, by the Bureau of Measures, in IBM Plex Sans.') && page.includes('>elsewhere ↗</a>'));
    // The other links that hold words of a member: the quantity of a measurement, the name on the label of the home page.
    const linked = (el) => el.inner.match(/^<a\b[^>]*>([^<]*)<\/a>$/)?.[1];
    assert.deepEqual(['en', 'fr'].map((lang) => elementsWith(pageInLanguage(page, lang), 'data-cell', 'quantity').map(linked)), [['Boot time ↗ cold'], ['Démarrage à froid ↗']]);
    assert.ok(elementsWith(html(''), 'data-label-name').map(linked).includes('Starminator ↗'));

    // Each link of the manual, and the text of the heading it leads to, in the language read.
    const textOf = (id) => (lang) => elementsWith(elementsWith(pageInLanguage(page, lang), 'data-manual-block', id)[0].inner, 'data-manual-text')[0].inner;
    const [en, fr] = ['en', 'fr'].map(textOf('usage'));
    assert.deepEqual(hrefsOf(en), ['#usage.en.installation', '#usage.en.installation-1', '#Installation', 'https://example.org/', 'https://example.org/there', '#setup', '#', '#nowhere', '#usage.en.usage', '#setup']);
    assert.deepEqual(hrefsOf(fr), ['#usage.fr.étapes', '#usage.fr.installation', '#disparu']);
    for (const [text, id, title] of [[en, 'usage.en.installation', 'Installation'], [en, 'usage.en.usage', 'Usage'], [fr, 'usage.fr.étapes', 'Étapes'], [fr, 'usage.fr.installation', 'Installation']]) assert.deepEqual(elementsWith(text, 'id', id).map((el) => el.inner), [title], id);
    // The sections of another tab: for a reader it is shown to in that language; a German one reads Usage in English.
    assert.deepEqual(['en', 'fr', 'de'].map((lang) => hrefsOf(textOf('setup')(lang))), [
      ['#usage.en.installation-1', '#usage', '#usage', '#usage'],
      ['#usage', '#usage.fr.étapes', '#usage', '#usage'],
      ['#usage.en.installation-1', '#usage', '#usage', '#usage'],
    ]);
    // Every id of the page as it is served, all its languages in it, is there once; the blocks keep theirs.
    const ids = [...page.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
    for (const id of ['installation', 'setup', 'usage']) assert.equal(elementsWith(page, 'id', id)[0].tag, 'section', id);

    const { warnings } = catalogReport(await loadBuiltCatalog({ root }));
    assert.deepEqual(warnings.filter((w) => w.includes('a link to #')).map((w) => w.slice(w.indexOf('repository '))), ['repository starminator, 9_Assets/manual/setup.en.md: a link to #étapes of 9_Assets/manual/usage.en.md, a file without that heading — it leads to its block, #usage', ...[
      ['usage.en.md', 'Installation'],
      ['usage.en.md', 'nowhere'],
      ['usage.fr.md', 'disparu'],
    ].map(([name, anchor]) => `repository starminator, 9_Assets/manual/${name}: a link to #${anchor}, neither a heading of this file nor a block of the page — it leads nowhere`)]);

    // Defects of the site, none of a member: each refused by its own message.
    const defects = [
      ['', /<button\b[^>]*data-lang-choice="fr"[^>]*>[\s\S]*?<\/button>/, (b) => `${b}${b.replaceAll('"fr"', '"de"')}`, /dist\/index\.html: the choices of language are \["en","fr","de"\], the page holds \["en","fr"\]/],
      ['starminator', 'href="#setup">setup<', 'href="#gone">setup<', /the block "usage" of the manual links #gone, which is not on the page/],
      // A link that leads each reader elsewhere: wrong for the French one alone.
      ['starminator', '&quot;fr&quot;:&quot;#usage.fr.%C3%A9tapes&quot;', '&quot;fr&quot;:&quot;#usage.fr.gone&quot;', /the block "setup" of the manual links #usage\.fr\.gone, which is not on the page \(read in fr\)/],
      ['starminator', 'id="usage.en.installation-1"', 'id="usage.en.other"', /the block "usage" of the manual links #usage\.en\.installation-1, which is not on the page/],
      ['starminator', 'id="usage.fr.installation"', 'id="usage.en.installation"', /the id "usage\.en\.installation" is there more than once/],
      ['berserker', /(<a\b[^>]*) target="_blank"([^>]*data-source)/, '$1$2', /dist\/berserker\/index\.html: the link to "https:\/\/github\.com\/zUrp-SoftWorks\/berserker" shows ↗, it does not open a new tab/],
      // An arrow of the site beside the words of a member, in a link that opens no new tab.
      ['starminator', '>Démarrage à froid ↗</a>', '>Démarrage à froid ↗ <span aria-hidden="true">↗</span></a>', /dist\/starminator\/index\.html: its measurements say \[\["Démarrage à froid ↗ ↗",/],
      ['', /(data-label-name[^>]*><a\b[^>]*>Starminator ↗)</, '$1 ↗<', /\[data-label-name\] says \["Starminator ↗ ↗"\], expected \["Starminator ↗"\]/],
      ['starminator', '>the command</a>', '>the command ↗</a>', /the block "usage" of the manual shows ↗ in the link « the command ↗ », which opens no new tab and is written « the command »/],
    ];
    for (const [at, from, to] of defects) writeFileSync(file(at), mutant(html(at), from, to));
    // The last one by the renderer of the manuals itself: the page says what it renders.
    const renderer = join(root, 'src', 'lib', 'manual.mjs');
    writeFileSync(renderer, mutant(readFileSync(renderer, 'utf8'), 'return markdown.renderer.render(kept, markdown.options, env);', "return markdown.renderer.render(kept, markdown.options, env).replace('>the command</a>', '>the command ↗</a>');"));
    const { status, output } = play('scripts/check-dist.mjs');
    assert.equal(status, 1);
    for (const [, , , message] of defects) assert.match(output, message);
    assert.doesNotMatch(output, /does not say what its file in/);
  });
});

test('2. a heading of a manual is anchored as on GitHub: accents kept, signs left out, code and links read, tags not, a name met again numbered; a link to an anchor of a block goes to a heading of that name first', () => {
  const headings = [
    ['Étape 2 : régler l’objectif', 'étape-2--régler-lobjectif'],
    ['`config.yml` & *more*', 'configyml--more'],
    ['See [the docs](https://example.org/x)', 'see-the-docs'],
    ['Snake_case, C++', 'snake_case-c'],
    ['<a name="old"></a>Old & new', 'old--new'],
    ['Same', 'same'],
    ['Same', 'same-1'],
    ['Setup', 'setup'],
    ['!?', null],
  ];
  const product = (markdown) => ({
    slug: 'gizmo',
    origin: 'repository gizmo',
    repo: 'https://github.com/zUrp-SoftWorks/gizmo',
    manual: { images: [], tabs: ['setup', 'usage'].map((id) => ({ id, files: [{ lang: 'en', file: `9_Assets/manual/${id}.en.md`, markdown: id === 'usage' ? markdown : '', images: [] }] })) },
  });
  const render = (markdown) => manualHtml(product(markdown), 'usage', ['setup', 'usage']);
  const html = render(headings.map(([title]) => `## ${title}\n`).join('\n'));
  assert.deepEqual([...html.matchAll(/<h3( id="([^"]*)")?>/g)].map((m) => m[2] ?? null), headings.map(([, anchor]) => anchor && `usage.en.${anchor}`));
  assert.deepEqual(hrefsOf(render('[a](#setup)')), ['#setup'], 'the block');
  assert.deepEqual(hrefsOf(render('[a](#setup)\n\n## Setup')), ['#usage.en.setup'], 'the heading, before the block');

  // Said once an anchor: not that of a block of the page, nor the top of the page.
  const strays = (sheet) => manualProblems(product('[a](#setup) [b](#top) [c](#) [d](#status) [e](#x) [f](#x)'), undefined, sheet).map((p) => [p.kind, p.file, p.message.match(/#\S+(?=,)/)[0]]);
  assert.deepEqual(strays([]), ['#status', '#x'].map((anchor) => ['org-notice', '9_Assets/manual/usage.en.md', anchor]));
  assert.deepEqual(strays(['status']).map(([, , anchor]) => anchor), ['#x'], 'the block of the sheet is on the page');
});
