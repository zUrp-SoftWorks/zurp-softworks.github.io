// What the tests of the built pages share: dist/, the catalog the build read, the options of the models.
// The `## Test` sequence of CLAUDE.md builds first; without dist/, a test that reads it is skipped and says so.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERSION, buildDate, builtCommit, shortRev } from '../zurp-o-matic/build-stamp.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { cascadeOf, splitTop, widthsOf } from '../scripts/lib/cascade.mjs';
import { pageInLanguage } from '../scripts/lib/check-languages.mjs';
import { mattersOf } from '../scripts/lib/matter.mjs';
import { descendants, elementsWith, inlineStyles, linkedSheets, parseHtml, pathOf } from '../scripts/lib/html.mjs';
import { withInterpretation } from '../src/lib/interpretation.mjs';
import { pageOptionsIn } from '../src/lib/sheet-page.mjs';
import { lineWidth } from '../src/lib/word-width.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = join(ROOT, 'dist');
/** The reason a test of the built pages is skipped, or false. */
export const NOT_BUILT = !existsSync(join(DIST, 'starminator', 'index.html')) && 'no dist/: run the build first';

export const pageOf = (slug) => readFileSync(join(DIST, slug, 'index.html'), 'utf8');
export const homePage = () => readFileSync(join(DIST, 'index.html'), 'utf8');
/** The stylesheets of dist/, or of another build, as one. */
export const sheets = (dist = DIST) => readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(dist, '_astro', f), 'utf8')).join('\n');
/** The CSS a page of dist/, or one made from it, is read with: the stylesheets it links and its own styles, as scripts/check-dist.mjs reads it. */
export const cssOf = (html) => [...linkedSheets(html).map((href) => join(DIST, href)).filter((file) => existsSync(file)).map((file) => readFileSync(file, 'utf8')), inlineStyles(html)].join('\n');
/** The images of the furniture the stylesheets name, read (scripts/lib/matter.mjs). */
export const matters = () => mattersOf(sheets(), DIST);
export const optionsIn = (lang) => pageOptionsIn(ROOT, lang);

/** The builds the foot of a page of dist/ may say: today's, or yesterday's for one just before midnight (UTC), of the commit here, by the engine here, whose version is read in it. */
export const builds = () => [new Date(), new Date(Date.now() - 864e5)].map((day) => ({ date: buildDate(day), rev: shortRev(builtCommit({ root: ROOT })), version: VERSION }));

/** The products in stock of the simulator, counted by hand: Basilisk, Maelstrom and Cyclops have a release. */
export const STOCK = 3;

let read = null;
/** The built catalog as the pages read it, in its order: read once by a file of tests, and each time a list of its own. */
export const catalog = async () => [...(await (read ??= loadBuiltCatalog({ root: ROOT }).then(({ products }) => products.map((p) => withInterpretation(p, (sha256) => readFileSync(artifactFile(ROOT, sha256)))))))];
/** A product of the built catalog. */
export const product = async (slug) => (await catalog()).find((p) => p.slug === slug);

/** What each box of `slug` says in `html`, read in `lang`: whose image it shows, and its alt text. */
export const boxesOf = (html, slug, lang) => elementsWith(pageInLanguage(html, lang), 'data-box').filter((b) => b.attrs['data-slug'] === slug).map((b) => [b.attrs['data-box'], b.attrs.alt]);
/** A datum of a shelf label as the HTML writes it, whole: its term and its value. */
export const labelField = (key) => new RegExp(`<div class="label-field[^>]*>(?:(?!</div>)[\\s\\S])*?data-label-field="${key}"[\\s\\S]*?</div>`);
/** What the foot of a page says is in stock (src/lib/foot-label.mjs, inStock). */
export const stockSaid = (html) => elementsWith(html, 'data-foot-field', 'stock').map((c) => c.inner.match(/<dd\b[^>]*>([\s\S]*?)<\/dd>/)[1].trim());
/** What the foot of a page, or its HTML, says of the engine that fills the shelves, line by line, as the page breaks them. */
export const engineLines = (html) => elementsWith(html, 'data-foot-field', 'shelves').flatMap((c) => c.inner.match(/<dd\b[^>]*>([\s\S]*?)<\/dd>/)[1].split(/<br\b[^>]*>/)).map((line) => line.replace(/<[^>]*>/g, '').trim());
/** The languages the button of a page offers. */
export const offered = (html) => [...new Set(elementsWith(html, 'data-lang-choice').map((b) => b.attrs['data-lang-choice']))];

/** A length of the CSS in px on a screen `width` px wide: numbers in px, rem, vw, or a unit of `units` (px each), in clamp(), min(), max() or calc(). */
export function pxAt(value, width, units = {}) {
  const px = { px: 1, rem: 16, vw: width / 100, ...units };
  const sum = value.replace(/([\d.]+)(px|rem|vw|cqi|%)/g, (all, n, unit) => (unit in px ? `(${n}*${px[unit]})` : all)).replaceAll('calc(', '(');
  assert.match(sum, /^(?:clamp|min|max|[\d.\s()+*/,-])+$/, `${value}: a length this test cannot read`);
  return new Function('clamp', 'min', 'max', `return ${sum}`)((low, v, high) => Math.max(low, Math.min(v, high)), Math.min, Math.max);
}

