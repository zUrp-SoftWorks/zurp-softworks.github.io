// The guards of the styles (scripts/lib/check-style.mjs, check-motion.mjs, check-contrast.mjs,
// check-shelves.mjs, check-clicks.mjs, check-parts.mjs, check-reflow.mjs) hold on the pages the build wrote,
// and bite (the bar of the header: test/header.test.mjs): each property lost, on a copy of the CSS or of a page, is said. No measure of the
// drawing is tested, on purpose. Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import sharp from 'sharp';

import { PALETTE } from '../src/lib/palette.mjs';
import { cascadeOf, contrast, cssRules, matches, splitTop, parseColour, readColour, readingsOf, widthGroupsOf } from '../scripts/lib/cascade.mjs';
import { reflowCheck } from '../scripts/lib/check-reflow.mjs';
import { areaProblems } from '../scripts/lib/check-clicks.mjs';
import { contrastCheck, focusCheck } from '../scripts/lib/check-contrast.mjs';
import { animationProblems, motionProblems } from '../scripts/lib/check-motion.mjs';
import { newTabProblems, scrollProblems, tableLayoutProblems, tableProblems } from '../scripts/lib/check-parts.mjs';
import { reservedProblems, rowProblems, standingProblems, stillProblems, wholeImageProblems } from '../scripts/lib/check-shelves.mjs';
import { fontProblems, generatedTextProblems, paletteProblems } from '../scripts/lib/check-style.mjs';
import { matter, matterOf, missingImagesOf } from '../scripts/lib/matter.mjs';
import { descendants, inlineStyles, parseHtml } from '../scripts/lib/html.mjs';
import { DIST, NOT_BUILT, ROOT, cssOf, homePage, matters, mutant, pageOf, sheets } from './support.mjs';

const skip = { skip: NOT_BUILT };
const says = (problems, re) => assert.match(problems.join('\n'), re);

