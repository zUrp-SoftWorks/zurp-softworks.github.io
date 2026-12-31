// scripts/check-dist.mjs, the last thing between a build and the site, holds what it says: played on a copy
// of the site whose dist/ is made wrong, it refuses each defect, and each check it plays has one here, said
// by that check and by its own message. A check taken out of the script, or put in without a defect, fails
// this test. What a check sees in detail is tested beside it, on the pages the build wrote.
//
// A build and a reading of a whole dist/ are what the suite has of dearest: the defects that do not hide
// each other go into one dist/, read once. Run with `npm test`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

import { elementsWith } from '../scripts/lib/html.mjs';
import { ASTRO, mutant, withFeatured, withSite } from './support.mjs';

const SCRIPT = 'scripts/check-dist.mjs';
/** The names of the checks the script says it played. */
const played = (output) => output.match(/^Checks: \d+ — (.*)$/m)[1].split(', ');
/** What a check of that name found, a problem a line. */
const saidBy = (output, name) => output.split('\n').filter((line) => line.startsWith(`  - [${name}] `)).join('\n');

test('1. a dist/ as the build writes it passes; each check of scripts/check-dist.mjs refuses a defect of its own, on the home page or on a product\'s; a slug of no product as the setting `featured` puts the latest release forward, the build passes and warns of it, once', { timeout: 600_000 }, async () => withSite(['basilisk', 'berserker', 'golem'], async (root, run, play) => {
  // An icon, higher than wide, on a transparent ground, for the two products that have a poster.
  const block = (background, left, top) => ({ input: { create: { width: 200, height: 300, channels: 4, background } }, left, top });
  const icon = await sharp({ create: { width: 400, height: 600, channels: 4, background: '#0000' } }).composite([block('#22211f', 0, 0), block('#f0c030', 200, 300)]).png().toBuffer();
  for (const slug of ['basilisk', 'golem']) {
    const assets = join(root, 'catalog-simulator', 'repos', slug, '9_Assets');
    writeFileSync(join(assets, 'icon.png'), icon);
    writeFileSync(join(assets, 'zurp.yml'), `${readFileSync(join(assets, 'zurp.yml'), 'utf8')}\nicon: icon.png\n`);
  }
  const yml = join(root, 'content', 'site.yml');
  writeFileSync(yml, withFeatured(readFileSync(yml, 'utf8'), 'nobody'));
  const warnings = run(ASTRO, 'build').split('\n').filter((line) => line.includes('`featured`'));
  assert.equal(warnings.length, 1, 'said once');
  assert.match(warnings[0], /\[WARN\] content\/site\.yml: `featured` is "nobody", .*"basilisk" is put forward instead/);
  const names = played(run(SCRIPT));

  const text = (path) => readFileSync(join(root, path), 'utf8');
  const page = (slug) => (slug === 'home' ? 'dist/index.html' : `dist/${slug}/index.html`);
  const home = text(page('home'));
  assert.equal(elementsWith(home, 'data-home', 'new')[0].attrs['data-product'], 'basilisk');
  const built = readdirSync(join(root, 'dist', '_astro'));
  const styles = built.filter((f) => f.endsWith('.css')).map((f) => `dist/_astro/${f}`);
  // The stylesheet every page links, and the page of a product's own.
  const shared = styles.find((path) => text(path).includes('--phosphor:'));
  const own = styles.find((path) => path !== shared && !home.includes(path.slice('dist'.length)));
  const poster = join(root, 'catalog-simulator/repos/basilisk/9_Assets/poster.png');
  const original = join(root, '.zurp-catalog', 'manual', readdirSync(join(root, '.zurp-catalog', 'manual'))[0]);
  const dot = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#22211f' } }).png().toBuffer();
  // Over 200 KB: noise, which no format makes small.
  const heavy = await sharp({ create: { width: 320, height: 320, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toBuffer();

  // A change: the files it writes (bytes, null: removed), or edits (a function of their text).
  const file = (path, bytes) => ({ [path]: bytes });
  const edit = (slug, from, to) => ({ [page(slug)]: (html) => mutant(html, from, to) });
  const css = (rule) => ({ [shared]: (sheet) => `${sheet}${rule}` });
  const link = (tag) => edit('golem', '<title>', `${tag}<title>`);
  // The box of a product on the home page, wherever it is.
  const boxTag = (slug) => new RegExp(`<img\\b[^>]*\\sdata-box=[^>]*\\sdata-slug="${slug}"[^>]*>`, 'g');
  const URLS = /\ssrc="[^"]*"(?: srcset="[^"]*")?/;
  const box = (slug, from, to) => ({ [page('home')]: (html) => mutant(html, boxTag(slug), (tag) => mutant(tag, from, () => to)) });

  const FIXED = ['brand/avatar.png', 'brand/zurp-plate.webp', 'brand/signature.png', 'brand/site-card.jpg', 'favicon.ico', 'favicon-16.png', 'favicon-32.png', 'icon-192.png', 'apple-touch-icon.png'];
  const OF_PRODUCTS = ['brand/social/golem.jpg', 'brand/status/golem.json', 'brand/badges/golem/software.svg', 'brand/badges/golem/hardware.svg', 'brand/posters/golem.webp', 'brand/shelf/golem.webp', 'brand/icons/golem.webp', 'berserker/box.webp'];

  /** Each reading of a dist/: its defects, each with the check that refuses it and what it says. */
  const readings = [
    [
      ['image-weight', file('dist/brand/heavy.png', Buffer.alloc(600 * 1024 + 1)), /image too heavy: dist\/brand\/heavy\.png is 614401 bytes/],
      ['page-unexpected', file('dist/nobody/index.html', '<!doctype html>'), /unexpected page .*: dist\/nobody\/index\.html/],
      ...FIXED.filter((path) => path !== 'favicon.ico').map((path) => ['address-size', file(`dist/${path}`, dot), new RegExp(`dist/${path} is 10 × 10, expected `)]),
      ['address-size', file('dist/brand/social/golem.jpg', await sharp(dot).resize(1280, 600).jpeg().toBuffer()), /dist\/brand\/social\/golem\.jpg is 1280 × 600, expected 1280 × 640/],
      ['poster-stray', file('dist/brand/shelf/berserker.webp', await sharp(poster).webp().toBuffer()), /dist\/brand\/shelf\/berserker\.webp is served: berserker has no poster/],
      ['poster-stray', file('dist/brand/posters/berserker.webp', dot), /dist\/brand\/posters\/berserker\.webp is served: berserker has no poster/],
      ['icon-stray', file('dist/brand/icons/berserker.webp', await sharp(icon).webp().toBuffer()), /dist\/brand\/icons\/berserker\.webp is served: it is the icon of no product/],
      // Another image, of the size of the icon; the icon cropped; then, below, cropped and stretched back to its size.
      ['icon-pictures', file('dist/brand/icons/basilisk.webp', await sharp(poster).resize(200, 300, { fit: 'fill' }).webp().toBuffer()), /dist\/brand\/icons\/basilisk\.webp is not the icon of basilisk/],
      ['icon-pictures', file('dist/brand/icons/golem.webp', await sharp(icon).extract({ left: 0, top: 0, width: 400, height: 400 }).resize(300).webp().toBuffer()), /dist\/brand\/icons\/golem\.webp is a webp of 300 × 300, the icon of golem is 400 × 600, to hold whole in 300 × 300: cropped/],
      ['install-config', { 'zurp-o-matic.yml': (config) => mutant(config, /select: \[esp-manifest, hex, img\]/, 'select: [esp-manifest, hex]') }, /zurp-o-matic\.yml: `artifacts\.select`: must hold `img`/],
      ['install-files', file('dist/golem/bench/x/golem_bench.html', 'x'), /dist\/golem\/bench\//],
      ['manual-folder', file('dist/golem/manual/x.webp', dot), /dist\/golem\/manual\/ exists/],
      ['manual-original', file('dist/brand/original.png', readFileSync(original)), /dist\/brand\/original\.png is the original of /],
      ['manual-page', edit('basilisk', 'data-manual-block="usage"', 'data-manual-block="use"'), /dist\/basilisk\/index\.html: blocks of the manual \["overview",.*"use"\]/],
      ['manual-unpublished', file('dist/brand/notes.txt', 'ZURP-NOT-PUBLISHED'), /dist\/brand\/notes\.txt holds ZURP-NOT-PUBLISHED/],
      ['listing', edit('golem', /10 PRINT/, '10 PAINT'), /dist\/golem\/index\.html: no comment holds the listing/],
      ['frame', edit('golem', 'data-foot-field="stock"', 'data-foot-field="stocks"'), /dist\/golem\/index\.html: the label of its foot says /],
      ['home', edit('home', ' data-product="basilisk"', ' data-product="golem"'), /the product put forward is "golem", expected "basilisk"/],
      ['product-page', edit('golem', /(data-product-name[^>]*>)Golem/, '$1Colossus'), /dist\/golem\/index\.html: \[data-product-name\] says \["Colossus"\], expected \["Golem"\]/],
      // The slogan of the product put forward, written once, in English, by its sheet: another, and marked in another language.
      ['home', edit('home', 'Bend the glass to your will</p>', 'Bend the glass</p>'), /dist\/index\.html: \[data-new-slogan\] says \["Bend the glass"\], expected \["Bend the glass to your will"\]/],
      ['member-languages', edit('home', /<p\b[^>]*data-new-slogan[^>]*>/, (tag) => mutant(tag, ' lang="en"', ' lang="de"')), /dist\/index\.html: « Bend the glass » \(slogan\) is marked lang="de", its sheet writes it in \["en"\]/],
      // The alt text of its poster, and its tagline, written once, in English, by its sheet.
      ['member-languages', box('golem', ' lang="en"', ''), /dist\/index\.html: the alt text of the box of golem is marked lang=null, expected "en"/],
      ['member-languages', edit('golem', /<p\b[^>]*data-tagline[^>]*>/, (tag) => mutant(tag, ' lang="en"', '')), /dist\/golem\/index\.html: « .* » \(tagline\) is marked lang=null, its sheet writes it in \["en"\]/],
      ['poster-pictures', box('golem', URLS, home.match(boxTag('basilisk'))[0].match(URLS)[0]), /golem: \/_astro\/\S+ is not its poster/],
      ['poster-pictures', file('dist/brand/shelf/basilisk.webp', await sharp(poster).resize(600, 400).webp().toBuffer()), /\/brand\/shelf\/basilisk\.webp is 600 × 400, its poster is 1254 × 1254: cropped, or stretched/],
      ['sticker-pictures', edit('home', /(<img src=")[^"]*("[^>]*data-sticker)/, '$1/brand/shelf/golem.webp$2'), /the sticker: \/brand\/shelf\/golem\.webp is not the original/],
      ['carton-pictures', edit('home', /(<img src=")[^"]*("[^>]*data-carton)/, '$1/brand/shelf/golem.webp$2'), /the carton: \/brand\/shelf\/golem\.webp is not the original/],
      ['languages', edit('golem', ' aria-pressed="true"', ''), /dist\/golem\/index\.html: the choice of en has no aria-pressed/],
      ['no-script', edit('golem', '<html lang="en"', '<html lang="fr"'), /dist\/golem\/index\.html: <html lang="fr">, expected "en"/],
      ['stylesheets', edit('berserker', /<link rel="stylesheet"[^>]*>/g, ''), /dist\/berserker\/index\.html: links no stylesheet/],
      ['css-images', css('.x{background-image:url(/_astro/none.webp)}'), /dist\/index\.html: its CSS names the image \/_astro\/none\.webp, which is not a file of dist\//],
      ['palette', css('.x{color:#123456}'), /dist\/index\.html: `\.x` writes the colour #123456/],
      // In the stylesheet of the pages of the products: theirs, and not the home page's, which does not link it.
      ['palette', { [own]: (sheet) => `${sheet}.z{color:#654321}` }, /^(?![\s\S]*dist\/index\.html: `\.z`)[\s\S]*dist\/basilisk\/index\.html: `\.z` writes the colour #654321/],
      ['fonts', css('.x{font-family:Georgia}'), /dist\/index\.html: `\.x` is set in Georgia/],
      ['third-party', link('<link rel="preconnect" href="https://fonts.googleapis.com">'), /dist\/golem\/index\.html: names fonts\.googleapis\.com/],
      ['font-faces', css('@font-face{font-family:Archivo;font-weight:900;font-display:swap;src:url(/_astro/none.woff2)}'), /dist\/index\.html: a @font-face for Archivo normal 900, which the charter does not set/],
      ['font-preload', edit('golem', /(<link rel="preload"[^>]*) crossorigin/, '$1'), /dist\/golem\/index\.html: asks for the font of the titles without crossorigin/],
      ['motion', css('.x{transition:color 1s}'), /dist\/index\.html: `\.x` moves \(transition: color 1s\)/],
      ['animations', css('@media (prefers-reduced-motion:no-preference){.x{animation:none-such 1s}}'), /dist\/index\.html: `\.x` plays an animation whose @keyframes are not found/],
      ['css-texts', css('.x::before{content:"New!"}'), /dist\/index\.html: `\.x::before` writes the text "New!"/],
      ['contrast', css('h1[data-product-name]{color:var(--smoked)!important}'), /dist\/golem\/index\.html: « Colossus » .*at rest: #383632 on /],
      ['focus', css('a:focus-visible{outline:none!important}'), /dist\/golem\/index\.html: the focus of <a.* outline: none, expected a solid line/],
      ['reflow', css('main{min-width:340px}'), /dist\/index\.html: <main\b.* is set to min-width: 340px/],
      ['whole-images', css('img[data-box]{object-fit:cover!important}'), /dist\/index\.html: .* has object-fit: cover/],
      ['low-shelf-still', css('.low:hover .carton{cursor:pointer}'), /dist\/index\.html: .*of the low shelf, reacts to the pointer \(cursor: pointer\)/],
      ['boxes-standing', css('img[data-box]{margin-bottom:20px!important}'), /dist\/index\.html: the box of golem is moved by margin-bottom: 20px/],
      ['boxes-reserved', css('img[data-box]{width:auto!important}'), /dist\/index\.html: the place of the box of golem is not kept until its image comes: width: auto/],
      ['rows', css('.rows .depth{display:none!important}'), /dist\/index\.html: the place 1 of .* shows 0 \[data-depth\], expected 1/],
      ['click-areas', css('a[data-box-link]{position:static!important}'), /dist\/index\.html: the link of the box of golem does not cover it: position: static/],
      ['bar', css('[data-fascia="bar"]{z-index:0!important}'), /dist\/golem\/index\.html: the bar \(z-index: 0\) is not above /],
      ['theme-color', edit('golem', /(<meta name="theme-color" content=")[^"]*/, '$1#22211f'), /dist\/golem\/index\.html: theme-color is #22211f, the ground of the bar is #181716/],
      ['new-tabs', edit('golem', ' rel="noopener"', ''), /dist\/golem\/index\.html: the link to "https:[^"]*" opens a new tab without rel="noopener"/],
      ['tables', edit('golem', '</main>', '<table><tr><td>x</td></tr></table></main>'), /dist\/golem\/index\.html: a table \(<table>\) has no header cell/],
      ['tables-whole', { ...edit('golem', '</main>', '<table><tr><th class="lost">x</th></tr></table></main>'), ...css('.lost{position:absolute}') }, /dist\/golem\/index\.html: <th\.lost> is taken out of its table \(position: absolute\)/],
      ['scrolling-frames', { ...edit('golem', '</main>', '<div class="wide">x</div></main>'), ...css('.wide{overflow-x:auto}') }, /dist\/golem\/index\.html: <div\.wide> scrolls across and the keyboard does not reach it/],
      ['font-licences', file('dist/fonts/archivo-OFL.txt', null), /the licence of the font Archivo is not served/],
      ['furniture-weight', { ...css('.y{background-image:url(/brand/noise.png)}'), ...file('dist/brand/noise.png', heavy) }, /the images of the furniture the home page loads weigh \d{6} bytes together > 204800 bytes/],
      ['font-weight', edit('home', '<title>', `<link rel="preload" as="font" href="/_astro/${built.find((f) => f.startsWith('archivo-latin-ext'))}" crossorigin><title>`), /the fonts a reader of English or French loads for the home page weigh \d{6} bytes together > 102400 bytes/],
      ['named-images', edit('golem', /(name="twitter:image" content="https:\/\/[^/]*)[^"]*/, '$1/brand/none.jpg'), /dist\/golem\/index\.html: the image https:\/\/\S*\/brand\/none\.jpg is not a file of dist\//],
      ['named-images', edit('golem', 'href="/favicon-16.png"', 'href="/favicon-61.png"'), /dist\/golem\/index\.html: the image \/favicon-61\.png is not a file of dist\//],
      ['named-images', edit('golem', '</main>', '<img src="https://example.org/icon-192.png" alt="x" srcset="/none.webp 2x"></main>'), /the image https:\/\/example\.org\/icon-192\.png is not a file of dist\/[\s\S]*the image \/none\.webp is not a file of dist\//],
      ['card', edit('golem', /(property="og:image" content="https:\/\/[^/]*)[^"]*/, '$1/brand/site-card.jpg'), /dist\/golem\/index\.html: its card is https:\/\/\S*\/brand\/site-card\.jpg, expected \/brand\/social\/golem\.jpg/],
    ],
    [
      ['page-missing', file(page('berserker'), null), /missing page: dist\/berserker\/index\.html/],
      ...[...FIXED, ...OF_PRODUCTS].map((path) => ['address-missing', file(`dist/${path}`, null), new RegExp(`missing file at a stable address: dist/${path}$`, 'm')]),
      ['named-images', {}, /dist\/index\.html: the image \/apple-touch-icon\.png is not a file of dist\/[\s\S]*dist\/index\.html: the image https:\/\/\S*\/brand\/site-card\.jpg is not a file of dist\//],
      ['home', box('golem', /\salt="[^"]*"/, ' alt="The front."'), /the place of golem: the alt text of its box is "The front\.", expected "Golem poster/],
      ['home', box('golem', 'data-box="own"', 'data-box="provisional"'), /the place of golem: its box is "provisional", the catalog carries its poster/],
      ['home', edit('home', /<p\b[^>]*data-new-slogan[^>]*>[^<]*<\/p>/, ''), /dist\/index\.html: \[data-new-slogan\] says \[\], expected \["Bend the glass to your will"\]/],
      // Its French taken out of the home page, which the sheet of Basilisk writes.
      ['home-languages', { [page('home')]: (html) => mutant(html, /data-lang-group="en fr"/g, 'data-lang-group="en"') }, /dist\/index\.html: holds no version in fr, which a sheet writes/],
      ['poster-pictures', file('dist/brand/shelf/basilisk.webp', await sharp(poster).negate({ alpha: false }).webp().toBuffer()), /\/brand\/shelf\/basilisk\.webp is not its poster/],
      ['icon-pictures', file('dist/brand/icons/basilisk.webp', await sharp(await sharp(icon).extract({ left: 0, top: 0, width: 360, height: 540 }).png().toBuffer()).resize(200, 300, { fit: 'fill' }).webp({ lossless: true }).toBuffer()), /dist\/brand\/icons\/basilisk\.webp is not the icon of basilisk \(0\.\d+ apart/],
      // A page that has lost one of its two stylesheets; one that links a stylesheet that is not there.
      ['stylesheets', edit('golem', new RegExp(`<link rel="stylesheet" href="${RegExp.escape(own.slice('dist'.length))}">`), ''), /dist\/golem\/index\.html: does not link the stylesheet of its elements \[data-astro-cid-/],
      ['stylesheets', edit('basilisk', own.slice('dist'.length), '/_astro/none.css'), /dist\/basilisk\/index\.html: the stylesheet \/_astro\/none\.css is not a file of dist\//],
    ],
    [['catalog-empty', { '.zurp-catalog/remote.json': (json) => JSON.stringify({ ...JSON.parse(json), products: [] }) }, /the built catalog holds no product/]],
  ];
  assert.deepEqual([...new Set(readings.flat().map(([name]) => name))].sort(), [...names].sort(), 'a defect for each check the script plays, and no other');

  for (const defects of readings) {
    const kept = new Map();
    for (const [path, change] of defects.flatMap(([, changes]) => Object.entries(changes))) {
      const at = join(root, path);
      if (!kept.has(path)) kept.set(path, existsSync(at) ? readFileSync(at) : null);
      if (change === null) rmSync(at);
      else {
        mkdirSync(dirname(at), { recursive: true });
        writeFileSync(at, typeof change === 'function' ? change(readFileSync(at, 'utf8')) : change);
      }
    }
    const { status, output } = play(SCRIPT);
    assert.equal(status, 1, output.slice(-4000));
    for (const [name, , re] of defects) assert.match(saidBy(output, name), re, `${name}: ${re}`);
    for (const [path, bytes] of kept) {
      if (bytes === null) rmSync(join(root, path));
      else writeFileSync(join(root, path), bytes);
    }
  }

  const nowhere = play(SCRIPT, join(root, 'nowhere'));
  assert.equal(nowhere.status, 1);
  assert.match(nowhere.output, /^FAIL: no \S+nowhere\/index\.html — run the build first\.$/m);
}));
