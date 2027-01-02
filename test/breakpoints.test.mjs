// The widths of the window where the layout changes are written once, in src/lib/breakpoints.mjs: no other
// file of src/ writes one, and a value changed there moves everything that names it. Run with `npm test`,
// after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { BREAKPOINTS, under } from '../src/lib/breakpoints.mjs';
import { ASTRO, DIST, NOT_BUILT, ROOT, mutant, withSite } from './support.mjs';

const TABLE = join('src', 'lib', 'breakpoints.mjs');

/**
 * The widths `text`, the source `file`, writes by itself: `<file>: <condition>`, for each media query that
 * asks the width with a figure, and each condition on the width with one, `(max-width: 719px)`, out of a
 * query: that of a `sizes`. The query of a container is its own.
 */
function writtenWidths(text, file) {
  const figure = (condition) => /\bwidth\b/.test(condition) && /\d/.test(condition.replace(/--[\w-]+/g, ''));
  const media = /@media\b[^{};]*/gi;
  const rest = text.replace(media, '').replace(/@container\b[^{};]*/gi, '');
  const conditions = rest.match(/\((?:[^()<>=]*[<>]=?)?\s*(?:min-|max-)?width\s*[:<>=][^()]*\d[^()]*\)/g) ?? [];
  return [...(text.match(media) ?? []), ...conditions].filter(figure).map((condition) => `${file}: ${condition.trim()}`);
}

test('1. no file of src/ but src/lib/breakpoints.mjs writes a width of the window: one in a media query, or in the `sizes` of an image, fails, with its file; the query of a container and the one on the motion do not', () => {
  const files = readdirSync(join(ROOT, 'src'), { recursive: true }).map((f) => join('src', f)).filter((f) => /\.(astro|css|mjs|ts)$/.test(f) && f !== TABLE);
  const sources = files.map((file) => [file, readFileSync(join(ROOT, file), 'utf8')]);
  assert.deepEqual(sources.flatMap(([file, text]) => writtenWidths(text, file)), []);
  // Each that names one, written by hand in its place: read, in every file that has one.
  const named = (re) => sources.filter(([, text]) => re.test(text));
  const queries = named(/@media[^{]*--desktop/);
  const images = named(/sizes=\{`\$\{under\('desktop'\)\}/);
  assert.ok(queries.length > 1 && images.length > 1);
  for (const [file, text] of queries) assert.deepEqual(writtenWidths(text.replace('--desktop', '860px'), file).map((s) => s.startsWith(`${file}: @media (`) && s.includes('860px')), [true], file);
  for (const [file, text] of images) assert.deepEqual(writtenWidths(text.replace("${under('desktop')}", '(max-width: 859px)'), file), [`${file}: (max-width: 859px)`]);
  for (const own of ['@media (min-width:45em) {', '@media screen and (720px <= width) {', '@media (width >= calc(700px + 20px)) {', '@media (width >= --desktop) and (width < 920px) {', 'sizes="(width < 720px) 1px, 2px"', 'sizes={`(max-width: ${720 - 1}px) 1px, 2px`}', "matchMedia('(min-width: 720px)')"]) assert.equal(writtenWidths(own, 'f').length, 1, own);
  for (const other of ['@container foot (width >= 29rem) {', '@media (prefers-reduced-motion: no-preference) {', '@media (width >= --desktop) {', 'sizes="clamp(86px, 60vw - 106px, 170px)"', '.x { max-width: 76ch; width: min(var(--box-width, 360px), 3px) }']) assert.deepEqual(writtenWidths(other, 'f'), [], other);
});

/** The widths a build asks the window, in its CSS and in the `sizes` of its images: each condition, once. */
function askedWidths(dist) {
  const files = [...readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.css')).map((f) => join('_astro', f)), 'index.html', join('starminator', 'index.html')];
  const text = files.map((f) => readFileSync(join(dist, f), 'utf8')).join('\n');
  const media = (text.match(/@media[^{]*/g) ?? []).filter((m) => m.includes('width'));
  const sizes = [...text.matchAll(/\ssizes="([^"]*)"/g)].flatMap(([, s]) => (s.match(/\([^()]*width[^()]*\)/g) ?? []).map((c) => `sizes ${c}`));
  return [...new Set([...media, ...sizes])].sort();
}

test('2. a copy of the site whose breakpoints are each 7 px wider asks the window for 7 px more wherever this one asks for a width, in its CSS and in its `sizes`, and for nothing else; a name that is not one stops its build, named, in a stylesheet, in a component and in a `sizes`', { skip: NOT_BUILT, timeout: 300_000 }, async () => {
  const here = askedWidths(DIST);
  for (const [name, value] of Object.entries(BREAKPOINTS)) assert.ok(here.some((c) => c.startsWith('@media') && c.includes(`${value}px`)), `${name}, ${value} px, is in the CSS`);
  assert.deepEqual(here.filter((c) => c.includes('--')), [], 'plain CSS: no name left');
  const wider = (text) => text.replace(/\d+(?=px)/g, (n) => Number(n) + 7);
  await withSite(['starminator'], (root, run, play) => {
    const table = join(root, TABLE);
    writeFileSync(table, Object.values(BREAKPOINTS).reduce((text, value) => mutant(text, `: ${value},`, `: ${value + 7},`), readFileSync(table, 'utf8')));
    run(ASTRO, 'build');
    assert.deepEqual(askedWidths(join(root, 'dist')), here.map(wider).sort());

    for (const [file, from, to] of [['styles/shelf.css', '>= --two-across)', '>= --tow-across)'], ['components/LowShelf.astro', '>= --two-across)', '>= --tow-across)'], ['components/LowShelf.astro', "under('two-across')", "under('tow-across')"]]) {
      const source = join(root, 'src', file);
      const written = readFileSync(source, 'utf8');
      writeFileSync(source, mutant(written, from, to));
      const { status, output } = play(ASTRO, 'build');
      writeFileSync(source, written);
      assert.notEqual(status, 0, `${file}, ${to}`);
      assert.match(output, /unknown breakpoint « tow-across »: src\/lib\/breakpoints\.mjs has two-across, /, `${file}, ${to}`);
      if (to.startsWith('>=')) assert.ok(output.includes(file), `${file} is named:\n${output.slice(-3000)}`);
    }
  });
});

test('3. the condition of a `sizes` is one pixel under the breakpoint; a name that is not one throws, an object\'s own among them', () => {
  assert.equal(under('desktop'), `(max-width: ${BREAKPOINTS.desktop - 1}px)`);
  for (const name of ['nope', '--desktop', 'toString']) assert.throws(() => under(name), new RegExp(`unknown breakpoint « ${name} »`));
});

test('4. the page changes at four widths of the window, 576, 720, 860 and 1040 px, and at no other, in its CSS and in the `sizes` of its images; another one fails', { skip: NOT_BUILT }, () => {
  /** The first width each condition of a width opens, or closes. */
  const turns = (conditions) => [...new Set(conditions.flatMap((c) => [...c.matchAll(/(max-width:\s*)?([\d.]+)px/g)].map(([, most, n]) => Number(n) + (most ? 1 : 0))))].sort((a, b) => a - b);
  // Written by hand.
  const WIDTHS = [576, 720, 860, 1040];
  const here = askedWidths(DIST);
  assert.ok(here.every((c) => /[\d.]px/.test(c)), 'each in px');
  assert.deepEqual(turns(here), WIDTHS);
  for (const other of ['@media (width>=920px)', '@media (max-width:1199px)', 'sizes (max-width: 919px)']) assert.notDeepEqual(turns([...here, other]), WIDTHS, other);
});