/** What would narrow the column of the title, or widen its words, and cutWords does not read. */
const UNREAD = ['padding-left', 'padding-right', 'padding-inline', 'margin-left', 'margin-right', 'margin-inline', 'border', 'border-left', 'border-right', 'border-inline', 'letter-spacing'];
/**
 * Where a word of the name of a product does not hold in the column of the title of its page `html`, styled by
 * `css`: `<width> px`, and what it lacks, at each width the CSS tells apart, with the pixel on each side of it
 * (widthsOf), and every 10 px from 320 to 1920, without a scroll bar and with one of 17 px. The column is what
 * the CSS leaves from the body down: widths, paddings, columns of the grids. A letter counts for half a pixel
 * more than its advance: some browsers round each to a whole pixel.
 */
export function cutWords(html, css) {
  const styles = `${css}\n${inlineStyles(html)}`;
  const cascade = cascadeOf(styles);
  const title = descendants(parseHtml(html)).find((n) => 'data-product-name' in n.attrs);
  const path = pathOf(title);
  const words = title.text.trim().split(/\s+/);
  const cut = [];
  for (const width of new Set([...widthsOf(styles), ...Array.from({ length: 161 }, (_, i) => 320 + 10 * i)].sort((a, b) => a - b))) {
    /** What the CSS gives the element `at` of the path, its variables resolved; null: nothing. */
    const said = (at, ...properties) =>
      cascade(path[at], properties, width)?.value.replace(/var\((--[\w-]+)\)/g, (_, name) => said(path.findLastIndex((n, i) => i <= at && cascade(n, [name], width)), name)) ?? null;
    for (const bar of [0, 17]) {
      let room = width - bar;
      const units = {};
      for (const [at, node] of path.entries()) {
        units['%'] = room / 100;
        const px = (value) => pxAt(value, width, units);
        assert.equal(cascade(node, UNREAD, width), null, `<${node.tag} class="${node.attrs.class}">: a property this test does not read`);
        if (at > 0 && /grid/.test(said(at - 1, 'display') ?? '')) {
          const tracks = splitTop(said(at - 1, 'grid-template-columns'), ' ');
          const shared = tracks.map((t) => /^(minmax\(0(px)?, *1fr\)|1fr)$/.test(t));
          const track = node.parent.children.indexOf(node) % tracks.length;
          const taken = tracks.reduce((sum, t, i) => sum + (shared[i] ? 0 : px(t)), tracks.length > 1 ? (tracks.length - 1) * px(splitTop(said(at - 1, 'gap'), ' ').at(-1)) : 0);
          room = shared[track] ? (room - taken) / shared.filter(Boolean).length : px(tracks[track]);
        }
        const most = said(at, 'max-width');
        if (most && most !== 'none') room = Math.min(room, px(most));
        const [top, right = top, , left = right] = splitTop(said(at, 'padding') ?? '0', ' ');
        const inside = room - px(left) - px(right);
        if (node === title) {
          const size = px(said(at, 'font-size'));
          const over = Math.max(...words.map((word) => lineWidth(word) * size + word.length / 2)) - inside;
          if (over > 0) cut.push(`${width} px${bar ? ', with a scroll bar' : ''}: ${over.toFixed(1)} px too many`);
        }
        room = inside;
        if (/size/.test(said(at, 'container-type', 'container') ?? '')) units.cqi = room / 100;
      }
    }
  }
  return cut;
}

/** The one script of a page, as it is served, that holds `mark`. */
export function scriptWith(html, mark) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attrs, text]) => (/\ssrc="([^"]+)"/.test(attrs) ? readFileSync(join(DIST, attrs.match(/\ssrc="([^"]+)"/)[1]), 'utf8') : text));
  const own = scripts.filter((s) => s.includes(mark));
  assert.equal(own.length, 1, `one script with ${mark}`);
  return own[0];
}

/** `text` with `from` replaced by `to`, once: fails when it is not there — a mutant that changes nothing proves nothing. */
export function mutant(text, from, to) {
  const out = text.replace(from, to);
  if (out === text) throw new Error(`the mutant changes nothing: ${from}`);
  return out;
}

/** `yml`, the text of content/site.yml, its setting `featured` written `value` (YAML), whatever it was. */
export const withFeatured = (yml, value) => `${yml.replace(/^featured:.*\n?/m, '')}\nfeatured: ${value}\n`;

/** The command of Astro, in a copy of the site. */
export const ASTRO = join('node_modules', 'astro', 'bin', 'astro.mjs');

/**
 * A copy of the site, its simulator reduced to the repositories `repos`; `use(root, run, play)` plays in
 * it, awaited: `play` a script of the copy — its exit code and its output, both streams —, `run` one that must pass.
 */
export async function withSite(repos, use) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-site-'));
  try {
    for (const path of ['src', 'content', 'public', 'scripts', 'zurp-o-matic', 'astro.config.mjs', 'package.json', 'zurp-o-matic.yml']) cpSync(join(ROOT, path), join(root, path), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
    for (const repo of repos) cpSync(join(ROOT, 'catalog-simulator', 'repos', repo), join(root, 'catalog-simulator', 'repos', repo), { recursive: true });
    const play = (...args) => {
      const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ZURP_CATALOG: 'simulator', ASTRO_TELEMETRY_DISABLED: '1' } });
      return { status: r.status, output: `${r.stdout}${r.stderr}` };
    };
    const run = (...args) => {
      const { status, output } = play(...args);
      assert.equal(status, 0, `${args.join(' ')}\n${output.slice(-4000)}`);
      return output;
    };
    await use(root, run, play);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
