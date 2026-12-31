// The images the site draws: the icons, the box of a product without a poster, the cards, the signature
// — and the sticker and the carton of the home page, the human's, served whole — at the charter's colours, their sizes unchanged, a box always whole. Read as pixels, from the
// modules that draw them and from dist/. Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

import { footOf } from '../src/lib/box-foot.mjs';
import { siteContent } from '../src/lib/content.mjs';
import { FONTS, textLine } from '../src/lib/drawing.mjs';
import { PALETTE, mix } from '../src/lib/palette.mjs';
import { BOX_SIZE, provisionalBox } from '../src/lib/provisional-box.mjs';
import { icon } from '../src/lib/site-icons.mjs';
import { BOX_AREA, siteCard, socialCard } from '../src/lib/social-card.mjs';
import { lineWidth, widestWord } from '../src/lib/word-width.mjs';
import { decorPictureProblems, pictureDistance, posterPictureProblems } from '../scripts/lib/check-page.mjs';
import { opaque } from '../scripts/lib/matter.mjs';
import { elementsWith } from '../scripts/lib/html.mjs';
import { DIST, NOT_BUILT, ROOT, catalog, homePage, pageOf } from './support.mjs';

const skip = { skip: NOT_BUILT };
const pixels = async (image) => sharp(image).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
const small = async (image) => new Uint8Array(await sharp(image).resize(16, 16, { fit: 'fill' }).flatten({ background: PALETTE.charcoal }).raw().toBuffer());
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const near = (a, b, tolerance = 40) => a.every((v, i) => Math.abs(v - b[i]) <= tolerance);

/** The colours of the palette met along a row of an image, in their order, each once per run. */
async function runs(image, row) {
  const { data, info } = await pixels(image);
  const y = Math.floor(info.height * row);
  const names = [];
  for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * info.channels;
    const at = [data[i], data[i + 1], data[i + 2]];
    const name = Object.keys(PALETTE).find((k) => near(at, rgb(PALETTE[k])));
    if (name && names.at(-1) !== name) names.push(name);
  }
  return names;
}

test('1. the icons and the avatar: three bands, yellow, orange, red, slanted, apart from each other down to 16 px, no other colour', skip, async () => {
  for (const image of [await icon(16), ...['favicon-16.png', 'favicon-32.png', 'icon-192.png', 'apple-touch-icon.png', 'brand/avatar.png'].map((f) => join(DIST, f))]) {
    assert.deepEqual((await runs(image, 0.5)).filter((n) => !['charcoal', 'smoked'].includes(n)), ['yellow', 'orange', 'red']);
  }
  const { data, info } = await pixels(join(DIST, 'brand/avatar.png'));
  assert.deepEqual([info.width, info.height], [480, 480]);
  const first = (row) => {
    const y = Math.floor(info.height * row);
    for (let x = 0; x < info.width; x++) if (near([0, 1, 2].map((k) => data[(y * info.width + x) * info.channels + k]), rgb(PALETTE.yellow))) return x;
    return -1;
  };
  assert.ok(first(0.25) > first(0.75) + 40, 'the top of a band leans to the right');
  // Without a letter: every pixel is one of the four colours, or between two at an edge.
  let flat = 0;
  for (let i = 0; i < data.length; i += info.channels) if (['charcoal', 'yellow', 'orange', 'red'].some((k) => near([data[i], data[i + 1], data[i + 2]], rgb(PALETTE[k]), 6))) flat++;
  assert.ok(flat / (info.width * info.height) > 0.97);
});

