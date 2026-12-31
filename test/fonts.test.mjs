// The fonts of the pages the build wrote (scripts/lib/check-fonts.mjs): served by the site, those of the
// charter, whole for the languages a sheet may be written in, light, asked for in time — and the guards
// bite. Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { COMMON, MAX_FONT_BYTES, commonFontsOf, faceOf, faceProblems, facesOf, fontLicenceProblems, fontsUsed, preloadProblems, readFont, thirdPartyProblems } from '../scripts/lib/check-fonts.mjs';
import { imagesOf } from '../scripts/lib/matter.mjs';
import { manualHtml } from '../src/lib/manual.mjs';
import { DIST, NOT_BUILT, ROOT, catalog, cssOf, homePage, mutant, pageOf, sheets } from './support.mjs';

const skip = { skip: NOT_BUILT };
const says = (problems, re) => assert.match(problems.join('\n'), re);
const fontAt = (url) => readFont(readFileSync(join(DIST, url)));

/** The fonts the charter sets, written here by hand: each its family, its style, a weight. */
const CHARTER = [
  ['Barlow Condensed', 'italic', 800],
  ...[400, 500, 600, 700].map((weight) => ['Archivo', 'normal', weight]),
  ...[400, 600].map((weight) => ['IBM Plex Mono', 'normal', weight]),
].map(([family, style, weight]) => ({ family, style, weight }));

test('1. no page asks another site for a font, or for anything of its look: a stylesheet, a connection, an image or an import from elsewhere fails', skip, () => {
  for (const html of [homePage(), ...['starminator', 'chimera'].map(pageOf)]) assert.deepEqual(thirdPartyProblems(html, cssOf(html), 'p'), []);
  const html = homePage();
  const css = cssOf(html);
  const inHead = (tag) => thirdPartyProblems(mutant(html, '<title>', `${tag}<title>`), css, 'p');
  says(inHead('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo">'), /names fonts\.googleapis\.com[\s\S]*asks another site for https:\/\/fonts\.googleapis/);
  says(inHead('<link href="//fonts.example.org" rel="preconnect" crossorigin>'), /asks another site for \/\/fonts\.example\.org/);
  says(thirdPartyProblems(html, `${css}@font-face{font-family:X;src:url(https://fonts.gstatic.com/x.woff2)}`, 'p'), /names fonts\.gstatic\.com[\s\S]*asks another site for https:\/\/fonts\.gstatic/);
  says(thirdPartyProblems(html, `@import "https://example.org/x.css";${css}`, 'p'), /asks another site for https:\/\/example\.org\/x\.css/);
});

test('2. the faces: every weight of the charter is in a file of dist/ that holds it, so that no browser thickens or slants another; a weight missing or added, a file missing, or of another weight, a text hidden while its font comes fails', skip, () => {
  const css = cssOf(homePage());
  assert.deepEqual(faceProblems(css, DIST, 'p'), []);
  const faces = facesOf(css);
  for (const font of CHARTER) {
    const face = faceOf(faces, font, 65);
    const { weight, italic } = fontAt(face.url);
    assert.ok(face.weight[0] <= font.weight && font.weight <= face.weight[1] && weight[0] <= font.weight && font.weight <= weight[1], `${font.family} ${font.weight}: ${face.url}, ${weight}`);
    assert.deepEqual([face.style, italic], [font.style, font.style === 'italic']);
  }
  const blocks = css.match(/@font-face\s*\{[^{}]*\}/g);
  const of = (family, weight) => blocks.filter((b) => b.includes(family) && new RegExp(`font-weight:\\s*${weight}[;}]`).test(b));
  assert.deepEqual([of('Archivo', '400 700').length, of('Barlow Condensed', 800).length, of('IBM Plex Mono', 400).length, of('IBM Plex Mono', 600).length], [3, 3, 3, 3]);
  says(faceProblems(of('IBM Plex Mono', 400).reduce((text, block) => mutant(text, block, ''), css), DIST, 'p'), /no @font-face for IBM Plex Mono normal 400/);
  const [one] = of('IBM Plex Mono', 600);
  const changed = (from, to) => faceProblems(mutant(css, one, mutant(one, from, to)), DIST, 'p');
  says(changed(/font-weight:\s*600/, 'font-weight:700'), /a @font-face for IBM Plex Mono normal 700, which the charter does not set[\s\S]*holds normal 600/);
  says(changed(/url\([^)]*\)/, 'url(/_astro/none.woff2)'), /\/_astro\/none\.woff2 is not a file of dist/);
  says(changed(/url\([^)]*\)/, 'url(https://example.org/x.woff2)'), /https:\/\/example\.org\/x\.woff2 is not a file of dist/);
  says(changed(/url\([^)]*\)/, of('Barlow Condensed', 800)[0].match(/url\([^)]*\)/)[0]), /IBM Plex Mono normal 600: .* holds italic 800/);
  says(changed(/font-display:\s*swap/, 'font-display:block'), /font-display: block, expected swap/);
});

