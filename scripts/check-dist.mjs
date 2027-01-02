#!/usr/bin/env node
// The guard of dist/, after a build: what a visitor, a README or a search of the shelves relies on and
// nobody would see broken by looking at one page. It fails, naming each problem, when:
//   1. an image of dist/ is over 600 KB;
//   2. dist/ has not exactly the home page and one page per product of the built catalog;
//   3. a stable address is missing — the ones the READMEs link (src/lib/brand-images.ts), the icons, the
//      cards at their size —, or a product without a poster has a poster's (brand/posters/, brand/shelf/), or
//      one without an icon an icon's; or an icon, which the organisation README shows in place of the poster,
//      is not that of the repository, whole (scripts/lib/check-icons.mjs);
//   4. what a product installs is not served as the catalog says (the engine's install tool);
//   5. a manual is not served as the catalog says (scripts/lib/check-manual.mjs);
//   6. a page does not say what the catalog and content/ say, in each language it holds: its frame,
//      the shelves of the home page, a product's page (scripts/lib/check-page.mjs); or the box, the label
//      or the button of the plate of a product, on the home page, does not lead to its page, by one stop of the
//      keyboard; or a picture of a
//      poster is not that poster, whole; or the sticker of the home page, or the carton of its low shelf,
//      is missing, is not the original, whole, on its transparent ground, or is on another page; or that
//      shelf is not the last of the unit, or is more than a decoration; or a page has not, in a comment of its
//      first twenty lines and in the console, the listing for the curious (src/lib/listing.mjs);
//   7. the languages: the engine's mechanism, every page in English and in French, no French without
//      JavaScript (scripts/lib/check-languages.mjs); every text of a member marked with the language its
//      sheet writes it in, English when it writes it once (check-page.mjs, memberLangProblems);
//   8. the styles, each page read with the stylesheets it links and no other: a page without them, or without
//      that of its components; an image the CSS names that is not a file of dist/; the palette and the fonts of the charter, each font a file of dist/ served with its
//      licence, nothing asked of another site, 100 KB of fonts at most for a reader of the home page in
//      English or French (scripts/lib/check-fonts.mjs), the contrast of every text on all that is
//      under it, the matter of the furniture included, the focus, no motion unasked for, without an end, costly or flashing, no text that
//      widens a page past 320 px, every frame that scrolls across reached by the keyboard and named, no table taken apart, every box standing on its shelf, its place kept before its image comes, every row of the catalog with its
//      shelf, nothing of the low shelf that reacts to the pointer, the links of the home page over the whole of the box and of the label they lead from, that of the plate its button alone, lit by the pointer on it alone, the bar of the header above it all, the colour given to the browser that of the header (scripts/lib/check-style.mjs, check-motion.mjs, check-contrast.mjs, check-bar.mjs, check-shelves.mjs, check-clicks.mjs, check-parts.mjs, matter.mjs, check-reflow.mjs); the images of the furniture
//      the home page loads over 200 KB together. No measure of the drawing is held, on purpose;
//   9. a page shows an image, or names an icon or the image of a card (twitter:image), that is not a file of
//      dist/; or its card (og:image) is not its own.
//
// Each check has a name, printed at the end (« Checks: … ») and before each problem it found; each has, in
// test/check-dist.test.mjs, a dist/ it refuses.
//
// What a member writes in its sheet or its manual is published as written and never fails here: what is
// wrong in it is said by the catalog's report (src/lib/interpretation.mjs).
//
// Run from the repository root, after the build: `node scripts/check-dist.mjs`. It reads the catalog
// the build wrote (.zurp-catalog/) and dist/.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { footOf } from '../src/lib/box-foot.mjs';
import { readMarkdown, siteContent } from '../src/lib/content.mjs';
import { LICENSE_KINDS, catalogContent } from '../src/lib/vocabulary.mjs';
import { inStock } from '../src/lib/foot-label.mjs';
import { withInterpretation } from '../src/lib/interpretation.mjs';
import { SITE_LANG, inLanguage, siteLangOf } from '../src/lib/languages.mjs';
import { licenseBadgePath } from '../src/lib/license-badge.mjs';
import { siteListing } from '../src/lib/listing.mjs';
import { manualImages, manualTabs } from '../src/lib/manual.mjs';
import { servedIconPath } from '../src/lib/product-icon.mjs';
import { provisionalBoxPath } from '../src/lib/provisional-box.mjs';
import { pageOptionsIn } from '../src/lib/sheet-page.mjs';
import { featuredOf, shelvesOf } from '../src/lib/shelves.mjs';
import { SIGNATURE_HEIGHT, SIGNATURE_PATH, SIGNATURE_WIDTH } from '../src/lib/signature-image.mjs';
import { statusBadgePath } from '../src/lib/status-badge.mjs';
import { ENGINE_SLUG, VERSION, buildDate, builtCommit, shortRev } from '../zurp-o-matic/build-stamp.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';
import { iconsProblems, strayIcons } from './lib/check-icons.mjs';
import { installArtifactProblems, installDistProblems } from './lib/check-install.mjs';
import { langPageProblems, noScriptProblems, problemsInEachLanguage } from './lib/check-languages.mjs';
import { manualDirProblems, manualOriginalProblems, manualPageProblems, unpublishedProblems } from './lib/check-manual.mjs';
import { PAGE_FIELDS, PICTURE_SIDE, decorPictureProblems, frameProblems, homeLanguageProblems, homeProblems, listingProblems, memberLangProblems, posterPictureProblems, productPageProblems } from './lib/check-page.mjs';
import { MAX_FONT_BYTES, commonFontsOf, faceProblems, fontLicenceProblems, preloadProblems, thirdPartyProblems } from './lib/check-fonts.mjs';
import { reflowCheck } from './lib/check-reflow.mjs';
import { barProblems, themeProblems } from './lib/check-bar.mjs';
import { areaProblems } from './lib/check-clicks.mjs';
import { contrastCheck, focusCheck } from './lib/check-contrast.mjs';
import { animationProblems, motionProblems } from './lib/check-motion.mjs';
import { newTabProblems, scrollProblems, tableLayoutProblems, tableProblems } from './lib/check-parts.mjs';
import { reservedProblems, rowProblems, standingProblems, stillProblems, wholeImageProblems } from './lib/check-shelves.mjs';
import { fontProblems, generatedTextProblems, paletteProblems, sheetProblems } from './lib/check-style.mjs';
import { descendants, inlineStyles, linkedSheets, treeOf } from './lib/html.mjs';
import { imagesOf, mattersOf, missingImagesOf, opaque } from './lib/matter.mjs';