test('2. the box of a product without a poster: one drawing, at the name of the product, served to its page and laid on its card', skip, async () => {
  const box = await provisionalBox('Berserker', 'zUrp SoftWorks');
  const { width, height, hasAlpha } = await sharp(box).metadata();
  assert.deepEqual([width, height, hasAlpha], [BOX_SIZE.width, BOX_SIZE.height, true]);
  assert.ok(box.equals(await provisionalBox('Berserker', 'zUrp SoftWorks')), 'the same name, the same bytes');
  assert.ok(!box.equals(await provisionalBox('Kraken', 'zUrp SoftWorks')), 'another name, another box');
  for (const name of ['X', 'Iron Maiden of the Very Long Name Indeed', 'Donaudampfschifffahrtsgesellschaft', 'A & <B>']) assert.equal((await sharp(await provisionalBox(name, 'zUrp SoftWorks')).metadata()).width, BOX_SIZE.width, name);
  assert.ok(pictureDistance(await small(box), await small(join(DIST, 'berserker/box.webp'))) < 0.03);
});

test('3. the card of a product, 1280 × 640: its box whole on the shelf, in its own proportions — Starminator\'s, higher than wide, never cropped; a wide one, a high one; the site\'s card, the signature at their sizes', skip, async () => {
  const card = join(DIST, 'brand/social/starminator.jpg');
  const poster = join(ROOT, 'catalog-simulator/repos/starminator/9_Assets/starminator.webp');
  assert.deepEqual([(await sharp(card).metadata()).width, (await sharp(card).metadata()).height], [1280, 640]);
  /** The box as it stands on a card: `ratio` its width over its height, `foot` the margin its image leaves under it. */
  const boxOn = async (image, ratio, foot = 0) => {
    const height = Math.round(Math.min(BOX_AREA.height, BOX_AREA.width / ratio));
    const width = Math.round(height * ratio);
    const region = { left: BOX_AREA.left + Math.round((BOX_AREA.width - width) / 2), top: BOX_AREA.top + BOX_AREA.height - height + Math.round(foot * height), width, height };
    return small(await sharp(image).extract(region).png().toBuffer());
  };
  const own = await small(poster);
  assert.ok(pictureDistance(own, await boxOn(card, 1200 / 1310, 32 / 1310)) < 0.05, 'the whole box, where it stands');
  // The defect it guards against: the crop to a square of a bare resize(width, height).
  const cropped = await sharp(poster).resize(528, 528).png().toBuffer();
  assert.ok(pictureDistance(own, await small(cropped)) > 0.03, 'a crop is told from the whole');
  // Boxes marked at their ends, drawn by the module itself: high or wide, both ends are on the card,
  // where the box stands — a crop takes them away.
  const marked = async (width, height, vertical) => {
    const [w, h] = vertical ? [width, 40] : [40, height];
    const end = (background) => sharp({ create: { width: w, height: h, channels: 3, background } }).png().toBuffer();
    return sharp({ create: { width, height, channels: 3, background: PALETTE.ivory } })
      .composite([{ input: await end(PALETTE.yellow), left: 0, top: 0 }, { input: await end(PALETTE.red), left: width - w, top: height - h }])
      .png()
      .toBuffer();
  };
  for (const [width, height, vertical] of [[800, 300, false], [300, 800, true]]) {
    const drawn = await socialCard(await marked(width, height, vertical), { name: 'Marked', publisher: 'zUrp SoftWorks' });
    const seen = await boxOn(drawn, width / height);
    // Not stretched: the panel shows in the corner of the area the box does not fill.
    const corner = await small(await sharp(drawn).extract({ left: BOX_AREA.left, top: BOX_AREA.top, width: 20, height: 20 }).png().toBuffer());
    assert.ok(Math.max(...corner) < 90, `${width} × ${height}: stretched`);
    assert.ok(near([...seen.slice(0, 3)], rgb(PALETTE.yellow), 60) && near([...seen.slice(-3)], rgb(PALETTE.red), 60), `${width} × ${height}: ${seen.slice(0, 3)} … ${seen.slice(-3)}`);
  }
  for (const p of await catalog()) assert.equal((await sharp(join(DIST, `brand/social/${p.slug}.jpg`)).metadata()).height, 640, p.slug);
  const sizes = await Promise.all(['brand/site-card.jpg', 'brand/signature.png', 'brand/zurp-plate.webp'].map(async (f) => Object.values((({ width, height }) => ({ width, height }))(await sharp(join(DIST, f)).metadata()))));
  assert.deepEqual(sizes, [[1200, 630], [800, 118], [800, 246]]);
  assert.ok((await runs(join(DIST, 'brand/signature.png'), 0.5)).join().includes('yellow,ivory,orange,ivory,red'), 'the stripes of the sign, on the ivory of a label');
});