// What Barlow Condensed has never had, in any of its files: the system's font draws them, as before.
const NOT_IN_BARLOW = [0x114, 0x115, 0x12c, 0x132, 0x138, 0x13f, 0x149, 0x14e, 0x17f];

test('3. the accents: French whole, and the extended Latin a member may write (U+0100 to U+017F, Ș ș Ț ț), each in the file a browser takes for it, at every weight', skip, () => {
  const faces = facesOf(cssOf(homePage()));
  const files = new Map(faces.map((f) => [f.url, fontAt(f.url).characters]));
  const french = [...'àâäæçéèêëîïôöœùûüÿÀÂÄÆÇÉÈÊËÎÏÔÖŒÙÛÜŸ’‘“”«»…–—€°·\u00a0'].map((c) => c.codePointAt(0));
  const extended = [...Array.from({ length: 128 }, (_, i) => 0x100 + i), ...[...'ȘșȚț'].map((c) => c.codePointAt(0))];
  for (const font of CHARTER) {
    const missing = [...new Set([...COMMON, ...french, ...extended])].filter((code) => !files.get(faceOf(faces, font, code)?.url)?.has(code));
    assert.deepEqual(missing, font.family === 'Barlow Condensed' ? NOT_IN_BARLOW : [], `${font.family} ${font.weight}: ${String.fromCodePoint(...missing)}`);
  }
});

test('4. the weight: a reader of English or French loads 100 KB of fonts at most for the home page, in four files; a rare letter, and it alone, loads one more', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  const fonts = commonFontsOf(html, css, DIST);
  assert.deepEqual([...fonts.keys()].map((url) => url.replace(/^\/_astro\/|\.[^.]+\.woff2$/g, '')).sort(), ['archivo-latin-wght-normal', 'barlow-condensed-latin-800-italic', 'ibm-plex-mono-latin-400-normal', 'ibm-plex-mono-latin-600-normal']);
  const total = [...fonts.values()].reduce((n, size) => n + size, 0);
  assert.ok(total > 80_000 && total <= MAX_FONT_BYTES && MAX_FONT_BYTES === 102_400, `${total} bytes`);
  const faces = facesOf(css);
  // Everything the page writes, in both languages, in any of its fonts: nothing but those four.
  const written = [...new Set(html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]*>/gi, ' '))].map((c) => c.codePointAt(0));
  const loaded = (codes) => new Set(fontsUsed(html, css).flatMap((font) => codes.map((code) => faceOf(faces, font, code)?.url)).filter(Boolean));
  assert.deepEqual([...loaded(written)].filter((url) => !fonts.has(url)), []);
  const rare = [...loaded([...'Łódź'].map((c) => c.codePointAt(0)))].filter((url) => !fonts.has(url));
  assert.ok(rare.length > 0 && rare.every((url) => url.includes('-latin-ext-')), rare.join(', '));
  // One weight more of Plex Mono, in a file of its own: counted once a text of the page takes it, and not before.
  const { url } = faces.find((f) => f.url.includes('ibm-plex-mono-latin-ext-600'));
  const added = `${css}@font-face{font-family:"IBM Plex Mono";font-style:normal;font-weight:500;src:url(${url})}`;
  assert.deepEqual([added, `${added}[data-pitch] *{font-family:var(--font-mono);font-weight:500}`].map((all) => commonFontsOf(html, all, DIST).size), [4, 5]);
});