const MAX_IMAGE_BYTES = 600 * 1024;
/** What the images of the furniture the home page loads may weigh, together. */
const MAX_MATTER_BYTES = 200 * 1024;
const IMAGE = /\.(webp|jpe?g|png|avif|gif|svg|ico)$/i;
const HOME = 'index.html';
const SITE_CARD = 'brand/site-card.jpg';
/** The originals of the pictures of the home page that are a decoration, by their mark (data-<name>). */
const DECOR = { sticker: 'src/assets/brand/diy-sticker.png', carton: 'src/assets/brand/zurp-industries-carton.webp' };
/** The files that do not depend on the catalog, each with its size when it is an image others count on. */
const FIXED = {
  'brand/avatar.png': [480, 480],
  'brand/zurp-plate.webp': [800, null],
  [SIGNATURE_PATH]: [SIGNATURE_WIDTH, SIGNATURE_HEIGHT],
  [SITE_CARD]: [1200, 630],
  'favicon.ico': null,
  'favicon-16.png': [16, 16],
  'favicon-32.png': [32, 32],
  'icon-192.png': [192, 192],
  'apple-touch-icon.png': [180, 180],
};
/** Where the poster of a product is served: for the READMEs, and for the list of products of the organisation's, which shows it when the product has no icon. */
const POSTER_FOLDERS = ['brand/posters', 'brand/shelf'];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
if (!existsSync(join(dist, HOME))) {
  console.error(`FAIL: no ${join(dist, HOME)} — run the build first.`);
  process.exit(1);
}
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk(dist).map((abs) => ({ abs, rel: relative(dist, abs).split(sep).join('/') }));
/** `make`, a function of one text whose answer does not change while this script runs: made once for each. */
const once = (make) => {
  const made = new Map();
  return (key) => {
    if (!made.has(key)) made.set(key, make(key));
    return made.get(key);
  };
};
const read = once((rel) => readFileSync(join(dist, rel), 'utf8'));
const served = (rel) => existsSync(join(dist, rel)) && statSync(join(dist, rel)).isFile();
/** What each check found, by its name, in the order they are played. */
const found = new Map();
/** Plays the check `name`: `problems`, what it found, on a page or on all of dist/. A check has one name, and test/check-dist.test.mjs a defect for each. */
const check = (name, problems) => found.set(name, [...(found.get(name) ?? []), ...problems]);