/** The sign on the site's card, 1040 px wide, over its shelf. */
const SIGN = { file: join(ROOT, 'src/assets/brand/zurp-softworks-sign.png'), left: 80, width: 1040, height: Math.round((1040 * 654) / 2126) };
const SHELF = 550;

/** What is written in ivory on an image, the lowest line of it above the row `to`: the box it fills, and in it, which pixels are its own. */
async function lettersOf(image, to = Infinity) {
  const { data, info } = await pixels(image);
  const inked = (y) => Array.from({ length: info.width }, (_, x) => x).filter((x) => near([0, 1, 2].map((k) => data[(y * info.width + x) * info.channels + k]), rgb(PALETTE.ivory), 60));
  let y = Math.min(to, info.height) - 1;
  while (y >= 0 && inked(y).length === 0) y--;
  const rows = [];
  for (let row; y >= 0 && (row = inked(y)).length > 0; y--) rows.unshift(row);
  const left = Math.min(...rows.map((row) => row[0]));
  const right = Math.max(...rows.map((row) => row.at(-1)));
  return { left, top: y + 1, width: right - left + 1, height: rows.length, ink: new Set(rows.flatMap((row, i) => row.map((x) => `${x - left},${i}`))) };
}

/** The letters just over the shelf of the site's card: its motto. */
const mottoOn = (card) => lettersOf(card, SHELF);

/** How far `letters` are from `text` set on one line in the font of the titles, at their own size: the pixels of one with none of the other within a pixel, a share of those of the text. */
async function farFrom(letters, text) {
  const line = await textLine(text, { font: 'title', size: 144, colour: PALETTE.ivory, maxWidth: Infinity });
  // The font is the file's, not one of the machine: as wide as the advances read in the file say.
  if (text === text.toUpperCase()) assert.ok(Math.abs(line.width / (144 * lineWidth(text)) - 1) < 0.05, `« ${text} » is ${line.width} px wide, not in the font of the titles`);
  const { width, height } = letters;
  const want = await lettersOf(await sharp(line.input).resize({ width, height, fit: 'fill' }).flatten({ background: PALETTE.charcoal }).png().toBuffer());
  const around = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy]));
  const only = (a, b) => [...a].map((p) => p.split(',').map(Number)).filter(([x, y]) => !around.some(([dx, dy]) => b.has(`${x + dx},${y + dy}`))).length;
  return (only(want.ink, letters.ink) + only(letters.ink, want.ink)) / want.ink.size;
}

test('4. the site\'s card shows the sign whole, untouched, as far from the top as its motto is from the shelf', skip, async () => {
  const card = join(DIST, 'brand/site-card.jpg');
  const { top, height } = await mottoOn(card);
  const signAt = async (y) => pictureDistance(await small(SIGN.file), await small(await sharp(card).extract({ left: SIGN.left, top: y, width: SIGN.width, height: SIGN.height }).png().toBuffer()));
  const margin = SHELF - top - height;
  assert.ok((await signAt(margin)) < 0.03, `${await signAt(margin)}`);
  assert.ok(margin + SIGN.height < top, 'the motto is under the sign');
  // The middle of the panel, where a sign without a motto would hang.
  assert.ok((await signAt(Math.round((SHELF - SIGN.height) / 2))) > 0.03, 'a sign out of its place is told');
  assert.match(readFileSync(join(ROOT, 'src/components/SiteHeader.astro'), 'utf8'), /zurp-softworks-sign\.png/);
});

