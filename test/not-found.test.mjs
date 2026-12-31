// The page of every address that does not exist, public/404.html: one file, the same to the byte on the
// three sites of zUrp Industries, that the build copies as it is and nothing leads to. Read in dist/ and
// in the README kit. Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DIST, NOT_BUILT, ROOT } from './support.mjs';

const PAGE = '404.html';
/** The file the three sites share: it changes on the three together, never here alone. */
const SHA256 = '4bf2eea922112d4bc093f4325df6788aafe56a7517ffafd0c78a85d52856ccd8';
const KIT = join(ROOT, '.zurp-catalog', 'readme-kit');
const TEXT = /\.(html|css|js|json|xml|txt|svg|md|webmanifest)$/i;
/** Its address, with its extension or without: GitHub Pages serves both. */
const ADDRESS = /\b404\.html|\/404(?![\w.-])/;

test('1. dist/404.html is the page the three sites share, to the byte', { skip: NOT_BUILT }, () => {
  assert.ok(existsSync(join(DIST, PAGE)), `no dist/${PAGE}`);
  assert.equal(createHash('sha256').update(readFileSync(join(DIST, PAGE))).digest('hex'), SHA256);
});

test('2. nothing the site serves, nor the README kit, names its address', { skip: NOT_BUILT || (!existsSync(KIT) && 'no README kit: write it first') }, () => {
  for (const link of ['href="/404"', 'href="/404.html"', 'https://zurp-softworks.github.io/404', '](404.html)']) assert.match(link, ADDRESS);
  for (const [dir, name] of [[DIST, 'dist'], [KIT, 'readme-kit']]) {
    const files = readdirSync(dir, { recursive: true }).filter((f) => TEXT.test(f) && !(dir === DIST && f === PAGE));
    assert.ok(files.length > 0, `no text in ${name}`);
    for (const file of files) assert.doesNotMatch(readFileSync(join(dir, file), 'utf8'), ADDRESS, `${name}/${file}`);
  }
});