// --- 1. The weight of the images -----------------------------------------------------------------
const images = files.filter((f) => IMAGE.test(f.rel)).map((f) => ({ ...f, size: statSync(f.abs).size }));
check('image-weight', images.filter((f) => f.size > MAX_IMAGE_BYTES).map((f) => `image too heavy: dist/${f.rel} is ${f.size} bytes > ${MAX_IMAGE_BYTES} bytes (600 KB)`));
console.log(`Images: ${images.length}, each under 600 KB unless said below`);

// --- 2. The pages --------------------------------------------------------------------------------
// The products as the pages read them: with the site's interpretation (src/data/catalog.ts).
const built = await loadBuiltCatalog();
const products = built.products.map((p) => withInterpretation(p, (sha256) => readFileSync(artifactFile(root, sha256))));
const expected = [HOME, ...products.map((p) => `${p.slug}/index.html`)];
const pages = files.map((f) => f.rel).filter((rel) => rel.endsWith('index.html'));
check('catalog-empty', products.length ? [] : ['the built catalog holds no product']);
check('page-missing', expected.filter((page) => !pages.includes(page)).map((page) => `missing page: dist/${page}`));
check('page-unexpected', pages.filter((page) => !expected.includes(page)).map((page) => `unexpected page (no product of the catalog): dist/${page}`));
const here = expected.filter((page) => pages.includes(page));
/** The products whose page is there, each with it. */
const productPages = products.map((p) => [p, `${p.slug}/index.html`]).filter(([, page]) => here.includes(page));
console.log(`Pages: ${here.length}, from the catalog read on ${built.read}: ${products.map((p) => p.slug).join(', ')}`);

// --- 3. The stable addresses ---------------------------------------------------------------------
const stable = Object.entries({
  ...FIXED,
  ...Object.fromEntries(
    products.flatMap((p) => [
      [`brand/social/${p.slug}.jpg`, [1280, 640]],
      [statusBadgePath(p.slug), null],
      ...LICENSE_KINDS.map((kind) => [licenseBadgePath(p.slug, kind), null]),
      ...(p.posterPath === null ? [[provisionalBoxPath(p.slug), null]] : POSTER_FOLDERS.map((folder) => [`${folder}/${p.slug}.webp`, null])),
      ...(p.iconFile === null ? [] : [[servedIconPath(p.slug), null]]),
    ]),
  ),
});
check('address-missing', stable.filter(([path]) => !served(path)).map(([path]) => `missing file at a stable address: dist/${path}`));
for (const [path, size] of stable.filter(([path, size]) => size && served(path))) {
  const { width, height } = await sharp(join(dist, path)).metadata();
  check('address-size', width === size[0] && (size[1] === null || height === size[1]) ? [] : [`dist/${path} is ${width} × ${height}, expected ${size[0]} × ${size[1] ?? 'its proportions'}`]);
}
const bare = products.filter((p) => p.posterPath === null);
check('poster-stray', bare.flatMap((p) => POSTER_FOLDERS.map((folder) => [p, `${folder}/${p.slug}.webp`])).filter(([, path]) => served(path)).map(([p, path]) => `dist/${path} is served: ${p.slug} has no poster`));
check('icon-stray', strayIcons(files.map((f) => f.rel), products));
check('icon-pictures', await iconsProblems(products, dist, root));
console.log(`Stable addresses: ${stable.length}; icons: ${products.filter((p) => p.iconFile !== null).map((p) => p.slug).join(', ') || 'none'}`);

