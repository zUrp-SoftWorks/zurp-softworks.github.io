// The fonts of dist/: served by the site, whole, light, and asked for in time. Read without a browser, from
// the pages, the CSS and the files of the fonts. Pure checks, called by scripts/check-dist.mjs and tested by
// test/fonts.test.mjs; the families and the weights of the charter are FONTS (check-style.mjs).
//
// NO THIRD PARTY (thirdPartyProblems): neither a page nor a stylesheet asks Google's hosts of fonts for
// anything, nor another site through a <link>, a url() or an @import. A member may write the name of those
// hosts: what a page only says — its texts, the address of an <a>, an alt text (withoutProse) — asks for
// nothing. Anywhere else, the name is refused, whatever the element or the attribute.
// THE FACES (faceProblems): the @font-face declare the families, styles and weights of the charter, no
// less — a browser would thicken or slant another — and no more; each file is in dist/, and holds the
// weight and the style it is declared for; a text is shown while its font comes (font-display: swap).
// THE TITLES (preloadProblems): the head of a page asks for the font of the titles, before any style, by
// the address the CSS gives it: another one would load it twice.
// THE WEIGHT (commonFontsOf): the files a reader of English or French loads for a page. The characters are
// those of the two languages, not those of the page: a rare letter in the sheet of a member loads one file
// more, for that reader, and must not stop the site from being published.
// THE LICENCES (fontLicenceProblems): the text of the licence of each family is served.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';

import { fontLicence, fontLicencePath } from '../../src/lib/fonts.mjs';
import { LANG_ATTRIBUTES } from '../../zurp-o-matic/lang/page.mjs';
import { cascadeOf, readingsOf, splitTop } from './cascade.mjs';
import { FONTS } from './check-style.mjs';
import { descendants, pathOf, treeOf } from './html.mjs';
import { urlsIn } from './matter.mjs';

/** What a reader of English or French loads of fonts for the home page, at most. */
export const MAX_FONT_BYTES = 100 * 1024;

const codesOf = (text) => [...text].map((c) => c.codePointAt(0));
/** The characters of English and French; Ÿ, in no common word, is of the rare ones. */
export const COMMON = Object.freeze([...Array.from({ length: 95 }, (_, i) => 32 + i), ...codesOf('àâäæçéèêëîïôöœùûüÿÀÂÄÆÇÉÈÊËÎÏÔÖŒÙÛÜ’‘“”«»…–—€°·©\u00a0')]);

const GOOGLE = /fonts\.(?:googleapis|gstatic)\.com/i;
const ELSEWHERE = /^(?:https?:)?\/\//i;
/** The <link> a browser asks for, or opens a connection for, on its own. */
const FETCHED = /^(stylesheet|preload|prefetch|modulepreload|preconnect|dns-prefetch)$/i;

const linksOf = (html) => descendants(treeOf(html)).filter((n) => n.tag === 'link');
const relsOf = (link) => (link.attrs.rel ?? '').split(/\s+/).filter(Boolean);

/** The attributes, and the <meta>, that hold a text for a reader. */
const SPOKEN = /^(?:alt|title|aria-[\w-]+)$/i;
const SPOKEN_META = /^(?:(?:og|twitter):)?(?:title|description)$/i;

/** Whether the attribute `name` of an element only says something: a browser asks for nothing it names, unless the reader clicks. */
function isProse(tag, attrs, name) {
  if (SPOKEN.test(name) || (tag === 'a' && name === 'href')) return true;
  if (tag === 'meta' && name === 'content') return SPOKEN_META.test(attrs.name ?? attrs.property ?? '');
  if (name !== LANG_ATTRIBUTES.values) return false;
  // The same attributes in each language, which the script of the languages applies.
  try {
    return Object.keys(JSON.parse(attrs[name])).every((n) => n !== name && isProse(tag, attrs, n));
  } catch {
    return false;
  }
}

/**
 * A page without what it only says: its texts and the attributes above. All the rest is kept as written —
 * the other attributes, the scripts, the styles, the comments, and a text that holds a tag not read there.
 */
