// The icon a sheet names (`icon`, src/lib/product-icon.mjs): the list of projects of the organisation README
// shows it in place of the thumbnail of the poster, and nothing else changes; one that cannot be shown is said
// by the build, which goes on, and the list falls back on the poster. The repositories are made here, and a copy
// of the site is built twice, without a single icon, then with them. A dist/ whose icon is wrong:
// test/check-dist.test.mjs. Run with `npm test`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

import { SAME_PICTURE, pictureDistance } from '../scripts/lib/check-page.mjs';
import { readIcons } from '../src/lib/product-icon.mjs';
import { readSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';
import { ASTRO, builds, withSite } from './support.mjs';

const SITE = 'https://zurp-softworks.github.io';

/** An image `width` × `height` on a transparent ground: three quarters of it drawn, each its colour, the fourth left clear. */
function drawing(width, height, colour) {
  const quarter = (x, y, fill) => `<rect x="${(x * width) / 2}" y="${(y * height) / 2}" width="${width / 2}" height="${height / 2}" fill="${fill}"/>`;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${quarter(0, 0, colour)}${quarter(1, 0, '#22211f')}${quarter(0, 1, '#f0c030')}</svg>`)).png().toBuffer();
}
const small = async (image) => new Uint8Array(await sharp(await sharp(image).flatten({ background: '#fff' }).png().toBuffer()).resize(16, 16, { fit: 'fill' }).toColourspace('srgb').raw().toBuffer());

const wide = await drawing(900, 600, '#c03020');
const high = await drawing(400, 800, '#3050c0');
const VECTOR = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');

/**
 * The repositories, by name: whether each has a poster; what its sheet writes for its icon and the files beside
 * it; and, for an icon that cannot be shown, what the build says of it.
 */
const REPOS = {
  picked: { poster: true, icon: 'icons/picked.png', files: { 'icons/picked.png': wide } },
  // Its case kept: the slug is in lower case, the repository read is not.
  Boxless: { poster: false, icon: 'icon.webp', files: { 'icon.webp': await sharp(high).webp({ lossless: true }).toBuffer() } },
  plain: { poster: true },
  bare: { poster: false },
  absent: { poster: true, icon: 'icon.png', said: '9_Assets/icon.png does not exist in the repository' },
  'absent-boxless': { poster: false, icon: 'icon.png', said: '9_Assets/icon.png does not exist in the repository' },
  garbled: { poster: true, icon: 'icon.png', files: { 'icon.png': Buffer.from('not an image') }, said: '9_Assets/icon.png does not decode as an image' },
  // Cut short: its header is that of an image.
  cut: { poster: true, icon: 'icon.png', files: { 'icon.png': wide.subarray(0, wide.length / 2) }, said: '9_Assets/icon.png does not decode as an image' },
  // The file is there: only the rule of the path keeps it out.
  outside: { poster: true, icon: '../icon.png', files: { '../icon.png': wide }, said: '"../icon.png" must be a path inside 9_Assets/' },
  vector: { poster: true, icon: 'icon.svg', files: { 'icon.svg': VECTOR }, said: '"icon.svg" is not a PNG, JPEG, WebP or AVIF file' },
  disguised: { poster: true, icon: 'icon.png', files: { 'icon.png': VECTOR }, said: '9_Assets/icon.png is not a PNG, JPEG, WebP or AVIF image' },
  tongues: { poster: true, icon: '{ en: icon.png, fr: icon.png }', files: { 'icon.png': wide }, said: 'must be written once, not by language' },
};
const slugs = Object.keys(REPOS).map((repo) => repo.toLowerCase());
const BROKEN = Object.keys(REPOS).filter((repo) => REPOS[repo].said);

/** What a build publishes: each file of dist/ and each header of a README, by its path — its bytes hashed, the day of the build aside —, and the organisation README. */
function published(root) {
  const files = {};
  for (const folder of ['dist', '.zurp-catalog/readme-kit/readme-kit/repos']) {
    for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = join(entry.parentPath, entry.name);
      let bytes = readFileSync(file);
      if (file.endsWith('.html')) bytes = builds().reduce((html, { date }) => html.replaceAll(date, 'TODAY'), bytes.toString('utf8'));
      files[file.slice(root.length + 1)] = createHash('sha256').update(bytes).digest('hex');
    }
  }
  return { files, readme: readFileSync(join(root, '.zurp-catalog/readme-kit/profile/README.md'), 'utf8') };
}
/** The address of a product's repository, at its own name; the row of the product in the organisation README, and the cell of its image. */
const repoOf = (slug) => `https://github.com/zUrp-SoftWorks/${Object.keys(REPOS).find((repo) => repo.toLowerCase() === slug)}`;
const rowOf = (readme, slug) => readme.match(/<tr>[\s\S]*?<\/tr>/g).find((row) => row.includes(`<b><a href="${repoOf(slug)}">`));
const pictureOf = (readme, slug) => rowOf(readme, slug).match(/<td width="112">(.*)<\/td>/)[1];
const cell = (slug, src, alt) => `<a href="${repoOf(slug)}"><img src="${SITE}/${src}" alt="${alt}" width="100"></a>`;

test('the icon of a sheet: the organisation README shows it, whole, on its transparent ground, with or without a poster; one that cannot be shown is said and the poster comes back; nothing else of the site or of the READMEs changes; a member is not told of it as of an unknown field; a request that fails is not a file absent', { timeout: 600_000 }, async () => withSite([], async (root, run, play) => {
  const assetsOf = (repo) => join(root, 'catalog-simulator', 'repos', repo, '9_Assets');
  const sheet = (repo, { poster, icon }) => writeFileSync(join(assetsOf(repo), 'zurp.yml'), `name: ${repo}\nsection: software\nstatus: wip\n${poster ? 'poster: poster.png\n' : ''}tagline: A product.\ncategory: Test\n${icon ? `icon: ${icon}\n` : ''}`);
  for (const [i, [repo, { poster, files = {} }]] of Object.entries(REPOS).entries()) {
    mkdirSync(join(assetsOf(repo), 'icons'), { recursive: true });
    if (poster) files['poster.png'] = await drawing(300, 400, `#${(0x204060 + i * 0x0a0a0a).toString(16)}`);
    for (const [file, bytes] of Object.entries(files)) writeFileSync(join(assetsOf(repo), file), bytes);
    sheet(repo, { poster });
  }
  const chain = () => {
    const log = run(ASTRO, 'build');
    for (const script of ['scripts/check-dist.mjs', 'zurp-o-matic/readme-kit.mjs', 'zurp-o-matic/kit-urls.mjs']) run(script);
    return { log, ...published(root) };
  };

  const before = chain();
  assert.ok(!before.log.includes('`icon`'), 'no icon, nothing said');
  for (const [repo, { poster }] of Object.entries(REPOS)) {
    const slug = repo.toLowerCase();
    assert.equal(pictureOf(before.readme, slug), poster ? cell(slug, `brand/shelf/${slug}.webp`, `${repo} box`) : '', repo);
  }

  for (const [repo, product] of Object.entries(REPOS)) sheet(repo, product);
  const after = chain();

  // The list: an icon, with or without a poster; every other row as it was, to the byte.
  assert.equal(pictureOf(after.readme, 'picked'), cell('picked', 'brand/icons/picked.webp', 'picked icon'));
  assert.equal(pictureOf(after.readme, 'boxless'), cell('boxless', 'brand/icons/boxless.webp', 'Boxless icon'));
  const others = slugs.filter((slug) => !['picked', 'boxless'].includes(slug));
  for (const slug of others) assert.equal(rowOf(after.readme, slug), rowOf(before.readme, slug), slug);

  // The images served: whole, in their proportions, three times their size in the list, clear where they were.
  assert.deepEqual(readdirSync(join(root, 'dist', 'brand', 'icons')).sort(), ['boxless.webp', 'picked.webp']);
  for (const [slug, original, size] of [['picked', wide, [300, 200]], ['boxless', high, [150, 300]]]) {
    const image = join(root, 'dist', 'brand', 'icons', `${slug}.webp`);
    const { data, info } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height, info.channels], [...size, 4], slug);
    assert.deepEqual([data[3], data.at(-1)], [255, 0], `${slug}: drawn at the first corner, clear at the last`);
    assert.ok(pictureDistance(await small(original), await small(image)) < SAME_PICTURE, slug);
  }

  // Nothing else: the pages, the cards, the posters at their two addresses, the headers of the READMEs.
  const icons = Object.keys(after.files).filter((path) => path.startsWith('dist/brand/icons/'));
  assert.equal(icons.length, 2);
  for (const path of icons) delete after.files[path];
  assert.deepEqual(after.files, before.files);
  for (const path of ['dist/index.html', 'dist/picked/index.html', 'dist/brand/social/picked.jpg', 'dist/brand/posters/picked.webp', 'dist/brand/shelf/picked.webp', '.zurp-catalog/readme-kit/readme-kit/repos/picked.md']) assert.ok(path in after.files, path);

  // What is said: each icon left out, by its product, the field and the cause; nothing of the others.
  const { products, problems } = readSnapshot(join(root, '.zurp-catalog', 'remote.json'), readConfig(root));
  assert.deepEqual(products.filter((p) => p.icon !== undefined).map((p) => p.slug).sort(), ['boxless', 'picked']);
  const said = problems.filter((p) => p.field === 'icon' || p.message.includes('icon'));
  assert.deepEqual(said.map((p) => [p.repo, p.kind, p.file, p.field]).sort(), BROKEN.map((repo) => [repo, 'org-left-out', '9_Assets/zurp.yml', 'icon']).sort());
  for (const repo of BROKEN) {
    const start = `repository ${repo} (9_Assets/zurp.yml): field \`icon\`: ${REPOS[repo].said}`;
    const lines = after.log.split('\n').filter((line) => line.includes(start));
    assert.ok(lines.length > 0, `${start}\n${after.log.slice(-4000)}`);
    assert.ok(lines[0].endsWith(`the organisation README shows ${REPOS[repo].poster ? 'its poster' : 'no image'}`), lines[0]);
  }

  // The check of a member, as the kit publishes it with the configuration: the field is known, and a file
  // absent is not seen, as the guide says.
  const check = join(root, '.zurp-catalog', 'readme-kit', 'readme-kit', 'check');
  for (const repo of ['picked', 'absent']) {
    const [script] = readdirSync(check).filter((file) => /\.m?js$/.test(file));
    const { status, output } = play(join(check, script), '--config', join(check, 'zurp-o-matic.yml'), '--root', join(root, 'catalog-simulator', 'repos', repo), '--repo', repo, '--kit', join(root, '.zurp-catalog', 'readme-kit'));
    assert.equal(status, 0, output);
    assert.match(output, /warning: /, 'the check ran');
    assert.ok(!output.includes('icon'), output);
  }

  // On GitHub: with the token, at the repository's own name; a failure fails the build, a file absent does not.
  const real = globalThis.fetch;
  const asked = [];
  const answer = (status) => async (url, { headers }) => (asked.push([url, headers.Authorization]), new Response('', { status }));
  const read = (config) => readIcons({ root, config, env: { ZURP_CATALOG: 'github', ZURP_GITHUB_TOKEN: 'token' } });
  try {
    for (const status of [500, 403, 429]) {
      globalThis.fetch = answer(status);
      await assert.rejects(read(), new RegExp(`HTTP ${status}`));
    }
    globalThis.fetch = answer(404);
    // The strict mode of the configuration, off here: an icon left out fails the build, as anything left out does.
    await assert.rejects(read({ ...readConfig(root), strict: true }), /is strict[\s\S]*repository picked .*field `icon`/);
    asked.length = 0;
    assert.deepEqual((await read()).map((l) => l.slug).sort(), ['boxless', 'picked']);
    const at = (repo, file) => `https://api.github.com/repos/zUrp-SoftWorks/${repo}/contents/9_Assets/${file}`;
    assert.deepEqual(asked.sort(), [[at('Boxless', 'icon.webp'), 'Bearer token'], [at('picked', 'icons/picked.png'), 'Bearer token']]);
  } finally {
    globalThis.fetch = real;
  }
}));
