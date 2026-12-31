// The poster of a product is any picture its project chooses: neither its weight nor its EXIF orientation
// stops the publication of the site (scripts/check-dist.mjs). Too heavy, it is made lighter, never refused
// (src/lib/poster-weight.mjs, src/lib/poster-images.ts); lying down in its file, it is shown upright, whole,
// in its proportions, standing on its foot. The posters are made here, noises and drawings, and built with a
// copy of the site, once. Run with `npm test`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

import { SAME_PICTURE, boxUrlsOf, pictureDistance } from '../scripts/lib/check-page.mjs';
import { elementsWith } from '../scripts/lib/html.mjs';
import { footOf } from '../src/lib/box-foot.mjs';
import { siteContent } from '../src/lib/content.mjs';
import { socialCard } from '../src/lib/social-card.mjs';
import { ASTRO, ROOT, withFeatured, withSite } from './support.mjs';

/** bytes: what scripts/check-dist.mjs allows an image, written by hand. */
const CEILING = 614_400;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const small = async (image) => new Uint8Array(await sharp(image).resize(16, 16, { fit: 'fill' }).flatten().toColourspace('srgb').raw().toBuffer());

/**
 * A noise `width` × `height`, the heaviest picture found for a WebP: squares of 2 px, each channel at 0 or
 * 255, always the same; `clear`, a transparent margin around it, inside its size.
 */
async function noise(width, height, clear = 0) {
  const [w, h] = [width / 2 - clear, height / 2 - clear];
  let state = 115;
  const data = Uint8Array.from({ length: w * h * 3 }, () => ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) >>> 16) & 1 ? 255 : 0);
  const large = await sharp(data, { raw: { width: w, height: h, channels: 3 } }).resize(w * 2, h * 2, { kernel: 'nearest' }).ensureAlpha(1).png().toBuffer();
  return sharp(large).extend({ top: clear, bottom: clear, left: clear, right: clear, background: CLEAR }).png().toBuffer();
}