function withoutProse(html) {
  const root = treeOf(html);
  const said = [root, ...descendants(root)].flatMap((n) => [
    ...n.content.filter((c) => 'text' in c && !('tag' in c) && !/<[a-z!?/]/i.test(c.text)).map(({ text, at }) => ({ at, end: at + text.length })),
    ...Object.entries(n.written).filter(([name]) => isProse(n.tag, n.attrs, name)).map(([, span]) => span),
  ]);
  let out = '';
  let pos = 0;
  for (const { at, end } of said.sort((a, b) => a.at - b.at)) {
    out += `${html.slice(pos, at)}\n`;
    pos = end;
  }
  return out + html.slice(pos);
}

/** @param {string} css the stylesheets and the page's own styles @returns {string[]} */
export function thirdPartyProblems(html, css, where) {
  const named = [withoutProse(html), css].flatMap((text) => text.match(GOOGLE)?.[0] ?? []);
  const links = linksOf(html).filter((n) => relsOf(n).some((rel) => FETCHED.test(rel))).map((n) => n.attrs.href ?? '');
  const imports = [...css.matchAll(/@import\s*["']([^"']*)["']/gi)].map((m) => m[1]);
  return [
    ...new Set(named.map((host) => `${where}: names ${host}: the site serves its fonts itself`)),
    ...new Set([...links, ...urlsIn(css), ...imports].filter((url) => ELSEWHERE.test(url)).map((url) => `${where}: asks another site for ${url}`)),
  ];
}

/** A `unicode-range` as its spans of codes, each its first and its last. */
function rangeOf(value) {
  return splitTop(value, ',').map((part) => {
    const [from, to = from] = part.replace(/^u\+/i, '').split('-');
    return [parseInt(from.replaceAll('?', '0'), 16), parseInt(to.replaceAll('?', 'F'), 16)];
  });
}

/**
 * The @font-face of a stylesheet, in its order, the last winning over the others for a character both hold.
 * @returns {Array<{ family: string, style: string, weight: [number, number], display: string, url: string, holds: (code: number) => boolean }>}
 */