// --- 4. What the products install ----------------------------------------------------------------
check('install-config', installArtifactProblems(readConfig(root).artifacts).map((p) => `zurp-o-matic.yml: ${p}`));
check('install-files', installDistProblems(dist, products));

// --- 5. The manuals ------------------------------------------------------------------------------
const options = once((lang) => pageOptionsIn(root, lang));
const siteIn = once((lang) => siteContent(root, lang));
for (const p of products) {
  check('manual-folder', manualDirProblems(dist, p));
  check('manual-original', manualOriginalProblems(files, p));
}
for (const [p, page] of productPages) check('manual-page', manualPageProblems(read(page), p, options));
check('manual-unpublished', unpublishedProblems(files));
console.log(`Manuals: ${products.filter((p) => manualTabs(p)).length}, their images: ${products.reduce((n, p) => n + manualImages(p).length, 0)}`);

// --- 6. What the pages say -----------------------------------------------------------------------
// The build's day: today's, or yesterday's for a build just before midnight (UTC). The version is the engine's.
const rev = shortRev(builtCommit({ root }));
const builds = [buildDate(), buildDate(new Date(Date.now() - 864e5))].map((date) => ({ date, rev, version: VERSION }));
const engineHref = products.some((p) => p.slug === ENGINE_SLUG) ? `/${ENGINE_SLUG}/` : null;
const stock = inStock(products);
const listing = siteListing(root);
for (const page of here) {
  check('listing', listingProblems(read(page), `dist/${page}`, listing));
  check(
    'frame',
    problemsInEachLanguage(read(page), (html, lang) => {
      const site = siteIn(siteLangOf(lang));
      return frameProblems(html, `dist/${page}`, { home: page === HOME, site, pitch: readMarkdown('home/pitch.md', root, siteLangOf(lang)).trim(), builds, engineHref, stock });
    }),
  );
}
check(
  'home',
  problemsInEachLanguage(read(HOME), (html, lang) => {
    const own = siteLangOf(lang);
    const inLang = products.map((p) => inLanguage(p, lang ?? SITE_LANG, PAGE_FIELDS));
    return homeProblems(html, {
      products: inLang,
      shelves: shelvesOf(catalogContent(root, own).sections, inLang),
      site: siteIn(own),
      options: options(own),
    });
  }),
);
const featured = featuredOf(products, siteContent(root).featured);
check('home-languages', homeLanguageProblems(read(HOME), products, featured));
check('member-languages', memberLangProblems(read(HOME), featured, products, `dist/${HOME}`));
for (const [p, page] of productPages) {
  check('product-page', productPageProblems(read(page), p, options));
  check('member-languages', memberLangProblems(read(page), p, [p], `dist/${page}`));
}