test('11. the site\'s card says the motto of content/, in English, under the sign: one line, in capitals, in the font of the titles, in ivory, in the middle; another motto, none, is told; a longer one is shrunk, never cut', skip, async () => {
  const motto = siteContent(ROOT).header.subtitle;
  const served = await mottoOn(join(DIST, 'brand/site-card.jpg'));
  assert.ok((await farFrom(served, motto.toUpperCase())) < 0.04, `the card does not say « ${motto} »: ${await farFrom(served, motto.toUpperCase())}`);
  const centred = ({ left, width }) => Math.abs(left + width / 2 - 600) <= 1.5;
  assert.ok(centred(served), `${served.left} + ${served.width}`);
  // The same measure tells any other: the text as written, the French one, one word changed.
  for (const other of [motto, siteContent(ROOT, 'fr').header.subtitle.toUpperCase(), motto.toUpperCase().replace(/\w+\.$/, 'LOSS.')]) assert.ok((await farFrom(served, other)) > 0.2, other);
  // And a card without one: the served card, its panel bare under the sign.
  const bare = { create: { width: 1200, height: served.height + 4, channels: 3, background: PALETTE.charcoal } };
  const without = await sharp(join(DIST, 'brand/site-card.jpg')).composite([{ input: bare, left: 0, top: served.top - 2 }]).png().toBuffer();
  assert.ok((await farFrom(await mottoOn(without), motto.toUpperCase())) > 0.2, 'no motto');
  await assert.rejects(siteCard(SIGN.file, ''), /header\.subtitle/);
  const long = 'Our pain is your gain, our labour is your leisure, our nights are your days.';
  const shrunk = await mottoOn(await siteCard(SIGN.file, long));
  assert.ok(centred(shrunk) && shrunk.width <= SIGN.width && shrunk.width > SIGN.width - 8, `${shrunk.left} + ${shrunk.width}`);
  assert.ok((await farFrom(shrunk, long.toUpperCase())) < 0.04, `cut: ${await farFrom(shrunk, long.toUpperCase())}`);
});

/** The human's pictures on the home page, by their mark (data-<name>): the file, its sum, its size. */
const DECOR = {
  sticker: { file: join(ROOT, 'src/assets/brand/diy-sticker.png'), sum: '7fb93f25d71b7f1d4d68253e034e56c3edd154caa3f304d42bb72b9175e39e67', size: [1442, 1014] },
  carton: { file: join(ROOT, 'src/assets/brand/zurp-industries-carton.webp'), sum: '4112abcb8361ea86d7de9da0f9aa2cada82b7ce5fda0668db340738704061285', size: [1536, 1024] },
};

test('5. the sticker and the carton are the human\'s, to the byte', () => {
  for (const [name, { file, sum }] of Object.entries(DECOR)) assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), sum, name);
});

test('6. the sticker and the carton are served whole, in their proportions, on their transparent ground, to the home page alone; a crop, a ground painted, another picture, another light, another page that shows them are told', skip, async () => {
  const measure = async (image) => {
    const { width, height } = await sharp(image).metadata();
    const seen = await sharp(image).resize(16, 16, { fit: 'fill' }).flatten().toColourspace('srgb').raw().toBuffer();
    return { width, height, small: new Uint8Array(seen), opaque: await opaque(image) };
  };
  const others = { 'kraken/index.html': pageOf('kraken') };
  for (const [name, { file: source, size }] of Object.entries(DECOR)) {
    const { width, height } = await sharp(source).metadata();
    assert.deepEqual([width, height], size, name);
    const { problems, files } = await decorPictureProblems(name, homePage(), others, DIST, source, measure);
    assert.deepEqual(problems, []);
    assert.ok(files >= 1);
    /** What the guard says when every file served is the original, changed by `change`. */
    const served = async (change) => {
      const image = await change(sharp(source)).png().toBuffer();
      return (await decorPictureProblems(name, homePage(), others, DIST, source, (file) => measure(file === source ? file : image))).problems.join('\n');
    };
    assert.match(await served((s) => s.resize(600, 600)), new RegExp(`the ${name}: .* is 600 × 600, the original ${size.join(' × ')}: cropped, or stretched`));
    assert.match(await served((s) => s.flatten({ background: PALETTE.smoked })), /has lost its transparent ground/);
    assert.match(await served((s) => s.flop()), /is not the original/);
    assert.match(await served((s) => s.modulate({ brightness: 1.6 })), /is not the original/);
    assert.match((await decorPictureProblems(name, homePage(), { 'x/index.html': homePage() }, DIST, source, measure)).problems.join('\n'), new RegExp(`dist/x/index\\.html: shows the ${name}`));
  }
});

