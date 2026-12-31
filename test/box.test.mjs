// The box of a product is one, wherever the site shows it: the home page, on the two levels of the products, has the image
// and the alt text of the product's page — its poster, else the box the site draws —, and brand/shelf/<slug>.webp,
// the thumbnail of the organisation README for a product without an icon (test/icon.test.mjs), is that poster,
// served for every product that has one.
// A field a sheet writes and the organisation does not have changes none of it. A dist/ where one of these is
// wrong: test/check-dist.test.mjs. An alt text written in a language of its own: test/featured.test.mjs. Run
// with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

import { boxUrlsOf, pictureDistance } from '../scripts/lib/check-page.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { ASTRO, DIST, NOT_BUILT, ROOT, boxesOf, catalog, homePage, mutant, offered, pageOf, withSite } from './support.mjs';

const skip = { skip: NOT_BUILT };
const small = async (image) => new Uint8Array(await sharp(image).resize(16, 16, { fit: 'fill' }).flatten().toColourspace('srgb').raw().toBuffer());
/** Fails unless every image of `urls`, under `dist`, is the picture `want`. */
const shows = async (dist, urls, want) => {
  assert.ok(urls.length);
  for (const url of urls) assert.ok(pictureDistance(want, await small(join(dist, url))) < 0.05, url);
};

test('1. the built site: on both levels of the home page, a product has the box of its page, its image and its alt text, in each language; brand/shelf/ serves its poster, 600 px wide, and only for a product with a poster, icon or not', skip, async () => {
  const [home, products] = [homePage(), await catalog()];
  for (const p of products) {
    const page = pageOf(p.slug);
    for (const lang of ['en', 'fr']) {
      const [own] = boxesOf(page, p.slug, lang);
      const seen = boxesOf(home, p.slug, lang);
      assert.equal(seen.length, p.slug === 'basilisk' ? 2 : 1, `${p.slug}: put forward and in the catalog, or in the catalog`);
      for (const box of seen) assert.deepEqual(box, own, `${p.slug}, ${lang}`);
    }
    if (p.posterFile) await shows(DIST, [...boxUrlsOf(home, p.slug), ...boxUrlsOf(page, p.slug), `/brand/shelf/${p.slug}.webp`], await small(join(ROOT, '.zurp-catalog', 'posters', p.posterFile)));
  }
  assert.match(boxesOf(home, 'basilisk', 'en')[0].join(), /^own,Basilisk poster on a worn/);
  assert.deepEqual(['en', 'fr'].map((lang) => boxesOf(home, 'berserker', lang)), [[['provisional', 'Provisional box of Berserker']], [['provisional', 'Boîte provisoire de Berserker']]]);
  assert.deepEqual(boxUrlsOf(home, 'berserker'), ['/berserker/box.webp']);

  const posters = products.filter((p) => p.posterPath !== null).map((p) => `${p.slug}.webp`);
  assert.ok(posters.length > 0 && !posters.includes('berserker.webp'));
  assert.deepEqual(readdirSync(join(DIST, 'brand', 'shelf')).sort(), posters.sort());
  const { width, height } = await sharp(join(DIST, 'brand/shelf/starminator.webp')).metadata();
  assert.deepEqual([width, height], [600, 655]);
});

test('2. `front` and `frontAlt` are fields the organisation does not have: ignored, each said by a notice of the report, the product published, the home page showing its poster — else the box the site draws —, though the file `front` names is in the repository', { timeout: 300_000 }, async () => {
  const front = await sharp({ create: { width: 900, height: 1180, channels: 3, background: '#ff00ff' } }).webp().toBuffer();
  await withSite(['berserker', 'golem', 'kraken'], async (root, run) => {
    for (const repo of ['berserker', 'golem', 'kraken']) {
      const assets = join(root, 'catalog-simulator', 'repos', repo, '9_Assets');
      writeFileSync(join(assets, 'front.webp'), front);
      const sheet = readFileSync(join(assets, 'zurp.yml'), 'utf8');
      // Golem without the alt text of its poster: the site's words, never those of `frontAlt`.
      writeFileSync(join(assets, 'zurp.yml'), `${repo === 'golem' ? mutant(sheet, /^posterAlt: >-\n(?: {2}.*\n)+/m, '') : sheet}\nfront: front.webp\nfrontAlt: { en: The front., de: Die Front. }\n`);
    }
    const log = run(ASTRO, 'build');
    for (const script of ['scripts/check-dist.mjs', 'zurp-o-matic/readme-kit.mjs', 'zurp-o-matic/kit-urls.mjs']) run(script);

    const { products, problems } = await loadBuiltCatalog({ root });
    assert.deepEqual(products.map((p) => p.slug).sort(), ['berserker', 'golem', 'kraken'], 'published');
    const html = (page) => readFileSync(join(root, 'dist', page), 'utf8');
    const home = html('index.html');
    const shown = await small(front);
    for (const slug of ['golem', 'kraken']) {
      const poster = await small(join(root, '.zurp-catalog', 'posters', products.find((p) => p.slug === slug).posterFile));
      assert.ok(pictureDistance(poster, shown) > 0.08, 'two images');
      await shows(join(root, 'dist'), [...boxUrlsOf(home, slug), `/brand/shelf/${slug}.webp`], poster);
    }
    assert.deepEqual(boxUrlsOf(home, 'berserker'), ['/berserker/box.webp']);
    assert.deepEqual(readdirSync(join(root, 'dist', 'brand', 'shelf')).sort(), ['golem.webp', 'kraken.webp']);
    const boxes = { berserker: ['provisional', 'Provisional box of Berserker'], golem: ['own', 'The box of Golem'], kraken: ['own', products.find((p) => p.slug === 'kraken').posterAlt] };
    for (const [slug, box] of Object.entries(boxes)) for (const seen of [...boxesOf(home, slug, 'en'), ...boxesOf(html(`${slug}/index.html`), slug, 'en')]) assert.deepEqual(seen, box);
    assert.deepEqual(offered(home), ['en', 'fr'], 'no German, the alt text of nothing shown');

    const said = problems.filter((p) => ['front', 'frontAlt'].includes(p.field));
    assert.deepEqual(said.map((p) => [p.repo, p.field, p.kind, p.severity]).sort(), ['berserker', 'golem', 'kraken'].flatMap((repo) => ['front', 'frontAlt'].map((field) => [repo, field, 'sheet-field-ignored', 'notice'])));
    assert.match(log, /field of the sheet ignored, unknown or deduced \(product published\) — repository kraken \(9_Assets\/zurp\.yml\): field `front`: unknown field/);
  });
});