export function facesOf(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@font-face\s*\{([^{}]*)\}/gi)].map(([, body]) => {
    const said = Object.fromEntries(splitTop(body, ';').map((d) => [d.slice(0, d.indexOf(':')).trim().toLowerCase(), d.slice(d.indexOf(':') + 1).trim()]));
    const [least, most = least] = (said['font-weight'] ?? '400').replace(/normal/gi, '400').replace(/bold/gi, '700').split(/\s+/).map(Number);
    const range = rangeOf(said['unicode-range'] ?? 'U+0-10FFFF');
    return { family: (said['font-family'] ?? '').replace(/["']/g, ''), style: said['font-style'] ?? 'normal', weight: [least, most], display: said['font-display'] ?? 'auto', url: urlsIn(said.src ?? '')[0] ?? '', holds: (code) => range.some(([from, to]) => from <= code && code <= to) };
  });
}

/** The file of `dist` a url() of a stylesheet of _astro/ names, or null. */
function fileOf(url, dist) {
  if (!url || /^[a-z]+:|^\/\//i.test(url)) return null;
  const file = join(dist, decodeURIComponent(new URL(url, 'https://site/_astro/').pathname));
  return existsSync(file) && statSync(file).isFile() ? file : null;
}

/** The tables a WOFF2 file names by a number (WOFF2, § 4.1), up to the last one read here. */
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca'];
const FVAR = 47;

/**
 * What a WOFF2 file holds: its characters, its weights, whether it is italic.
 * @param {Buffer} bytes
 * @returns {{ characters: Set<number>, weight: [number, number], italic: boolean }}
 */
export function readFont(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  let at = 48;
  const length = () => {
    for (let n = 0; ; ) {
      const byte = bytes[at++];
      n = n * 128 + (byte & 127);
      if (byte < 128) return n;
    }
  };
  const directory = Array.from({ length: bytes.readUInt16BE(12) }, () => {
    const flags = bytes[at++];
    const known = flags & 63;
    const tag = known === 63 ? bytes.toString('latin1', at, (at += 4)) : known === FVAR ? 'fvar' : (KNOWN[known] ?? `#${known}`);
    const whole = length();
    // Transformed, a table has a length of its own: glyf and loca unless they say 3, another unless it says 0.
    const transformed = /^(glyf|loca)$/.test(tag) ? flags >> 6 !== 3 : flags >> 6 !== 0;
    return { tag, length: transformed ? length() : whole };
  });
  const data = brotliDecompressSync(bytes.subarray(at, at + bytes.readUInt32BE(20)));
  const tables = {};
  let start = 0;
  for (const { tag, length: size } of directory) {
    tables[tag] = data.subarray(start, start + size);
    start += size;
  }
  const os2 = tables['OS/2'];
  return { characters: charactersOf(tables.cmap), weight: weightsOf(tables.fvar) ?? [os2.readUInt16BE(4), os2.readUInt16BE(4)], italic: (os2.readUInt16BE(62) & 1) === 1 };
}

/** The weights a variable font spans (its axis `wght`); null for another. */
function weightsOf(fvar) {
  if (!fvar) return null;
  const [first, count, size] = [4, 8, 10].map((i) => fvar.readUInt16BE(i));
  const axis = Array.from({ length: count }, (_, i) => first + i * size).find((i) => fvar.toString('latin1', i, i + 4) === 'wght');
  return axis === undefined ? null : [fvar.readInt32BE(axis + 4) / 65536, fvar.readInt32BE(axis + 12) / 65536];
}

/** The characters a table `cmap` leads to a glyph, in its formats 4 and 12. */
function charactersOf(cmap) {
  const found = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const map = cmap.subarray(cmap.readUInt32BE(8 + 8 * i));
    const format = map.readUInt16BE(0);
    if (format === 12) {
      for (let g = 0; g < map.readUInt32BE(12); g++) for (let c = map.readUInt32BE(16 + 12 * g); c <= map.readUInt32BE(20 + 12 * g); c++) found.add(c);
    } else if (format === 4) {
      const double = map.readUInt16BE(6);
      for (let s = 0; s < double; s += 2) {
        const [end, from, delta, offset] = [14 + s, 16 + double + s, 16 + 2 * double + s, 16 + 3 * double + s].map((n) => map.readUInt16BE(n));
        for (let c = from; c <= end && c < 0xffff; c++) {
          const glyph = offset === 0 ? c : map.readUInt16BE(16 + 3 * double + s + offset + 2 * (c - from));
          if ((offset === 0 || glyph !== 0) && (glyph + delta) % 65536 !== 0) found.add(c);
        }
      }
    }
  }
  return found;
}

const weightText = ([least, most]) => (least === most ? `${least}` : `${least} ${most}`);

/** @returns {string[]} */
export function faceProblems(css, dist, where) {
  const problems = new Set();
  const faces = facesOf(css);
  const want = Object.values(FONTS).flatMap(({ family, style, weights }) => weights.map((weight) => `${family} ${style} ${weight}`));
  const got = [...new Set(faces.map((f) => `${f.family} ${f.style} ${weightText(f.weight)}`))];
  for (const face of want) if (!got.includes(face)) problems.add(`${where}: no @font-face for ${face}, which the charter sets`);
  for (const face of got) if (!want.includes(face)) problems.add(`${where}: a @font-face for ${face}, which the charter does not set`);
  for (const { family, style, weight, display, url } of faces) {
    const at = `${where}: the font ${family} ${style} ${weightText(weight)}`;
    if (display !== 'swap') problems.add(`${at} has font-display: ${display}, expected swap: its texts are hidden while it comes`);
    const file = fileOf(url, dist);
    if (!file) {
      problems.add(`${at}: ${url || 'its file'} is not a file of dist/`);
      continue;
    }
    try {
      const font = readFont(readFileSync(file));
      if (font.weight[0] > weight[0] || font.weight[1] < weight[1] || font.italic !== (style === 'italic')) problems.add(`${at}: ${url} holds ${font.italic ? 'italic' : 'normal'} ${weightText(font.weight)}`);
    } catch (error) {
      problems.add(`${at}: ${url} cannot be read: ${error.message}`);
    }
  }
  return [...problems];
}

/** The face a browser takes for a character: of the family and the style, the nearest weight, the last declared that holds it. */
export function faceOf(faces, { family, style, weight }, code) {
  const own = faces.filter((f) => f.family === family);
  const styled = own.some((f) => f.style === style) ? own.filter((f) => f.style === style) : own;
  const far = (f) => Math.max(f.weight[0] - weight, weight - f.weight[1], 0);
  const least = Math.min(...styled.map(far));
  return styled.filter((f) => far(f) === least).findLast((f) => f.holds(code)) ?? null;
}

/** @returns {string[]} */
export function preloadProblems(html, css, where) {
  const { family, style, weights } = FONTS['--font-title'];
  const face = faceOf(facesOf(css), { family, style, weight: Number(weights[0]) }, 65);
  const nodes = descendants(treeOf(html));
  const asked = nodes.filter((n) => n.tag === 'link' && relsOf(n).includes('preload') && n.attrs.as === 'font');
  const title = asked.find((n) => face && n.attrs.href === face.url);
  const problems = asked.filter((n) => n !== title).map((n) => `${where}: asks for the font ${n.attrs.href} from its head: the font of the titles alone (${face?.url ?? 'not declared'})`);
  if (!title) return [...problems, `${where}: does not ask for the font of the titles from its head (<link rel="preload" as="font" href="${face?.url ?? ''}">)`];
  if (!('crossorigin' in title.attrs)) problems.push(`${where}: asks for the font of the titles without crossorigin: a browser loads it a second time`);
  const styled = nodes.findIndex((n) => n.tag === 'style' || (n.tag === 'link' && relsOf(n).includes('stylesheet')));
  if (styled >= 0 && styled < nodes.indexOf(title)) problems.push(`${where}: asks for the font of the titles after a style`);
  return problems;
}

const BOLD = /^(h[1-6]|b|strong|th)$/;
const ITALIC = /^(em|i|cite|dfn|var|address)$/;

/** The fonts the texts of a page are set in: each a family, a style and a weight. */
export function fontsUsed(html, css) {
  const cascade = cascadeOf(css);
  const used = new Map();
  const nodes = descendants(treeOf(html)).filter((n) => n.text && !['script', 'style', 'title'].includes(n.tag));
  for (const { inside, views: [view] } of readingsOf(css)) {
    for (const node of nodes.filter((n) => cascade.inside(n) === inside)) {
      /** The value nearest to the text, the browser's own among them (`own`); inherited otherwise. */
      const value = (property, own, initial) => {
        for (const n of pathOf(node).reverse()) {
          const said = cascade(n, [property], view)?.value ?? own(n);
          if (said && !/^(inherit|unset)$/i.test(said)) return said;
        }
        return initial;
      };
      const family = FONTS[value('font-family', () => null, '').match(/^var\((--[\w-]+)\)$/)?.[1]]?.family;
      if (!family) continue;
      const style = value('font-style', (n) => ITALIC.test(n.tag) && 'italic', 'normal');
      const weight = Number(value('font-weight', (n) => BOLD.test(n.tag) && '700', '400').replace(/^normal$/i, '400').replace(/^bold$/i, '700'));
      used.set(`${family} ${style} ${weight}`, { family, style, weight });
    }
  }
  return [...used.values()];
}

/** The files of the fonts a reader of English or French loads for a page, each its size. @returns {Map<string, number>} */
export function commonFontsOf(html, css, dist) {
  const faces = facesOf(css);
  const urls = new Set(fontsUsed(html, css).flatMap((font) => COMMON.map((code) => faceOf(faces, font, code)?.url)).filter(Boolean));
  for (const link of linksOf(html)) if (link.attrs.as === 'font') urls.add(link.attrs.href);
  return new Map([...urls].map((url) => [url, fileOf(url, dist)]).filter(([, file]) => file).map(([url, file]) => [url, statSync(file).size]));
}

/** @returns {string[]} */
export function fontLicenceProblems(dist, root) {
  return Object.values(FONTS).flatMap(({ family }) => {
    const path = fontLicencePath(family);
    if (!existsSync(join(dist, path))) return [`the licence of the font ${family} is not served: dist/${path}`];
    const text = readFileSync(join(dist, path), 'utf8');
    return text === fontLicence(family, root) && /^Copyright \S/.test(text) && /SIL OPEN FONT LICENSE Version 1\.1/.test(text) ? [] : [`dist/${path} is not the licence of ${family}, its copyright notice first`];
  });
}