test('10. the carton is light: each file the home page names for it weighs 40 KB at most', skip, () => {
  const [{ attrs }] = elementsWith(homePage(), 'data-carton');
  const urls = [attrs.src, ...attrs.srcset.split(',').map((c) => c.trim().split(/\s+/)[0])];
  for (const url of urls) assert.ok(statSync(join(DIST, url)).size <= 40 * 1024, `${url}: ${statSync(join(DIST, url)).size} bytes`);
});

/** A box `w` × `h`, its ground transparent, on an image that leaves `under` px under it. */
const cutOut = (w, h, under) => sharp({ create: { width: w, height: h, channels: 4, background: PALETTE.yellow } }).extend({ top: 6, bottom: under, left: 10, right: 10, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();

test('7. the foot of a box: the transparent margin its image leaves under it, a share of its height — none for an opaque poster and for the box the site draws; Starminator\'s, read on its file by hand, 32 px of 1310', async () => {
  assert.equal(await footOf(await cutOut(100, 154, 40)), 40 / 200);
  assert.equal(await footOf(await cutOut(100, 194, 0)), 0);
  assert.equal(await footOf(join(ROOT, 'catalog-simulator/repos/kraken/9_Assets/kraken.webp')), 0);
  assert.equal(await footOf(await provisionalBox('Berserker', 'zUrp SoftWorks')), 0);
  assert.ok(Math.abs((await footOf(join(ROOT, 'catalog-simulator/repos/starminator/9_Assets/starminator.webp'))) - 32 / 1310) <= 1 / 1310);
});

test('8. a cut-out box, off the pages: the poster served to the READMEs keeps its transparent ground, and the guard tells one that lost it; its card shows the panel behind it, no black, and the box touches the shelf, whatever its margin', skip, async () => {
  const served = join(DIST, 'brand/posters/starminator.webp');
  const { data, info } = await sharp(served).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];
  assert.deepEqual([alphaAt(2, 2), alphaAt(info.width - 3, 2), alphaAt(2, info.height - 3)], [0, 0, 0]);
  assert.ok(alphaAt(info.width / 2, Math.floor(info.height / 2)) > 250);
  const measure = async (file, change = (s) => s) => {
    const image = await change(sharp(file)).png().toBuffer();
    const { width, height } = await sharp(image).metadata();
    return { width, height, small: await small(image), opaque: await opaque(image) };
  };
  const poster = join(ROOT, 'catalog-simulator/repos/starminator/9_Assets/starminator.webp');
  const check = async (change) => (await posterPictureProblems([homePage()], { slug: 'starminator' }, DIST, poster, (file) => measure(file, file === poster ? undefined : change))).problems.join('\n');
  assert.equal(await check(), '');
  assert.match(await check((s) => s.flatten({ background: PALETTE.charcoal })), /starminator: \/brand\/posters\/starminator\.webp has lost its transparent ground/);

  // The card: beside the box, inside its image, the panel.
  const panel = rgb(mix(PALETTE.smoked, PALETTE.charcoal, 0.6));
  const width = Math.round((BOX_AREA.height * 1200) / 1310);
  const left = BOX_AREA.left + Math.round((BOX_AREA.width - width) / 2);
  const mean = async (image, region) => (await sharp(await sharp(image).extract(region).png().toBuffer()).stats()).channels.slice(0, 3).map((c) => c.mean);
  const beside = { left: left + 2, top: BOX_AREA.top + 60, width: 12, height: 300 };
  const seen = await mean(join(DIST, 'brand/social/starminator.jpg'), beside);
  assert.ok(near(seen, panel, 6), `beside the box: ${seen}, the panel ${panel}`);
  const black = await socialCard(await sharp(poster).flatten({ background: '#000000' }).png().toBuffer(), { name: 'Black', publisher: 'zUrp SoftWorks' });
  assert.ok(!near(await mean(black, beside), panel, 6), 'a black ground is told');
  for (const under of [0, 60]) {
    const card = await socialCard(await cutOut(400, 500, under), { name: 'Box', publisher: 'zUrp SoftWorks' });
    const foot = await mean(card, { left: BOX_AREA.left + BOX_AREA.width / 2 - 20, top: BOX_AREA.top + BOX_AREA.height - 4, width: 40, height: 3 });
    assert.ok(near(foot, rgb(PALETTE.yellow), 30), `a margin of ${under} px: ${foot} on the shelf`);
  }
});

test('13. whether an image is opaque, as sharp says of its whole measure: one pixel that is not is enough, whatever the format, grey or in colour, in 8 bits or 16', async () => {
  const raw = (channels, last) => sharp(Uint8Array.from({ length: 64 * channels }, (_, i) => (i === 64 * channels - 1 ? last : 255)), { raw: { width: 8, height: 8, channels } });
  const deep = (last) => sharp(Uint16Array.from({ length: 256 }, (_, i) => (i === 255 ? last : 65535)), { raw: { width: 8, height: 8, channels: 4 } }).toColourspace('rgb16').png().toBuffer();
  const images = [
    [await raw(3, 0).png().toBuffer(), true],
    ...(await Promise.all([2, 4].flatMap((channels) => [[255, true], [254, false], [0, false]].map(async ([last, want]) => [await raw(channels, last).png().toBuffer(), want])))),
    [await raw(4, 0).webp({ lossless: true }).toBuffer(), false],
    [await raw(4, 255).jpeg().toBuffer(), true],
    [await deep(65535), true],
    [await deep(65534), false],
  ];
  for (const [i, [image, want]] of images.entries()) assert.deepEqual([await opaque(image), (await sharp(image).stats()).isOpaque], [want, want], `image ${i}`);
});

test('9. the name on the plate of the home page is sized by its widest word, in the font of the titles: a second word changes nothing, a wider one does; the page says that of the product it puts forward', skip, async () => {
  const star = widestWord('Starminator');
  // Measured in Chromium, by hand: 360 px at 73.6 px, the kerning of the pairs taken off, which is not read.
  assert.ok(star >= 360 / 73.6 && star < (360 / 73.6) * 1.08, `${star} times the size of the letters`);
  assert.equal(widestWord('The Starminator'), star);
  assert.equal(widestWord('starminator'), star, 'set in capitals');
  assert.ok(widestWord('Starminator Workshopsuite') > star);
  const slug = homePage().match(/data-home="new"[^>]*data-product="([^"]*)"/)[1];
  const { name } = (await catalog()).find((p) => p.slug === slug);
  assert.equal(homePage().match(/<h3\b[^>]*style="--widest:([\d.]+)"[^>]*data-new-name/)?.[1], widestWord(name).toFixed(3));
});