test('1. the palette: the seven colours of the charter, written here by hand, are the site\'s; a token changed, a colour written beside them, a mix of none of them, or the green out of a screen fails', skip, () => {
  assert.deepEqual({ ...PALETTE }, { charcoal: '#22211f', smoked: '#383632', ivory: '#e8d8b5', yellow: '#f4bb19', orange: '#ed7517', red: '#c51c24', phosphor: '#9ccb83' });
  const css = cssOf(homePage());
  assert.deepEqual(paletteProblems(css, 'p'), []);
  says(paletteProblems(mutant(css, '--yellow:#f4bb19', '--yellow:#f4bb1a'), 'p'), /--yellow is #f4bb1a on :root, the charter's is #f4bb19/);
  for (const [rule, colour] of [['.x{color:#fff}', '#fff'], ['.x{border:1px solid rgb(1 2 3)}', 'rgb'], ['.x{background:linear-gradient(red,var(--red))}', 'red'], ['.x{color:color-mix(in srgb,#123456 20%,var(--ivory))}', 'color-mix'], ['.x{box-shadow:0 0 3px color-mix(in srgb,black,white)}', 'color-mix']]) {
    says(paletteProblems(`${css}${rule}`, 'p'), new RegExp(`\`\\.x\` writes the colour ${colour.replace(/[-#]/g, '\\$&')}`));
  }
  assert.deepEqual(paletteProblems(`${css}.x{color:color-mix(in srgb,var(--red) 20%,black)}`, 'p'), [], 'a shade of the palette');
  says(paletteProblems(`${css}.x{color:var(--phosphor)}`, 'p'), /`\.x` uses --phosphor/);
});

test('2. the fonts: the three families of the charter; another one fails (their files: test/fonts.test.mjs)', skip, () => {
  const css = cssOf(homePage());
  assert.deepEqual(fontProblems(css, 'p'), []);
  says(fontProblems(mutant(css, /--font-title:"?Barlow Condensed"?/, '--font-title:Impact'), 'p'), /--font-title begins with "Impact" on :root, expected Barlow Condensed/);
  says(fontProblems(`${css}.x{font-family:Georgia,serif}`, 'p'), /`\.x` is set in Georgia,serif/);
  says(fontProblems(`${css}.x{font:12px Georgia}`, 'p'), /`\.x` writes the shorthand font/);
});

test('3. the motion: none on the pages for a reader who asked for reduced motion; a transition, an animation or a smooth scroll out of a query on the reduced motion fails, inside it passes', skip, () => {
  const css = cssOf(pageOf('chimera'));
  assert.deepEqual(motionProblems(css, 'p'), []);
  for (const rule of ['.x{transition:color .2s}', '.x{animation:spin 1s infinite}', 'html{scroll-behavior:smooth}', '@media (min-width:600px){.x{transition:all 1s}}', '@media (prefers-reduced-motion:reduce){.x{animation:a 1s}}']) says(motionProblems(`${css}${rule}`, 'p'), /moves .* for a reader who asked for reduced motion/);
  assert.deepEqual(motionProblems(`${css}@media (prefers-reduced-motion:no-preference){.x{transition:color .2s}}.y{transition:none}`, 'p'), []);
});

test('4. the contrast: every text of the pages at 4.5:1 at least, at rest, under the pointer and focused; a text too dark, a ground too close, a gradient, a hover, an opacity, a mask, an image that cannot be read under a text fails', skip, async () => {
  const under = await matters();
  assert.equal(contrast(parseColour('#000'), parseColour('#fff')), 21);
  assert.equal(contrast(parseColour('#777'), parseColour('#fff')).toFixed(2), '4.48');
  for (const html of [homePage(), ...['starminator', 'gremlin', 'mirage', 'basilisk'].map(pageOf)]) {
    const { problems, texts, lowest } = contrastCheck(html, cssOf(html), 'p', under);
    assert.deepEqual(problems, []);
    assert.ok(texts > 30 && lowest >= 4.5 && lowest < 21, `${texts} texts read, ${lowest}`);
  }
  const html = homePage();
  const css = cssOf(html);
  const bites = (rule, re) => says(contrastCheck(html, `${css}${rule}`, 'p', under).problems, re);
  bites('p{color:var(--red)!important}[data-pitch]{color:var(--red)}[data-pitch] *{color:var(--red)}', /« Rewritten from scratch\. .*at rest: #c51c24 on #[0-9a-f]{6}, [1-3]\.\d+:1, expected 4\.5:1/);
  bites('.label[data-label]{background-color:var(--smoked)}', /\[data-label-field="[a-z]+"\].*: #22211f on #[0-3][0-9a-f]{5}/);
  bites('div.canopy-face{background-image:linear-gradient(var(--smoked),var(--ivory))}', / to #e8d8b5, 1\.00:1/);
  bites('a.button[data-new-link]:hover{color:var(--yellow)}', /under the pointer: #f4bb19 on #f4bb19, 1\.00:1/);
  bites('main{opacity:.6}', /opacity: \.?0?\.6 on <main>: its contrast cannot be read/);
  bites('[data-fascia] .words{opacity:.9}', /opacity: \.9 on <div\.words>: its contrast cannot be read/);
  // On a product's page, whose name stands on the wall.
  const product = pageOf('starminator');
  says(contrastCheck(product, `${cssOf(product)}main{background:url(/x.png)}`, 'p', under).problems, /an image under it \(<main\b[^>]*>\)/);
  bites('.canopy .headline{mask:url(/x.png)}', /mask: url\(\/x\.png\) on <h2\.headline>: its contrast cannot be read/);
  bites('[data-pitch] *{color:color-mix(in srgb,var(--ivory) 40%,transparent)}', /cannot be read, or is translucent/);
});

test('5. the focus: every link and button has its ring, at 3:1 on its ground; none, a thin one, one of the ground\'s colour fails', skip, async () => {
  const under = await matters();
  const html = pageOf('starminator');
  const css = cssOf(html);
  const { problems, elements } = focusCheck(html, css, 'p', under);
  assert.deepEqual(problems, []);
  assert.ok(elements >= 5, `${elements} elements`);
  const home = homePage();
  const homeCss = cssOf(home);
  assert.deepEqual(focusCheck(home, homeCss, 'p', under).problems, []);
  const bites = (rule, re) => says(focusCheck(home, `${homeCss}${rule}`, 'p', under).problems, re);
  bites('a:focus-visible{outline:none}', /the focus of <a.* outline: none, expected a solid line/);
  bites('a:focus-visible{outline:1px solid var(--ring)}', /expected a solid line of 2 px/);
  bites('button:focus{outline-width:0}', /<button.*outline-width written over it/);
  bites('.paper.label{--ring:var(--yellow)}', /its ring #f4bb19 on #[0-9a-f]{6}, 1\.\d+:1, expected 3:1/);
  // The link laid over a box, out of the reach of the keyboard, is left out: it alone, and only so.
  const read = (from, to) => focusCheck(mutant(home, from, to), homeCss, 'p', under).problems;
  const [over] = home.match(/<a class="box-link"[^>]*>/);
  for (const lost of [' tabindex="-1"', ' aria-hidden="true"', ' data-box-link']) says(read(over, over.replace(lost, '')), /the focus of <a\.box-link.*the ground around it cannot be read|its ring/);
  says(focusCheck(mutant(home, over, (x) => `<a class="scuff" href="/" tabindex="-1" aria-hidden="true"></a>${x}`), `${homeCss}a.scuff:focus-visible{outline:none}`, 'p', under).problems, /the focus of <a\.scuff>.* outline: none/);
});

test('6. no text widens a page past 320 px: every page holds, Chimera\'s long words and its manual among them; a text that does not break, a track that takes its width, a frame that does not scroll, an element set wider fails', skip, () => {
  for (const html of [homePage(), ...['chimera', 'starminator', 'basilisk'].map(pageOf)]) {
    const { problems, widths } = reflowCheck(html, cssOf(html), 'p');
    assert.deepEqual(problems, []);
    assert.ok(widths.includes(320));
  }
  const html = pageOf('chimera');
  const css = cssOf(html);
  const bites = (rule, re) => says(reflowCheck(html, `${css}${rule}`, 'p').problems, re);
  bites('body{overflow-wrap:break-word}', /does not break inside a word \(overflow-wrap: break-word/);
  // Said of every width it is found at, in their order, whatever other rules come and go between.
  bites('@media (width < 640px), (width >= 1200px){body{overflow-wrap:break-word}}', /does not break inside a word .* — at 320, 390, 575, 576, 577, 639, 1200, 1201 px$/m);
  const comes = 'p{overflow-wrap:break-word}@media (600px <= width < 800px){p{color:red}}@media (width >= 1000px){p{overflow-wrap:anywhere}}';
  says(reflowCheck('<body><p>Unbreakableword</p></body>', comes, 'p').problems, / — at 320, 390, 599, 600, 601, 799, 800, 801, 999 px$/);
  bites('[data-tagline]{white-space:nowrap}', /never wraps \(white-space: nowrap\)/);
  bites('.top-card{grid-template-columns:auto}[data-astro-cid] .top-card{grid-template-columns:auto}main .top .top-card{grid-template-columns:auto}', /is an item of the grid .*top-card.*`grid-template-columns: auto`/);
  bites('main section.block[data-block] .frame{overflow-x:visible}', /never wraps|does not break/);
  bites('main .manual-text[data-manual-text] pre{overflow-x:visible}', /a block of code of the manual, scrolls in no frame/);
  bites('main{min-width:340px}', /is set to min-width: 340px, wider than the column of a 320 px screen/);
});

test('7. the box of a product, the sign, the sticker and the carton are shown whole: a rule that crops, stretches or clips them fails', skip, () => {
  const html = pageOf('starminator');
  const css = cssOf(html);
  assert.deepEqual(wholeImageProblems(html, css, 'p'), []);
  for (const [rule, re] of [['img[data-box]{object-fit:cover}', /object-fit: cover/], ['main .place img[data-box]{height:300px}', /height: 300px/], ['img[data-box]{aspect-ratio:1}', /aspect-ratio: 1/], ['main .place img[data-box]{width:100%;max-height:300px}', /a max-height and width: 100%/], ['img[data-sign]{clip-path:inset(4px)}', /clip-path/]]) says(wholeImageProblems(html, `${css}${rule}`, 'p'), re);
  const home = homePage();
  assert.deepEqual(wholeImageProblems(home, cssOf(home), 'p'), []);
  says(wholeImageProblems(home, `${cssOf(home)}img[data-sticker]{object-fit:cover}`, 'p'), /data-sticker.*object-fit: cover/);
  for (const [rule, re] of [['object-fit:cover', /data-carton.*object-fit: cover/], ['height:90px', /data-carton.*height: 90px/], ['clip-path:inset(4px)', /data-carton.*clip-path/]]) says(wholeImageProblems(home, `${cssOf(home)}main .low .carton img[data-carton]{${rule}}`, 'p'), re);
});

test('18. nothing of the low shelf changes under the pointer: a rule that lifts its carton, or lights its shelf, fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.deepEqual(stillProblems(html, css, 'p'), []);
  says(stillProblems(html, `${css}main .low .carton img[data-carton]:hover{translate:0 -4px}`, 'p'), /data-carton.*reacts to the pointer \(translate: 0 -4px\)/);
  says(stillProblems(html, `${css}.low:hover .carton{cursor:pointer}`, 'p'), /carton.*reacts to the pointer \(cursor: pointer\)/);
});

test('8. a new tab says so, a table has its header cells and its name, the CSS writes no word', skip, () => {
  const html = pageOf('gremlin');
  assert.deepEqual([...newTabProblems(html, 'p', '↗'), ...tableProblems(html, 'p'), ...generatedTextProblems(cssOf(html), 'p')], []);
  says(newTabProblems(html.replaceAll('↗', ''), 'p', '↗'), /opens a new tab without ↗/);
  says(newTabProblems(html.replaceAll('rel="noopener"', ''), 'p', '↗'), /without rel="noopener"/);
  const link = '<a href="https://example.org/">there <b>↗</b></a>';
  says(newTabProblems(`<main><p>${link}</p></main>`, 'p', '↗'), /the link to "https:\/\/example\.org\/" shows ↗, it does not open a new tab/);
  assert.deepEqual(newTabProblems(`<main><div data-manual-text>${link}</div></main>`, 'p', '↗'), [], 'the words of a member');
  says(tableProblems(html.replaceAll(/<(\/?)th\b/g, '<$1td'), 'p'), /has no header cell/);
  says(tableProblems(mutant(html, /<table([^>]*) aria-labelledby="[^"]*"/, '<table$1'), 'p'), /has no name/);
  says(generatedTextProblems('.x::before{content:"New!"}', 'p'), /writes the text "New!" in the CSS/);
});

test('9. the reader of the CSS (scripts/lib/cascade.mjs): selectors, specificity and mixes as a browser reads them', () => {
  const tree = parseHtml('<body><ul class="a"><li>x</li><li id="b" data-k="v">y<b>z</b></li></ul></body>');
  const [, , , li, b] = descendants(tree);
  for (const [selector, el, want] of [['ul > li:last-child', li, true], ['.a b', b, true], ['.a > b', b, false], ['li + li', li, true], ['[data-k=v]', li, true], ['li:not([data-k])', li, false], ['li:hover', li, false], ['#b:has(b)', li, true]]) assert.equal(matches(selector, el), want, selector);
  assert.equal(matches('li:hover', li, { states: ['hover'] }), true);
  assert.deepEqual(readColour('color-mix(in srgb, #ffffff 25%, black)'), { r: 63.75, g: 63.75, b: 63.75, a: 1 });
  assert.equal(readColour('color-mix(in srgb, #ffffff 40%, transparent)').a, 0.4);
  assert.equal(readColour('var(--x)'), null);
  // A style="" attribute is read on its own element, and on no other that has one.
  const styled = '<body><i style="--a:1"></i><b style="--b:2"></b></body>';
  const [, i, other] = descendants(parseHtml(styled));
  const cascade = cascadeOf(inlineStyles(styled));
  assert.deepEqual([i, other].map((n) => cascade(n, ['--a'], 320)?.value), ['1', undefined]);
  // The widths the same rules apply at, together, wherever they are.
  assert.deepEqual(widthGroupsOf('a{color:red}@media (600px <= width < 800px){a{color:blue}}'), [[320, 390, 599, 800, 801], [600, 601, 799]]);
});

test('10. the matter under a text is read, every pixel of it: the wear of the site made too bright, or too dark, fails, wherever it is laid — on an element, on a pseudo-element, by an element beside the text', skip, async () => {
  const under = await matters();
  const html = homePage();
  const css = cssOf(html);
  const check = (rule, read = under, page = html) => contrastCheck(page, `${css}${rule}`, 'p', read).problems;
  assert.deepEqual(check(''), []);
  // The files of the site, changed: the sheet metal under the ivory texts, the paper under the printed ones.
  const changed = async (name, change) => {
    const url = [...under.keys()].find((u) => u.includes(`/${name}.`));
    const image = await change(sharp(join(ROOT, 'src/assets/furniture', `${name}.webp`)).ensureAlpha());
    return new Map([...under, [url, await matterOf(await image.png().toBuffer())]]);
  };
  says(check('', await changed('metal', (s) => s.linear([1, 1, 1, 6], [0, 0, 0, 0]))), /« Starminator|« [^»]+ » \(<[^)]*data-new-name[^)]*\), at rest: #e8d8b5 on #[0-9a-f]{6}, [1-4]\.\d+:1/);
  says(check('', await changed('paper', (s) => s.linear([1, 1, 1, 4], [0, 0, 0, 0]))), /data-label-field="price".*: #9e161d on #[0-9a-f]{6}, [1-4]\.\d+:1/);
  // One pixel is enough, and a matter from dark to light holds the colour of the text between its ends.
  const dots = (...rgba) => matter(Uint8Array.from(rgba.flat()));
  const read = new Map([...under, ['/bright.png', dots([0, 0, 0, 0], [232, 216, 181, 200])], ['/dark.png', dots([34, 33, 31, 160])], ['/both.png', dots([0, 0, 0, 255], [255, 255, 255, 255])], ['/calm.png', dots([0, 0, 0, 90], [232, 216, 181, 12])]]);
  assert.deepEqual(check('div.plate-face{background-image:url(/calm.png)}', read), []);
  says(check('div.plate-face{background-image:url(/bright.png)}', read), /data-new-name.*: #e8d8b5 on /);
  says(check('div.label.paper{background-image:url(/dark.png)}', read), /data-label-name.*|: #22211f on /);
  says(check('div.plate-face{background-image:url("/both.png")}', read), /: #e8d8b5 on #000000 to #ffffff, 1\.00:1/);
  for (const pseudo of ['::before', ':after']) {
    says(check(`div.plate-face${pseudo}{content:"";position:absolute;inset:0;background:url(/bright.png)}`, read), /data-new-name.*: #e8d8b5 on /);
    says(check(`div.plate-face${pseudo}{content:"";background:var(--ivory)}`, read), /data-new-name.*: #e8d8b5 on /);
  }
  assert.deepEqual(check('div.plate-face::before{background:url(/bright.png)}', read), [], 'without content, a pseudo-element is not drawn');
  assert.deepEqual(check('div.plate::before{content:"";background:url(/bright.png)}', read), [], 'under the opaque face of the plate, it is not seen');
  says(check('div.plate-face::before{content:"";filter:blur(2px);background:url(/calm.png)}', read), /filter: blur\(2px\) on <div\.plate-face\.new-card>::before/);
  const beside = mutant(html, /<h3\b[^>]*data-new-name/, (x) => `<i class="scuff"></i>${x}`);
  says(check('.scuff{position:absolute;inset:0;background:url(/calm.png)}', read, beside), /an element laid beside it by its position, which may lie under it \(<i\.scuff>\)/);
  assert.deepEqual(check('.scuff{position:absolute}', read, beside), [], 'it shows nothing');
});

test('11. every box stands on its shelf: lowered by the margin its image leaves under it, the others not moved; the margin forgotten, one made up, another property that moves a box fails', skip, () => {
  const feet = (slug) => (slug === 'starminator' ? 32 / 1310 : 0);
  for (const page of [homePage(), pageOf('starminator'), pageOf('berserker'), pageOf('kraken')]) assert.deepEqual(standingProblems(page, cssOf(page), 'p', feet), []);
  const html = pageOf('starminator');
  const css = cssOf(html);
  assert.match(html, /<img\b[^>]*style="[^"]*--foot:2\.\d+%"/);
  const floating = html.replaceAll(/--foot:[^";]*/g, '');
  says(standingProblems(floating, cssOf(floating), 'p', feet), /the box of starminator is lowered by translate: 0 0%, its image leaves 2\.44% under it: it floats over the shelf/);
  says(standingProblems(html, `${css}main .place img[data-box]{translate:none}`, 'p', feet), /it floats over the shelf/);
  says(standingProblems(html, `${css}main .place img[data-box]{margin-bottom:20px}`, 'p', feet), /is moved by margin-bottom: 20px/);
  const kraken = pageOf('kraken');
  says(standingProblems(kraken, `${cssOf(kraken)}main .place img[data-box]{translate:0 3%}`, 'p', feet), /the box of kraken is lowered by translate: 0 3%, its image leaves 0\.00% under it: it does not stand where it is seen/);
});

test('19. the place of a box is kept before its image comes, on both levels of the home page and on the product\'s, whatever its proportions, square, high, or drawn by the site: a width left to the image, or to the frame around it, at one width of screen even, the attributes lost, or of other proportions, a box higher than its bound fails', skip, () => {
  const sizeOf = (slug) => ({ starminator: { width: 1200, height: 1310 }, berserker: { width: 720, height: 900 } })[slug] ?? { width: 1254, height: 1254 };
  for (const page of [homePage(), ...['starminator', 'berserker', 'kraken'].map(pageOf)]) assert.deepEqual(reservedProblems(page, cssOf(page), 'p', sizeOf), []);
  const home = homePage();
  const css = cssOf(home);
  const lost = (slug) => `the place of the box of ${slug} is not kept until its image comes: `;
  // As it was: sized by the image alone.
  const before = reservedProblems(home, `${css}main img[data-box][data-slug]{width:auto;max-height:var(--box-height)}`, 'p', sizeOf);
  for (const slug of ['basilisk', 'starminator', 'berserker']) says(before, new RegExp(`${lost(slug)}width: auto, expected a length`));
  for (const width of ['100%', 'min(100%,240px)', 'fit-content', 'calc(50% + 20px)', 'min(240px,var(--unknown))', 'max(100%,240px)', 'clamp(100px,100%,240px)', 'clamp(100px,240px)']) says(reservedProblems(home, `${css}main img[data-box][data-slug]{width:${width}}`, 'p', sizeOf), new RegExp(`${lost('kraken')}width: ${RegExp.escape(width)}`));
  says(reservedProblems(home, `${css}@media (width < 720px){main img[data-box][data-slug]{width:auto}}`, 'p', sizeOf), /width: auto/);
  // A clamp() and a max() are lengths: within its bounds, or over them.
  assert.deepEqual(reservedProblems(home, `${css}main img[data-box][data-slug]{width:clamp(100px,40vw,200px)}`, 'p', sizeOf), []);
  for (const width of ['clamp(100px,40vw,2000px)', 'max(100px,40vw)']) says(reservedProblems(home, `${css}main img[data-box][data-slug]{width:${width}}`, 'p', sizeOf), /the box of kraken is \d{3} px high, over its --box-height: 290 px/);
  says(reservedProblems(home.replaceAll(/--ratio:[\d.]+;?/g, ''), css, 'p', sizeOf), /width: min\(.*var\(--ratio\)\), expected a length/);
  const [img] = home.match(/<img\b[^>]*data-slug="starminator"[^>]*>/);
  const other = (from, to) => reservedProblems(mutant(home, img, mutant(img, from, to)), css, 'p', sizeOf);
  says(other(' height="655"', ''), new RegExp(`${lost('starminator')}its attributes are width="600" height="", its image is 1200 × 1310`));
  says(other(' width="600"', ''), /its attributes are width="" height="655"/);
  says(other('height="655"', 'height="600"'), /its attributes are width="600" height="600", its image is 1200 × 1310/);
  says(other(/--ratio:[\d.]+/, '--ratio:1.2'), /the box of starminator is \d+ px high, over its --box-height: 340 px, at 719 px/);
});

test('12. the rows of the catalog: four places at 1280 px, one on a telephone, without a free place; each row with its panel, its shelf and its edge, the last one full, at every width; a row without its shelf, or not full, fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.deepEqual(rowProblems(html, css, 'p'), []);
  const cascade = cascadeOf(css);
  const nodes = descendants(parseHtml(html));
  const last = nodes.filter((n) => 'data-rows' in n.attrs).at(-1);
  const at = (width) => [cascade(last, ['--places'], width).value, last.children.filter((n) => cascade(n, ['display'], width)?.value !== 'none').length];
  assert.deepEqual([at(1280), at(320)], [['4', 4], ['1', 2]], 'Sphinx, « More software », two free places at 1280 px');
  says(rowProblems(html, `${css}.rows .slot:nth-child(5) .depth.depth{display:none!important}`, 'p'), /the place 5 of <ul\.shelf\.rows\[data-rows\]> shows 0 \[data-depth\], expected 1: its row has none/);
  says(rowProblems(html, `${css}main .rows .slot[data-free]{display:none}`, 'p'), /the last row holds 2 place\(s\) of 4, at 1201 px/);
  says(rowProblems(html, `${css}main .rows .slot[data-free]{display:grid}`, 'p'), /the last row holds/);
});

test('13. the wear of the perforated panel is under its holes and its shadows: its image is the last layer, over the paint alone', skip, () => {
  const [panel] = cssRules(sheets()).filter((r) => r.selectors.includes('.depth-panel')).flatMap((r) => r.declarations).filter((d) => d.property === 'background');
  const layers = splitTop(panel.value, ',').map((l) => (/url\(/.test(l) ? 'wear' : /^radial-gradient\(circle/.test(l) ? 'holes' : /gradient\(/.test(l) ? 'light' : 'paint'));
  assert.deepEqual(layers.slice(-2), ['wear', 'paint']);
  assert.ok(layers.includes('holes') && layers.filter((l) => l === 'wear').length === 1, layers.join());
});

test('14. what one clicks: the link over a box is as large as it and lowered as much, the link of a label covers it whole, at every width; a link not stretched, held by something else, moved, let through, a frame larger than its box, something laid over it fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.deepEqual(areaProblems(html, css, 'p'), []);
  const page = pageOf('starminator');
  assert.deepEqual(areaProblems(page, cssOf(page), 'p'), [], 'the page of a product has none');
  const bites = (rule, re) => says(areaProblems(html, `${css}${rule}`, 'p'), re);
  const [box, label] = ['the box of kraken', 'the label of kraken'].map((name) => `the link of ${name} does not cover it: `);
  // The two links not stretched, or not over all of it.
  bites('main a.box-link[data-box-link]{position:static}', new RegExp(`${box}position: static`));
  bites('main a.box-link[data-box-link]{inset:0 0 50%}', new RegExp(`${box}position: absolute, inset: 0 0 50%`));
  bites('main .label.paper .label-name.label-name a::after{content:none}', new RegExp(`${label}nothing is stretched from it`));
  bites('main .label.paper .label-name.label-name a::after{bottom:40px}', new RegExp(`${label}position: absolute, inset: 0`));
  bites('@media (width >= 700px){main .label.paper .label-name.label-name a::after{inset:auto}}', new RegExp(`${label}position: absolute, inset: auto`));
  // Placed in something smaller, or larger, than what it is to cover.
  bites('main .box-frame.box-frame{position:static}', new RegExp(`${box}it is laid in <div\\.place>`));
  bites('main h4.label-name{position:relative}', new RegExp(`${label}it is laid in <h4\\.label-name`));
  bites('main .label[data-label]{position:static}', new RegExp(`${label}it is laid in <div\\.holder>`));
  for (const rule of ['container-type:inline-size', 'filter:blur(0)', 'contain:layout']) bites(`main h4.label-name{${rule}}`, new RegExp(`${label}it is laid in <h4\\.label-name`));
  // The box and its link apart.
  bites('main a.box-link[data-box-link]{translate:none}', /the link of the box of starminator does not cover it: it is lowered by none, the box by 0 2\.\d+%/);
  bites('main .box-frame.box-frame{width:100%}', new RegExp(`${box}its frame has width: 100%`));
  bites('main .box-frame.box-frame{flex:1}', new RegExp(`${box}its frame has flex: 1`));
  // A click let through, or stopped.
  for (const area of ['.place', '.label']) bites(`main ${area} a{pointer-events:none}`, /hidden, clipped, or lets the click through/);
  bites('main .label .label-data{position:relative}', new RegExp(`${label}<dl\\.label-data> lies over it`));
});

test('16. the plate of the home page: its button alone is to be clicked, and it lights under the pointer on it alone; a link that reaches out of the button, by what is generated from it or what it holds, a button laid over the plate, covered, let through, or lit by the plate, by the box or by a variable of theirs, fails', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  assert.deepEqual(areaProblems(html, css, 'p'), []);
  const bites = (rule, re, page = html) => says(areaProblems(page, `${css}${rule}`, 'p'), re);
  const button = 'main .plate .new-row .button.button';
  // Out of the button: as the link once was, stretched over the plate; on a telephone alone; by what it holds.
  const out = 'the link of the plate is not its button alone: ';
  bites(`${button}::after{content:"";position:absolute;inset:0}`, new RegExp(`${out}<a\\.button\\[data-new-link\\]>::after is generated from it`));
  bites(`@media (width < 720px){${button}::before{content:"";position:absolute;inset:-20px}}`, new RegExp(`${out}<a\\.button\\[data-new-link\\]>::before`));
  for (const rule of ['position:absolute;inset:0', 'position:fixed']) bites(`${button}{${rule}}`, new RegExp(`${out}it is laid over the plate`));
  const held = mutant(html, /(<a\b[^>]*data-new-link[^>]*>)/, '$1<span class="reach"></span>');
  assert.deepEqual(areaProblems(held, css, 'p'), []);
  for (const rule of ['position:absolute', 'margin:-40px', 'scale:3', 'height:300px']) bites(`.reach{${rule}}`, new RegExp(`${out}<span\\.reach>, in it, may reach out of it`), held);
  // Not to be clicked, or covered.
  bites(`${button}{pointer-events:none}`, /the button of the plate is hidden, clipped, or lets the click through/);
  bites('main .plate .plate-back{z-index:3}', /<span\.plate-sheet> lies over the button of the plate/);
  bites('', /<span\.peg\.peg-yellow> lies over the button of the plate/, mutant(html, ' data-peg', ''));
  // Lit by the pointer elsewhere: on the plate, on the box, on one of them at one width, by a colour they change.
  const yellow = '{border-color:var(--yellow);background-color:var(--yellow)}';
  const lit = 'the button of the plate changes with the pointer elsewhere than on it: on .*';
  const [texts, box] = ['<div\\.new-texts>', '<a\\.box-link\\[data-box-link\\]>'];
  bites(`.new-level:has(a:hover) .button${yellow}`, new RegExp(`${lit}${box}`));
  bites(`.plate:hover .button${yellow}`, new RegExp(`${lit}${texts}`));
  bites(`@media (width >= 860px){.new-place:hover + .plate .button${yellow}}`, new RegExp(`${lit}${box}`));
  bites('.plate:hover{--orange:var(--yellow)}', new RegExp(`${lit}${texts}`));
  // Under the pointer on it, it is yellow; on the plate or on the box, as at rest. `:hover` is read as a browser does.
  const nodes = descendants(parseHtml(html));
  const link = nodes.find((n) => 'data-new-link' in n.attrs);
  const ground = (pointed) => widthGroupsOf(css).map(([width]) => cascadeOf(css, { pointed })(link, ['background-color'], width, pointed ? ['hover'] : []).value);
  assert.deepEqual([...new Set(ground(link))], ['var(--yellow)']);
  for (const pointed of [null, link.parent, nodes.find((n) => 'data-plate' in n.attrs), nodes.find((n) => 'data-box-link' in n.attrs)]) assert.deepEqual([...new Set(ground(pointed))], ['var(--orange)']);
});

test('15. under the pointer, the place of a product shows it, whichever of its box and its label is pointed at, without a motion; another place does not', skip, () => {
  const html = homePage();
  const cascade = cascadeOf(cssOf(html));
  const slots = descendants(parseHtml(html)).filter((n) => 'data-slot' in n.attrs);
  const looks = (slot, states) => {
    const inside = descendants(slot);
    const label = inside.find((n) => 'data-label' in n.attrs);
    const link = descendants(label).find((n) => n.tag === 'a');
    return [cascade(label, ['--holder'], 1280, states).value, cascade(link, ['text-decoration', 'text-decoration-line'], 1280, states).value];
  };
  for (const slot of slots) {
    assert.deepEqual(looks(slot, ['hover']), ['var(--yellow)', 'underline'], slot.attrs['data-slot']);
    assert.notDeepEqual(looks(slot, []), looks(slot, ['hover']));
  }
  // By the place, not by the link pointed at: the rule is the slot's, for any link in it.
  const rules = cssRules(sheets()).filter((r) => r.declarations.some((d) => d.property === '--holder' && d.value === 'var(--yellow)'));
  assert.ok(rules.length === 1 && rules[0].selectors.every((s) => s.startsWith('.slot:has(a:hover) ')), JSON.stringify(rules));
});

test('17. the animations: each plays once, changes opacity or transform alone, and flashes three times at most in any second; without an end, repeated, costly, flashing four times in a second, or written so that it cannot be read, one fails', skip, () => {
  const css = cssOf(homePage());
  assert.deepEqual(animationProblems(css, 'p'), []);
  const play = (frames, animation = 'x 1s') => animationProblems(`${css}@keyframes x{${frames}}@media (prefers-reduced-motion:no-preference){.x{animation:${animation}}}`, 'p');
  const plain = 'from{opacity:0}to{opacity:1}';
  assert.deepEqual(play(plain, 'x 200ms ease-in 1, x 1s cubic-bezier(.1,.2,.3,1) both'), []);
  assert.deepEqual(play('0%{opacity:0;transform:none;animation-timing-function:linear}100%{opacity:100%;transform:scale(1)}'), []);
  // The animations of the pages, made endless.
  says(animationProblems(css.replace(/(animation:[^;}]*)/g, '$1 infinite'), 'p'), /plays glass-lights without an end[\s\S]*plays glass-falters without an end/);
  says(play(plain, 'x 1s infinite'), /`\.x` plays x without an end: an animation plays once/);
  says(play(plain, 'x 1s 3'), /plays x 3 times/);
  says(play(plain, 'x 1s;animation-iteration-count:infinite'), /writes animation-iteration-count: infinite, which is not read/);
  says(play(plain, 'y 1s'), /plays an animation whose @keyframes are not found \(y 1s\)/);
  for (const [property, value] of [['box-shadow', 'none'], ['filter', 'none'], ['background-color', 'var(--abs)'], ['width', '10px']]) says(play(`from{${property}:${value}}to{opacity:1}`), new RegExp(`@keyframes x changes ${property}: the browser draws again`));
  // Opposite changes one after the other, in one second: eight of them are four flashes, seven are three.
  const turns = (n) => Array.from({ length: n + 1 }, (_, i) => `${(100 * i) / n}%{opacity:${i % 2}}`).join('');
  assert.deepEqual(play(turns(7)), []);
  says(play(turns(8)), /plays x, 4 flashes in one second, 3 at most/);
  assert.deepEqual(play(turns(8), 'x 3s'), [], 'the same, spread over three seconds');
  // Four flashes in the second half of two seconds, the light held before: the second is not the first one.
  says(play(`0%{opacity:0}${Array.from({ length: 9 }, (_, i) => `${50 + 6 * i}%{opacity:${i % 2}}`).join('')}100%{opacity:0}`, 'x 2s'), /plays x, 4 flashes in one second/);
  assert.deepEqual(play('0%{opacity:0}30%{opacity:.4}60%{opacity:.4}100%{opacity:1}'), [], 'a hold is not a change');
  for (const frames of ['50%{opacity:1}to{opacity:0}', 'from{opacity:0}50%{opacity:1}', 'from{opacity:var(--o)}to{opacity:1}']) says(play(frames), /the opacity of @keyframes x cannot be read/);
});

test('20. what scrolls across is reached by the keyboard, and named in both languages; no part of a table leaves it: its header hides what it says, not its cells', skip, () => {
  for (const slug of ['chimera', 'basilisk', 'gremlin', 'starminator']) {
    const html = pageOf(slug);
    assert.deepEqual([...scrollProblems(html, cssOf(html), 'p'), ...tableLayoutProblems(html, cssOf(html), 'p')], [], slug);
  }
  assert.deepEqual(scrollProblems(homePage(), cssOf(homePage()), 'p'), []);
  const html = pageOf('chimera');
  const css = cssOf(html);
  for (const [name, frame] of [['pre', /<pre\b[^>]*tabindex[^>]*>/], ['div.manual-frame', /<div class="manual-frame"[^>]*>/], ['the measurements', /<div class="frame"[^>]*aria-labelledby="measurements-title"[^>]*>/], ['the file status', /<div class="frame"[^>]*aria-labelledby="status-title"[^>]*>/]]) {
    says(scrollProblems(mutant(html, frame, (tag) => mutant(tag, ' tabindex="0"', '')), css, name), /scrolls across and the keyboard does not reach it/);
    says(scrollProblems(mutant(html, frame, (tag) => mutant(tag, ' role="group"', '')), css, name), /scrolls across without a role and a name/);
    says(scrollProblems(mutant(html, frame, (tag) => mutant(tag, / (aria-labelledby="[^"]*"|data-lang-attrs="[^"]*")/, '')), css, name), /scrolls across without a role and a name in each language of the site \(en, fr\)/);
  }
  says(tableLayoutProblems(html, `${css}main .states thead{position:absolute}`, 'p'), /<thead.* is taken out of its table \(position: absolute\)/);
  says(tableLayoutProblems(html, `${css}main .states thead tr{display:none}`, 'p'), /<tr.* is taken out of its table \(display: none\)/);
  // The titles of the columns are still there, hidden from the eye alone.
  const heads = descendants(parseHtml(html)).filter((n) => 'data-head' in n.attrs && n.children.some((c) => c.attrs.class?.includes('sr-only')));
  assert.deepEqual(heads.map((n) => [n.tag, n.attrs.scope, n.children[0].text]), ['State', 'Item', 'État', 'Élément'].map((head) => ['th', 'col', head]));
});

test('21. Safari does not enlarge the texts by itself: the size is 100 %, under the two names of the property, on every page', skip, () => {
  for (const html of [homePage(), pageOf('starminator')]) {
    const [root] = parseHtml(html).children.filter((n) => n.tag === 'html');
    const cascade = cascadeOf(cssOf(html));
    for (const property of ['-webkit-text-size-adjust', 'text-size-adjust']) assert.equal(cascade(root, [property], 844)?.value, '100%', property);
  }
});

test('22. a @container is read in all its states: a rule inside one is given to what is in such a container alone, as wide as it asks; a text that is lost in a wide one, in a narrow one, or out of the rule that saves it fails; a rule no container of the page holds is not read', skip, async () => {
  const css = '.box{container:foot / inline-size}.in,.out{color:red}@container foot (width < 300px){.in,.out{color:blue}}@media (width >= 600px){@container foot (width >= 500px){.in{color:green}}}@container other (width > 0px){.in{color:pink}}@container not (width < 300px){.in{top:0}}';
  const nodes = descendants(parseHtml('<body><div class="box"><p class="in">x</p></div><p class="out">y</p></body>'));
  const [box, inner, outer] = ['box', 'in', 'out'].map((name) => nodes.find((n) => n.attrs.class === name));
  const cascade = cascadeOf(css);
  assert.deepEqual([box, inner, outer].map(cascade.inside), [true, true, false]);
  const colours = (el) => [[320, 200], [320, 320], [800, 200], [800, 400], [800, 500]].map(([width, room]) => cascade(el, ['color'], { width, room }).value);
  assert.deepEqual([colours(inner), colours(outer)], [['blue', 'red', 'blue', 'red', 'green'], ['red', 'red', 'red', 'red', 'red']]);
  assert.deepEqual([200, 400].map((room) => cascade(inner, ['top'], { width: 800, room })?.value), [undefined, '0']);
  // Every set of rules once, in a container and out of any, no container wider than its screen.
  const readings = readingsOf(css);
  assert.deepEqual(readings.filter((r) => !r.inside).map((r) => r.views.map((v) => v.width)), widthGroupsOf(css));
  assert.deepEqual([...new Set(readings.filter((r) => r.inside).map(({ views: [view] }) => cascade(inner, ['color'], view).value))].sort(), ['blue', 'green', 'red']);
  assert.ok(readings.every((r) => r.views.every((v) => v.room <= v.width)));
  const word = '<body><div class="box"><p>Unbreakableword</p></div></body>';
  says(reflowCheck(word, '.box{container:foot / inline-size}p{overflow-wrap:anywhere}@container foot (width >= 380px){p{overflow-wrap:normal}}', 'p').problems, /does not break inside a word .* — at 390 px$/);
  const table = '<body><div class="box"><table><tr><th>x</th></tr></table></div></body>';
  says(tableLayoutProblems(table, '.box{container:foot / inline-size}@container foot (width < 300px){th{display:none}}', 'p'), /<th> is taken out of its table \(display: none\)/);
  says(scrollProblems(table, '.box{container:foot / inline-size}@container foot (width < 300px){table{overflow-x:auto}}', 'p'), /<table> scrolls across and the keyboard does not reach it/);

  // On the label of the foot, the container of the site.
  const html = homePage();
  const own = cssOf(html);
  const under = await matters();
  const read = (rule) => contrastCheck(html, `${own}${rule}`, 'p', under).problems;
  const pale = '[data-foot-label] dd{color:var(--ivory)!important}';
  const lost = /« A zUrp Industries » .*, at rest: #e8d8b5 on #[0-9a-f]{6} to #e8d8b5, 1\.00:1/;
  assert.deepEqual(read(`@container nowhere (width > 0px){${pale}}`), []);
  for (const query of ['width >= 50rem', 'width < 10rem']) says(read(`@container foot (${query}){${pale}}`), lost);
  says(read(`${pale}@container foot (width >= 10rem){[data-foot-label] dd{color:var(--abs)!important}}`), lost);
});

test('23. `!important` is read as a browser does: over a stronger rule, a later one and a style="" attribute, which wins over it when it says so too; on :root as well', skip, () => {
  const html = '<body><p id="a" class="b" style="top:1px;left:1px!important">x</p></body>';
  const [, p] = descendants(parseHtml(html));
  const cascade = cascadeOf(`.b{color:red ! important;top:2px!important;left:2px!important;margin-top:3px!important}#a{color:blue;margin:0}${inlineStyles(html)}`);
  assert.deepEqual([['color'], ['top'], ['left'], ['margin', 'margin-top']].map((properties) => cascade(p, properties, 320).value), ['red', '2px', '1px', '3px']);
  const css = cssOf(homePage());
  says(paletteProblems(`:root{--yellow:#f4bb1a!important}${css}`, 'p'), /--yellow is #f4bb1a on :root/);
  says(fontProblems(`:root{--font-title:Impact!important}${css}`, 'p'), /--font-title begins with "Impact"/);
});

test('24. an image the CSS names and dist/ has not is told, by its address, whatever it is laid on; what is written in the CSS, a font, a part of the page, another site\'s, which is refused by itself, is not one', skip, () => {
  assert.deepEqual(missingImagesOf(cssOf(homePage()), DIST), []);
  const none = ['url(#shade)', 'url(data:image/svg+xml,%3Csvg/%3E)', 'url(https://example.org/x.png)'].map((url) => `.x{mask:${url}}`).join('');
  assert.deepEqual(missingImagesOf(`${none}@font-face{src:url(/_astro/none.woff2)}.y{background:url(none.webp),url("/favicon-16.png")}.z::before{border-image:url('/none.png') 1}`, DIST), ['none.webp', '/none.png']);
});
