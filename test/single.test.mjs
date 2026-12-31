// A catalog of one product — no release, no manual, no measurements, no licence — goes through the whole
// chain: the build, the guard of dist/, the README kit, its addresses. It is the state of the first
// release of the site. Played on a copy of the site whose simulator holds one repository: Starminator
// as its sheet writes it, then with nothing the engine does not require, not even a poster.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { descendants, elementsWith, parseHtml } from '../scripts/lib/html.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { catalogReport } from '../zurp-o-matic/catalog/report.mjs';
import { ASTRO, cutWords, labelField, mutant, sheets, stockSaid, withSite } from './support.mjs';

/** A copy of the site whose simulator holds Starminator alone, its sheet edited by `edit`; `use` plays in it. */
function withOneProduct(edit, use) {
  return withSite(['starminator'], (root, run, play) => {
    const sheet = join(root, 'catalog-simulator', 'repos', 'starminator', '9_Assets', 'zurp.yml');
    writeFileSync(sheet, edit(readFileSync(sheet, 'utf8')));
    return use(root, run, play);
  });
}

function chain(root, run, name = 'Starminator') {
  run(ASTRO, 'build');
  run('scripts/check-dist.mjs');
  run('zurp-o-matic/readme-kit.mjs');
  run('zurp-o-matic/kit-urls.mjs');
  const home = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
  assert.deepEqual(elementsWith(home, 'data-slot').map((s) => s.attrs['data-slot']), ['starminator']);
  // Nothing released: nothing in stock, said as it is.
  for (const page of ['index.html', 'starminator/index.html']) assert.deepEqual(stockSaid(readFileSync(join(root, 'dist', page), 'utf8')), ['0'], page);
  // One section: no title, the canopy says it. « More software » is the next place, on the same row.
  assert.deepEqual([elementsWith(home, 'data-shelf').length, elementsWith(home, 'data-shelf-title').length, elementsWith(home, 'data-reserved').length], [1, 0, 1]);
  assert.deepEqual(elementsWith(home, 'data-free').map((f) => f.attrs['data-free']), ['3 4', '4']);
  assert.equal(elementsWith(home, 'data-home', 'new')[0].attrs['data-product'], 'starminator', 'without a release, the first of the catalog');
  assert.ok(readFileSync(join(root, '.zurp-catalog', 'readme-kit', 'profile', 'README.md'), 'utf8').includes(`>${name}</a>`));
  return readFileSync(join(root, 'dist', 'starminator', 'index.html'), 'utf8');
}