/** An image as a browser shows it, its EXIF orientation applied. */
const measure = async (file) => {
  const { width, height } = (await sharp(file).metadata()).autoOrient;
  const small = await sharp(file).autoOrient().resize(PICTURE_SIDE, PICTURE_SIDE, { fit: 'fill' }).flatten().toColourspace('srgb').raw().toBuffer();
  return { width, height, small: new Uint8Array(small), opaque: await opaque(file) };
};
let pictures = 0;
for (const p of products.filter((x) => x.posterFile)) {
  const { problems, files: compared } = await posterPictureProblems([HOME, `${p.slug}/index.html`].filter(served).map(read), p, dist, join(root, '.zurp-catalog', 'posters', p.posterFile), measure);
  check('poster-pictures', problems);
  pictures += compared;
}
const others = Object.fromEntries(here.filter((page) => page !== HOME).map((page) => [page, read(page)]));
const decor = [];
for (const [name, source] of Object.entries(DECOR)) {
  const { problems, files: compared } = await decorPictureProblems(name, read(HOME), others, dist, join(root, source), measure);
  check(`${name}-pictures`, problems);
  decor.push(`${compared} of the ${name}`);
}
console.log(`What the pages say: the frame, the shelves, ${products.length} product page(s), in each language; ${pictures} picture(s) of the posters, ${decor.join(', ')}, whole`);

// --- 7. The languages ----------------------------------------------------------------------------
for (const page of here) {
  check('languages', langPageProblems(read(page), `dist/${page}`));
  check('no-script', noScriptProblems(read(page), `dist/${page}`));
}

// --- 8. The styles -------------------------------------------------------------------------------
const sheets = new Map(files.filter((f) => f.rel.endsWith('.css')).map((f) => [`/${f.rel}`, readFileSync(f.abs, 'utf8')]));
/** The CSS a browser reads a page with: the stylesheets it links, and its own styles. */
const cssOf = once((page) => [...linkedSheets(read(page)).map((href) => sheets.get(href) ?? ''), inlineStyles(read(page))].join('\n'));
const arrow = siteContent(root).product.newTabArrow;
let texts = 0;
let lowest = Infinity;
let focusable = 0;
let widths = [];
const matters = await mattersOf([...sheets.values()].join('\n'), dist);
const boxFiles = products.map((p) => [p.slug, p.posterFile ? join(root, '.zurp-catalog', 'posters', p.posterFile) : join(dist, provisionalBoxPath(p.slug))]).filter(([, file]) => existsSync(file));
const feet = new Map(await Promise.all(boxFiles.map(async ([slug, file]) => [slug, await footOf(file)])));
const sizes = new Map(await Promise.all(boxFiles.map(async ([slug, file]) => [slug, (await sharp(file).metadata()).autoOrient])));
for (const page of here) {
  const html = read(page);
  const where = `dist/${page}`;
  check('stylesheets', sheetProblems(html, where, sheets));
  // Without a style, a page has every defect below: the one above says it.
  if (!linkedSheets(html).length) continue;
  const css = cssOf(page);
  check('css-images', missingImagesOf(css, dist).map((url) => `${where}: its CSS names the image ${url}, which is not a file of dist/`));
  check('palette', paletteProblems(css, where));
  check('fonts', fontProblems(css, where));
  check('third-party', thirdPartyProblems(html, css, where));
  check('font-faces', faceProblems(css, dist, where));
  check('font-preload', preloadProblems(html, css, where));
  check('motion', motionProblems(css, where));
  check('animations', animationProblems(css, where));
  check('css-texts', generatedTextProblems(css, where));
  const contrasted = contrastCheck(html, css, where, matters);
  check('contrast', contrasted.problems);
  const focused = focusCheck(html, css, where, matters);
  check('focus', focused.problems);
  const flow = reflowCheck(html, css, where);
  check('reflow', flow.problems);
  check('whole-images', wholeImageProblems(html, css, where));
  check('low-shelf-still', stillProblems(html, css, where));
  check('boxes-standing', standingProblems(html, css, where, (slug) => feet.get(slug)));
  check('boxes-reserved', reservedProblems(html, css, where, (slug) => sizes.get(slug)));
  check('rows', rowProblems(html, css, where));
  check('click-areas', areaProblems(html, css, where));
  check('bar', barProblems(html, css, where));
  check('theme-color', themeProblems(html, css, where));
  check('new-tabs', newTabProblems(html, where, arrow));
  check('tables', tableProblems(html, where));
  check('tables-whole', tableLayoutProblems(html, css, where));
  check('scrolling-frames', scrollProblems(html, css, where));
  texts += contrasted.texts;
  lowest = Math.min(lowest, contrasted.lowest);
  focusable += focused.elements;
  widths = flow.widths;
}
console.log(`Styles: ${sheets.size} stylesheet(s); ${texts} text(s) read at rest, under the pointer and focused, the lowest contrast ${lowest.toFixed(2)}:1; ${focusable} focusable element(s); no text widens a page, at ${widths.join(', ')} px`);