test('5. the font of the titles is asked for from the head, before any style, by the address the CSS gives it: missing, later, without crossorigin, or another font fails', skip, () => {
  for (const html of [homePage(), pageOf('starminator')]) assert.deepEqual(preloadProblems(html, cssOf(html), 'p'), []);
  const html = homePage();
  const css = cssOf(html);
  const [link] = html.match(/<link rel="preload"[^>]*>/);
  const changed = (page) => preloadProblems(page, css, 'p');
  says(changed(mutant(html, link, '')), /does not ask for the font of the titles from its head/);
  says(changed(mutant(mutant(html, link, ''), '</head>', `${link}</head>`)), /asks for the font of the titles after a style/);
  says(changed(mutant(html, link, mutant(link, / crossorigin(="[^"]*")?/, ''))), /without crossorigin: a browser loads it a second time/);
  says(changed(mutant(html, link, mutant(link, /href="[^"]*"/, 'href="/_astro/other.woff2"'))), /asks for the font \/_astro\/other\.woff2[\s\S]*does not ask for the font of the titles/);
});

test('6. the licences: the text of each font\'s is served, its copyright notice first; one missing or cut fails', skip, () => {
  assert.deepEqual(fontLicenceProblems(DIST, ROOT), []);
  for (const [name, holder] of [['barlow-condensed', 'The Barlow Project Authors'], ['archivo', 'The Archivo Project Authors'], ['ibm-plex-mono', 'IBM Corp.']]) {
    const text = readFileSync(join(DIST, 'fonts', `${name}-OFL.txt`), 'utf8');
    assert.ok(text.split('\n')[0].startsWith('Copyright ') && text.split('\n')[0].includes(holder), name);
  }
  const copy = mkdtempSync(join(tmpdir(), 'zurp-fonts-'));
  try {
    cpSync(join(DIST, 'fonts'), join(copy, 'fonts'), { recursive: true });
    rmSync(join(copy, 'fonts', 'archivo-OFL.txt'));
    writeFileSync(join(copy, 'fonts', 'ibm-plex-mono-OFL.txt'), 'SIL Open Font License 1.1');
    says(fontLicenceProblems(copy, ROOT), /the licence of the font Archivo is not served[\s\S]*ibm-plex-mono-OFL\.txt is not the licence of IBM Plex Mono/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test('7. the fonts are not read as the matter of the furniture; its images still are', skip, () => {
  const images = [...imagesOf(sheets(), DIST).keys()];
  assert.ok(images.length > 0 && images.every((url) => /\.webp$|^data:image\//.test(url)), images.join(', '));
});

/** A page of dist/ with `html` at the end of its text, and what the guard says of it, read as check-dist does. */
const withText = (html, page = homePage()) => mutant(page, '</main>', () => `${html}</main>`);
const asked = (html, css = cssOf(html)) => thirdPartyProblems(html, css, 'p');

test('8. a page that only says the name of Google\'s hosts passes: a manual that writes it in a sentence, a code block, a link, a tag shown as text; an alt text, a description', skip, () => {
  const markdown = `## Fonts

Do not load https://fonts.googleapis.com/css2?family=Archivo, nor \`fonts.gstatic.com\`.

    @import url("https://fonts.googleapis.com/css2?family=Archivo");

\`\`\`html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo">
<p style="font: 1em url(https://fonts.gstatic.com/x.woff2)">
\`\`\`

<script src="https://fonts.googleapis.com/x.js"></script>

[Google Fonts](https://fonts.googleapis.com/css2?family=Archivo "at fonts.googleapis.com") and <https://fonts.gstatic.com/>.
`;
  const manual = { tabs: [{ id: 'setup', files: [{ lang: 'en', file: '9_Assets/manual/setup.en.md', markdown, images: [] }] }], images: [] };
  const text = manualHtml({ slug: 'chimera', repo: 'https://github.com/zUrp-SoftWorks/chimera', manual }, 'setup', ['setup']);
  for (const said of ['<p>Do not load https://fonts.googleapis.com/', '<code lang="en">@import url(&quot;https://fonts.googleapis.com/', '&lt;link rel=&quot;stylesheet&quot; href=&quot;https://fonts.googleapis.com/', '&lt;script src=&quot;https://fonts.googleapis.com/', '<a href="https://fonts.googleapis.com/css2?family=Archivo" title="at fonts.googleapis.com">']) assert.ok(text.includes(said), `${said}\n${text}`);
  assert.deepEqual(asked(withText(text, pageOf('chimera'))), []);
  const inLanguages = (name) => `data-lang-attrs="{&#34;${name}&#34;:{&#34;en&#34;:&#34;https://fonts.googleapis.com/x&#34;}}"`;
  assert.deepEqual(asked(withText(`<img src="/x.webp" alt="Not fonts.googleapis.com" ${inLanguages('alt')}><nav aria-label="fonts.gstatic.com"></nav>`)), []);
  const described = '<meta name="description" content="Nothing from fonts.googleapis.com"><meta property="og:description" content="Nothing from fonts.googleapis.com">';
  assert.deepEqual(asked(mutant(homePage(), '<title>', `${described}<title>`)), []);
  // The same attribute of the languages, for the address of an image.
  says(asked(withText(`<img alt="" ${inLanguages('src')}>`)), /names fonts\.googleapis\.com/);
});

test('9. a page or a stylesheet that asks Google\'s hosts for anything fails, whatever the form', skip, () => {
  const url = 'https://fonts.googleapis.com/x';
  const named = /^p: names fonts\.googleapis\.com: the site serves its fonts itself$/m;
  const elsewhere = /^p: asks another site for https:\/\/fonts\.googleapis\.com\/x$/m;
  // Each form, and whether the guard reads its address too.
  const inPage = [
    ...['stylesheet', 'preconnect', 'preload', 'dns-prefetch'].map((rel) => [`<link rel="${rel}" href="${url}">`, true]),
    [`<style>@import "${url}";</style>`, true],
    [`<style>p{background:url(${url})}</style>`, true],
    [`<p style="background:url(${url})">x</p>`, true],
    [`<p style="background:url(&quot;${url}&quot;)">x</p>`, false],
    [`<p style=background:url(${url})>x</p>`, false],
    [`<a href="/" style="background:url('${url}')">x</a>`, true],
    [`<script src="${url}"></script>`, false],
    [`<script>if (1 < 2) fetch("${url}");</script>`, false],
    [`<img alt="x" src="${url}">`, false],
    [`<img alt="a > b" srcset="/x.webp 1x, ${url} 2x">`, false],
    [`<iframe title="x" src=${url}></iframe>`, false],
    [`<iframe srcdoc="&lt;link rel=stylesheet href=${url}&gt;"></iframe>`, false],
    [`<meta http-equiv="refresh" content="0;url=${url}">`, false],
    [`<svg><use href="${url}"/></svg>`, false],
    [`<!--><img alt="x" src="${url}"><!-- -->`, false],
  ];
  for (const [form, read] of inPage) {
    const problems = asked(withText(form)).join('\n');
    assert.match(problems, named, form);
    if (read) assert.match(problems, elsewhere, form);
  }
  // A tag whose quote is never closed is not read as a tag: it is not taken for a text.
  says(asked(`<p>x</p><link rel=stylesheet href=${url} title=">`, ''), named);
  const html = homePage();
  for (const form of [`@import "${url}";`, `@import url(${url});`, `p{background:url("${url}")}`]) {
    const problems = asked(html, `${form}${cssOf(html)}`).join('\n');
    assert.match(problems, named, form);
    assert.match(problems, elsewhere, form);
  }
});

test('10. no weight is served for nothing: a text of a page takes each face of the charter', skip, async () => {
  const pages = [homePage(), ...(await catalog()).map((p) => pageOf(p.slug))];
  const taken = pages.flatMap((html) => fontsUsed(html, cssOf(html)));
  const unused = (sheet) => [...new Set(facesOf(sheet).filter((face) => !taken.some((font) => font.family === face.family && font.style === face.style && face.weight[0] <= font.weight && font.weight <= face.weight[1])).map((face) => `${face.family} ${face.weight[0]}`))];
  const css = cssOf(homePage());
  assert.deepEqual(unused(css), []);
  assert.deepEqual(unused(`${css}@font-face{font-family:"IBM Plex Mono";font-weight:500;src:url(/_astro/x.woff2)}`), ['IBM Plex Mono 500']);
});