test('1. Starminator alone, as its sheet writes it: the build, check-dist, the kit and its addresses pass', { timeout: 300_000 }, async () => {
  await withOneProduct((sheet) => sheet, (root, run, play) => {
    const own = chain(root, run);
    // The guard refuses what follows, each by a message of its own. What does not meet goes into one dist/,
    // read once: two changes of one element take a dist/ each.
    const home = join(root, 'dist', 'index.html');
    const built = readFileSync(home, 'utf8');
    // Its tagline and its category, written once, in English for every reader: on the plate as on its page.
    for (const [html, name, value] of [[built, 'data-new-tagline'], [built, 'data-new-category'], [own, 'data-tagline'], [own, 'data-detail', 'category']]) assert.deepEqual(elementsWith(html, name, value).map((el) => el.attrs.lang), ['en'], name);
    // Its sheet writes no slogan: nothing on the plate in its place, the category is the last text over the button.
    const texts = descendants(parseHtml(built)).find((n) => 'data-new-name' in n.attrs).parent.children;
    assert.deepEqual([elementsWith(built, 'data-new-slogan').length, 'data-new-category' in texts.at(-1).attrs], [0, true]);
    const [css] = readdirSync(join(root, 'dist', '_astro')).filter((f) => f.endsWith('.css')).map((f) => join(root, 'dist', '_astro', f)).filter((f) => readFileSync(f, 'utf8').includes('.label-name'));
    const sheet = readFileSync(css, 'utf8');
    const page = (from, to) => ({ html: (html) => mutant(html, from, to) });
    const inPlace = (from, to) => page(/<li\b[^>]*\sdata-slot="starminator"[\s\S]*?<\/li>/, (slot) => mutant(slot, from, to));
    const style = (rule) => ({ css: (text) => `${text}${rule}` });
    const runs = [
      [
        ['a title, to a section alone', page('<ul class="shelf', '<h3 data-shelf-title>SoftWare</h3><ul class="shelf'), /its shelves are \[\["software","SoftWare",\["starminator"\]\]\], expected \[\["software",null,/],
        ['a box that does not lead to its page', inPlace(/<a class="box-link"[^>]*><\/a>/, ''), /the place of starminator: its box does not lead to \/starminator\//],
        ['a label without its licence line', inPlace(labelField('licence'), ''), /its shelf label says \[\["version",.*expected \[\["licence","NONE"\]/],
        ['a page that asks another site for a font', page('<title>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo"><title>'), /dist\/index\.html: names fonts\.googleapis\.com/],
      ],
      [
        ['a place with two stops of the keyboard', inPlace(' tabindex="-1"', ''), /the place of starminator: the keyboard stops 2 time\(s\) in it/],
        ['a label its link does not cover', style('main .label.paper .label-name.label-name a::after{content:none}'), /the link of the label of starminator does not cover it/],
        ['a font that is not there', style('@font-face{font-family:Archivo;font-weight:400 700;font-display:swap;src:url(/_astro/none.woff2)}'), /\/_astro\/none\.woff2 is not a file of dist/],
      ],
    ];
    for (const cases of runs) {
      writeFileSync(home, cases.reduce((html, [, change]) => (change.html ?? String)(html), built));
      writeFileSync(css, cases.reduce((text, [, change]) => (change.css ?? String)(text), sheet));
      const { status, output } = play('scripts/check-dist.mjs');
      assert.equal(status, 1);
      for (const [what, , re] of cases) assert.match(output, re, what);
    }
    for (const name of ['data-copy', 'data-block']) assert.deepEqual(elementsWith(own, name), [], name);
    assert.deepEqual(elementsWith(own, 'data-label-field').map((f) => f.attrs['data-label-field']), ['licence', 'version', 'status', 'price']);
  });
});

test('2. the same with a name, a section and a status, and nothing else: the box is the site\'s; the name holds a word of sixteen letters, longer than any of the simulator: its title shrinks, and cuts none', { timeout: 300_000 }, async () => {
  await withOneProduct(() => 'name: The Thunderstruckers\nsection: software\nstatus: wip\n', (root, run) => {
    const page = chain(root, run, 'The Thunderstruckers');
    assert.deepEqual(cutWords(page, sheets(join(root, 'dist'))), []);
    assert.deepEqual(elementsWith(page, 'data-box').map((b) => b.attrs['data-box']), ['provisional']);
    assert.ok(existsSync(join(root, 'dist', 'starminator', 'box.webp')) && !existsSync(join(root, 'dist', 'brand', 'posters', 'starminator.webp')));
    assert.deepEqual(elementsWith(page, 'data-label-field').map((f) => f.attrs['data-label-field']), ['licence', 'version', 'status', 'price']);
  });
});

test('3. a sheet that still writes `reference: SW-001`, a field the site no longer knows: the product is published, the report says the field ignored, and its value is nowhere on the site; and its tagline and its manual that write the address of Google Fonts, in a sentence, a code block and a link; and a motto that holds a quote and two hyphens: the site is published', { timeout: 300_000 }, async () => {
  const url = 'https://fonts.googleapis.com/css2?family=Archivo';
  await withOneProduct((sheet) => `${mutant(sheet, /^tagline: .*$/m, 'tagline: Nothing from fonts.googleapis.com.')}\nreference: SW-001\n`, async (root, run) => {
    const manual = join(root, 'catalog-simulator', 'repos', 'starminator', '9_Assets', 'manual');
    mkdirSync(manual);
    // A motto that holds a quote and two hyphens: it breaks neither the comment nor the script of the listing.
    const site = join(root, 'content', 'site.yml');
    writeFileSync(site, mutant(readFileSync(site, 'utf8'), /^( +subtitle:).*$/m, `$1 'Our "pain" -- your gain.'`));
    writeFileSync(join(manual, 'setup.en.md'), `## Fonts\n\nNot from ${url}, nor [there](${url}).\n\n\`\`\`css\n@import url("${url}");\n\`\`\`\n`);
    const page = chain(root, run);
    assert.deepEqual(elementsWith(page, 'data-label-field').map((f) => f.attrs['data-label-field']), ['licence', 'version', 'status', 'price']);
    for (const line of [`\n10 PRINT "OUR 'PAIN' - - YOUR GAIN."\n`, `console.log("10 PRINT \\"OUR 'PAIN' - - YOUR GAIN.\\"\\n`]) assert.ok(page.includes(line), line);
    const { warnings } = catalogReport(await loadBuiltCatalog({ root }));
    assert.deepEqual(warnings.filter((w) => w.includes('`reference`')).map((w) => w.slice(w.indexOf('repository '))), ['repository starminator (9_Assets/zurp.yml): field `reference`: unknown field — ignored, the product is published without it']);
    const files = readdirSync(join(root, 'dist'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
    assert.ok(files.length > 10, `${files.length} files`);
    assert.deepEqual(files.filter((f) => readFileSync(f).includes('SW-001')), []);
    for (const said of [`<p>Not from ${url}`, `<a href="${url}">there</a>`, `@import url(&quot;${url}&quot;);`, 'content="Nothing from fonts.googleapis.com."']) assert.ok(page.includes(said), said);
  });
});