/** What a process of its own draws: `code` sets `image`, its bytes; `fontconfig`, the fonts it finds beside the files it loads, else those of this machine. */
function drawnBy(code, fontconfig) {
  const script = `import sharp from 'sharp';
    import { FONTS, textLine } from './src/lib/drawing.mjs';
    import { signaturePng } from './src/lib/signature-image.mjs';
    import { provisionalBox } from './src/lib/provisional-box.mjs';
    import { siteCard, socialCard } from './src/lib/social-card.mjs';
    ${code}
    process.stdout.write(image);`;
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, maxBuffer: 1 << 26, env: { ...process.env, ...(fontconfig && { FONTCONFIG_FILE: fontconfig }) } });
  assert.equal(status, 0, `${stderr}`);
  return stdout;
}

/** How far an image is from another: the share of its pixels unlike any of the other within a pixel (the hinting is the machine's); 1 when their sizes differ. */
async function apart(image, other) {
  const [a, b] = await Promise.all([image, other].map(async (i) => pixels(await sharp(i).flatten({ background: PALETTE.charcoal }).png().toBuffer())));
  const { width, height, channels } = a.info;
  if (Math.abs(width - b.info.width) > 2 || Math.abs(height - b.info.height) > 2) return 1;
  if (a.data.equals(b.data)) return 0;
  const at = ({ data, info }, x, y) => [0, 1, 2].map((k) => data[(y * info.width + x) * channels + k]);
  const around = [0, -1, 1].flatMap((dy) => [0, -1, 1].map((dx) => [dx, dy]));
  let unlike = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const here = at(a, x, y);
    if (!around.some(([dx, dy]) => x + dx >= 0 && x + dx < b.info.width && y + dy >= 0 && y + dy < b.info.height && near(here, at(b, x + dx, y + dy), 60))) unlike++;
  }
  return unlike / (width * height);
}