/** A box `width` × `height` whose four quarters differ, so that turned or cropped it is another picture; `under`, the transparent margin its image leaves under it. */
function drawing(width, height, under = 0) {
  const [w, h] = [width / 2, (height - under) / 2];
  const quarter = (x, y, colour) => `<rect x="${x * w}" y="${y * h}" width="${w}" height="${h}" fill="${colour}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${quarter(0, 0, '#f0c030')}${quarter(1, 0, '#3050c0')}${quarter(0, 1, '#c03020')}${quarter(1, 1, '#ece4d0')}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** How far an EXIF orientation turns a file, clockwise, for the reader to see it upright. */
const TURN = { 3: 180, 6: 90, 8: 270 };
/** The file of `upright` lying down: its pixels turned the other way, the orientation that sets it upright beside them. */
const lying = async (upright, orientation, format) =>
  sharp(await sharp(upright).rotate(360 - TURN[orientation]).png().toBuffer()).withMetadata({ orientation }).toFormat(format, format === 'png' ? {} : { quality: 95 }).toBuffer();

/** The posters turned by their orientation, by the slug of their product: the size the reader sees, and the margin under the box, in px. */
const TURNED = {
  'jpeg-three': { format: 'jpeg', orientation: 3, size: [800, 1200] },
  'jpeg-six': { format: 'jpeg', orientation: 6, size: [800, 1200] },
  'jpeg-eight': { format: 'jpeg', orientation: 8, size: [1200, 800] },
  'png-six': { format: 'png', orientation: 6, size: [800, 1200], under: 120 },
  'png-eight': { format: 'png', orientation: 8, size: [1200, 800], under: 80 },
  'webp-six': { format: 'webp', orientation: 6, size: [1200, 800], under: 80 },
  'webp-eight': { format: 'webp', orientation: 8, size: [800, 1200], under: 120 },
};
/** The noises: `featured` is the one the home page puts forward. */
const HEAVY = {
  featured: { size: [1254, 1254] },
  other: { size: [1200, 1600] },
  strip: { size: [700, 4200], clear: 20 },
};

test('1. a site whose posters are noises, the one put forward, another, a very high one on a transparent ground, or are turned by their EXIF orientation, in JPEG, PNG and WebP: the build and check-dist pass; every image of a poster holds under the ceiling, upright, whole, in its proportions, its card included; a box stands on its foot; no image that was only weighed is in dist/; and the guard still refuses a poster lying down, upside down, cropped, stretched, or of another product', { timeout: 600_000 }, async (t) => withSite([], async (root, run, play) => {
  const yml = join(root, 'content', 'site.yml');
  writeFileSync(yml, withFeatured(readFileSync(yml, 'utf8'), 'featured'));
  /** Each poster as the reader should see it. */
  const upright = {};
  const put = (slug, file, bytes) => {
    const assets = join(root, 'catalog-simulator', 'repos', slug, '9_Assets');
    mkdirSync(assets, { recursive: true });
    writeFileSync(join(assets, file), bytes);
    writeFileSync(join(assets, 'zurp.yml'), `name: ${slug}\nsection: software\nstatus: wip\nposter: ${file}\ntagline: A poster.\ncategory: Test\n`);
  };
  for (const [slug, { size, clear }] of Object.entries(HEAVY)) put(slug, 'poster.png', (upright[slug] = await noise(...size, clear)));
  for (const [slug, { format, orientation, size, under }] of Object.entries(TURNED)) {
    upright[slug] = await drawing(...size, under);
    const file = await lying(upright[slug], orientation, format);
    const { width, height, orientation: written } = await sharp(file).metadata();
    assert.deepEqual([width, height, written], [...(orientation === 3 ? size : [...size].reverse()), orientation], `${slug} lies down in its file`);
    put(slug, `poster.${format}`, file);
  }

  run(ASTRO, 'build');
  run('scripts/check-dist.mjs');

  const dist = join(root, 'dist');
  const home = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.equal(elementsWith(home, 'data-home', 'new')[0].attrs['data-product'], 'featured');
  const named = new Set();
  for (const [slug, { size: [width, height], under = 0 }] of Object.entries({ ...HEAVY, ...TURNED })) {
    const page = readFileSync(join(dist, slug, 'index.html'), 'utf8');
    const want = await small(upright[slug]);
    const urls = [...new Set([...boxUrlsOf(home, slug), ...boxUrlsOf(page, slug), `/brand/posters/${slug}.webp`, `/brand/shelf/${slug}.webp`])];
    assert.ok(urls.length >= 4, `${slug}: ${urls}`);
    const said = [];
    for (const url of urls) {
      named.add(url);
      const file = join(dist, url);
      const bytes = statSync(file).size;
      const image = await sharp(file).metadata();
      said.push(`${image.width} px ${bytes}`);
      assert.ok(bytes <= CEILING, `${slug}: ${url} weighs ${bytes} bytes`);
      assert.ok(Math.abs(image.height - (image.width * height) / width) <= 1, `${slug}: ${url} is ${image.width} × ${image.height}, the poster ${width} × ${height}`);
      const far = pictureDistance(want, await small(file));
      assert.ok(far < SAME_PICTURE, `${slug}: ${url} is not its poster, upright: ${far}`);
    }
    t.diagnostic(`${slug}: ${said.join(', ')}`);
    const boxes = [home, page].flatMap((html) => elementsWith(html, 'data-box')).filter((b) => b.attrs['data-slug'] === slug);
    for (const { attrs } of boxes) {
      for (const [url, descriptor] of attrs.srcset.split(', ').map((c) => c.split(' '))) assert.equal(`${(await sharp(join(dist, url)).metadata()).width}w`, descriptor, `${slug}: ${url} is as wide as its srcset says`);
      if (slug in TURNED) assert.equal(attrs.style.match(/--foot:([^;%]*)%/)?.[1] ?? '0.000', ((100 * under) / height).toFixed(3), `${slug}: its foot`);
    }

    // Its card: the one its poster would have, upright in its file.
    const card = join(dist, 'brand', 'social', `${slug}.jpg`);
    assert.ok(statSync(card).size <= CEILING, `${slug}: its card weighs ${statSync(card).size} bytes`);
    const straight = await socialCard(upright[slug], { name: slug, publisher: siteContent(ROOT).name });
    const box = async (image) => new Uint8Array(await sharp(image).extract({ left: 0, top: 0, width: 600, height: 600 }).resize(60, 60).raw().toBuffer());
    const far = pictureDistance(await box(straight), await box(card));
    assert.ok(far < 0.01, `${slug}: its card: ${far}`);

    // At the settings of the pages, a noise is over the ceiling: a lighter one would prove nothing.
    if (slug in HEAVY) assert.ok((await sharp(upright[slug]).resize({ width: 1080, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()).length > CEILING, `${slug}: heavy`);
  }
  // Astro names them after the file of the poster the engine keeps: the slug of its product.
  const written = readdirSync(join(dist, '_astro')).filter((f) => f.split('.')[0] in { ...HEAVY, ...TURNED }).map((f) => `/_astro/${f}`);
  assert.ok(written.length > 0);
  assert.deepEqual(written.filter((url) => !named.has(url)), [], 'neither an original nor an image only weighed');
  // A poster that holds keeps every width asked, up to its own; one that does not loses its widest.
  const widthsOf = (html, slug) => elementsWith(html, 'data-box').filter((b) => b.attrs['data-slug'] === slug).map((b) => b.attrs.srcset.match(/\d+(?=w)/g).map(Number));
  assert.deepEqual(widthsOf(home, 'jpeg-six'), [[280, 420, 600]]);
  assert.deepEqual(widthsOf(readFileSync(join(dist, 'jpeg-six', 'index.html'), 'utf8'), 'jpeg-six'), [[320, 480, 720, 800]]);

  // The guard, on the same posters served wrong.
  const served = (slug, folder = 'shelf') => join(dist, 'brand', folder, `${slug}.webp`);
  const wrong = async (file, image) => writeFileSync(file, await image.webp({ quality: 78 }).toBuffer());
  await wrong(served('png-six'), sharp(upright['png-six']).rotate(270).resize({ width: 600 }));
  await wrong(served('jpeg-three'), sharp(upright['jpeg-three']).rotate(180).resize({ width: 600 }));
  await wrong(served('png-eight'), sharp(upright['png-eight']).resize(320, 480));
  await wrong(served('webp-six'), sharp(upright['webp-six']).resize(600, 600, { fit: 'fill' }));
  await wrong(served('jpeg-six'), sharp(upright.other).resize({ width: 600, height: 900 }));
  const { status, output } = play('scripts/check-dist.mjs');
  assert.equal(status, 1);
  for (const said of [
    /\[poster-pictures\] png-six: \/brand\/shelf\/png-six\.webp is 600 × 400, its poster is 800 × 1200: cropped, or stretched/,
    /\[poster-pictures\] jpeg-three: \/brand\/shelf\/jpeg-three\.webp is not its poster/,
    /\[poster-pictures\] png-eight: \/brand\/shelf\/png-eight\.webp is 320 × 480, its poster is 1200 × 800: cropped, or stretched/,
    /\[poster-pictures\] webp-six: \/brand\/shelf\/webp-six\.webp is 600 × 600, its poster is 1200 × 800: cropped, or stretched/,
    /\[poster-pictures\] jpeg-six: \/brand\/shelf\/jpeg-six\.webp is not its poster/,
  ]) assert.match(output, said);
}));

test('2. the foot of a box is read on its image upright: a file lying down has that of the same one upright', async () => {
  for (const [slug, { format, orientation, size, under }] of Object.entries(TURNED).filter(([, p]) => p.under)) {
    const image = await drawing(...size, under);
    assert.equal(await footOf(image), under / size[1], slug);
    assert.equal(await footOf(await lying(image, orientation, format)), under / size[1], slug);
  }
});