check('font-licences', fontLicenceProblems(dist, root));

const weight = [...imagesOf(cssOf(HOME), dist).values()].reduce((n, bytes) => n + bytes.length, 0);
check('furniture-weight', weight > MAX_MATTER_BYTES ? [`the images of the furniture the home page loads weigh ${weight} bytes together > ${MAX_MATTER_BYTES} bytes (200 KB)`] : []);
const fonts = commonFontsOf(read(HOME), cssOf(HOME), dist);
const fontsWeight = [...fonts.values()].reduce((n, size) => n + size, 0);
check('font-weight', fontsWeight > MAX_FONT_BYTES ? [`the fonts a reader of English or French loads for the home page weigh ${fontsWeight} bytes together > ${MAX_FONT_BYTES} bytes (100 KB)`] : []);
console.log(`Fonts: the home page loads ${fonts.size} file(s) in English or French, ${fontsWeight} bytes: ${[...fonts].map(([url, size]) => `${url} ${size}`).join(', ')}`);
console.log(`Furniture: ${matters.size} image(s) read under the texts; the home page loads ${weight} bytes of them`);

// --- 9. The images, the icons and the cards the pages name ---------------------------------------
const site = new URL(readConfig(root).site);
let named = 0;
for (const page of here) {
  const nodes = descendants(treeOf(read(page)));
  const pointed = nodes.filter((n) => ['img', 'source'].includes(n.tag)).flatMap((n) => [n.attrs.src, ...(n.attrs.srcset ?? '').split(',').map((c) => c.trim().split(/\s+/)[0])]);
  const icons = nodes.filter((n) => n.tag === 'link' && /(^|[\s-])icon([\s-]|$)/i.test(n.attrs.rel ?? '')).map((n) => n.attrs.href);
  const cardOf = (name) => nodes.find((n) => n.tag === 'meta' && [n.attrs.property, n.attrs.name].includes(name))?.attrs.content;
  // The card itself (og:image) is told by its address, a stable one (3): that it is a file is said there.
  const urls = [...pointed, ...icons, cardOf('twitter:image')].filter(Boolean).filter((url) => new URL(url, site).protocol !== 'data:');
  const isFile = (url) => new URL(url, site).host === site.host && served(decodeURIComponent(new URL(url, site).pathname).slice(1));
  check('named-images', urls.filter((url) => !isFile(url)).map((url) => `dist/${page}: the image ${url} is not a file of dist/`));
  const want = page === HOME ? SITE_CARD : `brand/social/${dirname(page)}.jpg`;
  check('card', cardOf('og:image') === new URL(want, site).href ? [] : [`dist/${page}: its card is ${cardOf('og:image') ?? 'missing'}, expected /${want}`]);
  named += urls.length;
}
console.log(`Images named by the pages: ${named}, each a file of dist/`);

const errors = [...found].flatMap(([name, problems]) => problems.map((problem) => `[${name}] ${problem}`));
console.log(`Checks: ${found.size} — ${[...found.keys()].join(', ')}`);
if (errors.length) {
  console.error([`\nFAIL: ${errors.length} problem(s)`, ...errors.map((e) => `  - ${e}`)].join('\n'));
  // Not process.exit(), which would cut the end of a long list off when it is read through a pipe.
  process.exitCode = 1;
} else console.log('\nOK: dist/ is what the catalog and content/ say.');