test('12. the images are set in the fonts of src/assets/fonts/, never in one of the machine: each font of FONTS, the signature, a card, the box, the site\'s card are the same on this machine, and on one that has fonts of its own, as on one that has none', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-fonts-'));
  try {
    const machine = (name, body) => {
      const file = join(dir, `${name}.conf`);
      writeFileSync(file, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><cachedir>${dir}/cache</cachedir>${body}</fontconfig>`);
      return file;
    };
    const none = machine('none', '');
    // A machine that has the fonts of the charter, and gives one of them, `family`, for a name it does not know.
    const giving = (family) => machine(family, `<dir>${join(ROOT, 'src/assets/fonts')}</dir><match target="pattern"><edit name="family" mode="append_last" binding="weak"><string>${family}</string></edit></match>`);
    const machines = { 'this machine': undefined, 'a machine that gives IBM Plex Mono': giving('IBM Plex Mono'), 'a machine that gives Barlow Condensed': giving('Barlow Condensed') };

    for (const font of Object.keys(FONTS)) {
      const line = `const image = (await textLine('Our pain. Your GAIN, 1986', { font: '${font}', size: 144, colour: '${PALETTE.ivory}', maxWidth: Infinity })).input;`;
      // Alone: the file of the font is the only one there is.
      const alone = drawnBy(line, none);
      for (const [name, fontconfig] of Object.entries(machines)) {
        const far = await apart(alone, drawnBy(line, fontconfig));
        assert.ok(far < 0.005, `FONTS.${font}, « ${FONTS[font].family} », is drawn in another font on ${name}: ${far}`);
      }
      // The same measure tells a name no file has, on a machine that has another font to give.
      const unknown = `const image = await sharp({ text: { text: '<span foreground="${PALETTE.ivory}">Our pain. Your GAIN, 1986</span>', font: 'No Such Family 144', fontfile: '${join(ROOT, FONTS[font].file)}', dpi: 72, rgba: true } }).png().toBuffer();`;
      const told = await Promise.all(Object.values(machines).slice(1).map(async (fontconfig) => apart(alone, drawnBy(unknown, fontconfig))));
      assert.ok(Math.max(...told) > 0.05, `${font}: a wrong name is not told: ${told}`);
    }

    const texts = "{ name: 'Berserker', slogan: 'Our pain. Your gain.', publisher: 'zUrp SoftWorks' }";
    const images = {
      signature: "const image = await signaturePng({ signature: 'Kraken, by zUrp SoftWorks', subtitle: 'Our pain. Your gain.' });",
      'card of a product': `const image = await socialCard('catalog-simulator/repos/kraken/9_Assets/kraken.webp', ${texts});`,
      'provisional box': "const image = await provisionalBox('Berserker', 'zUrp SoftWorks');",
      'card of the site': `const image = await siteCard('${SIGN.file}', 'Our pain. Your gain.');`,
    };
    for (const [what, code] of Object.entries(images)) {
      const alone = drawnBy(code, none);
      for (const [name, fontconfig] of Object.entries(machines)) {
        const far = await apart(alone, drawnBy(code, fontconfig));
        assert.ok(far < 0.0003, `the ${what} is drawn in another font on ${name}: ${far}`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
