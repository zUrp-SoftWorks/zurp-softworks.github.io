// The listing for the curious (src/lib/listing.mjs): in a comment at the top of the source of every page,
// and in the console; its texts are content/'s, whatever they hold; its guard (scripts/lib/check-page.mjs,
// listingProblems). Run with `npm test`, after the build. test/single.test.mjs builds a site whose motto
// holds a quote and two hyphens.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { listingComment, listingOf, listingScript, siteListing } from '../src/lib/listing.mjs';
import { listingProblems } from '../scripts/lib/check-page.mjs';
import { descendants, parseHtml } from '../scripts/lib/html.mjs';
import { NOT_BUILT, ROOT, catalog, homePage, mutant, pageOf } from './support.mjs';

const skip = { skip: NOT_BUILT };
// Written by hand.
const LISTING = `10 PRINT "OUR PAIN. YOUR GAIN."
20 PRINT "REWRITTEN FROM SCRATCH. AGAIN."
30 GOTO 10

https://github.com/zUrp-SoftWorks`;

/** Every page of the site: its address, its HTML. */
const pages = async () => [['/', homePage()], ...(await catalog()).map((p) => [`/${p.slug}/`, pageOf(p.slug)])];
/** What `script` says to the console: the method and the arguments of each call, whatever the method is. */
function saidBy(script) {
  const calls = [];
  runInNewContext(script, { console: new Proxy({}, { get: (_, method) => (...args) => calls.push([method, ...args]) }) });
  return calls;
}

test('1. every page has the listing and the address in a comment of its first twenty lines, each on a line of its own, and nothing before its doctype', skip, async () => {
  assert.equal(siteListing(ROOT), LISTING);
  for (const [where, html] of await pages()) {
    assert.match(html, /^<!doctype html>/i, where);
    const [comment] = html.match(/<!--[\s\S]*?-->/);
    assert.equal(comment.slice(4, -3).trim(), LISTING, where);
    const lines = html.split('\n').slice(0, 20);
    for (const line of LISTING.split('\n')) assert.ok(lines.includes(line), `${where}: ${line}`);
  }
});

test('2. every page says the same in the console, in one ordinary message: its script, played as the page holds it; no other script of the page names the console, and it asks for no file', skip, async () => {
  for (const [where, html] of await pages()) {
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => /\bconsole\b/.test(m[2]));
    assert.deepEqual(scripts.map((m) => m[1]), [''], `${where}: one script, inline`);
    assert.deepEqual(saidBy(scripts[0][2]), [['log', LISTING]], where);
  }
});

test('3. the listing says the texts of content/: another motto, another pitch, another address, and it follows', () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-listing-'));
  try {
    cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
    const file = join(root, 'content', 'site.yml');
    const yml = mutant(readFileSync(file, 'utf8'), /^( +subtitle:).*$/m, '$1 Another motto.');
    writeFileSync(file, mutant(yml, /^( +url:).*$/m, '$1 https://github.com/another'));
    writeFileSync(join(root, 'content', 'home', 'pitch.md'), '---\nStatut: test\n---\n\nAnother pitch,\non two&nbsp;lines.\n');
    assert.equal(siteListing(root), '10 PRINT "ANOTHER MOTTO."\n20 PRINT "ANOTHER PITCH, ON TWO LINES."\n30 GOTO 10\n\nhttps://github.com/another');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('4. no text breaks the comment nor the script: a quote, two hyphens or more, the end of a comment, of a script, a backslash, a mark of the console', () => {
  assert.equal(listingOf({ motto: 'Say "yes" -- or ---.', pitch: 'A-b.', url: 'https://x.org/a--b' }), "10 PRINT \"SAY 'YES' - - OR - - -.\"\n20 PRINT \"A-B.\"\n30 GOTO 10\n\nhttps://x.org/a--b");
  for (const text of ['"', '--', '-->', '--!>', '<!--', '<!-->', '</script><p>x</p>', '<script>', '\\', '\\"', '%c%s', '${x}', "$& $' $`", '\u2028', '-']) {
    for (const words of [{ motto: text, pitch: 'P.', url: 'https://x.org' }, { motto: 'M.', pitch: text, url: 'https://x.org' }, { motto: 'M.', pitch: 'P.', url: `https://x.org/${text}` }]) {
      const listing = listingOf(words);
      // Its one end is its last three characters, for a browser too, which also ends a comment on `--!>`.
      const comment = listingComment(listing);
      assert.equal(comment.search(/--!?>/), comment.length - 3, comment);
      const script = listingScript(listing);
      assert.doesNotMatch(script, /</, script);
      assert.deepEqual(saidBy(script), [['log', listing]], script);
      const html = `<!doctype html><html><head>${comment}<script>${script}</script></head><body><p>after</p></body></html>`;
      assert.deepEqual(descendants(parseHtml(html)).map((n) => n.tag), ['html', 'head', 'script', 'body', 'p'], html);
      assert.deepEqual(listingProblems(html, 'p', listing), []);
    }
  }
});

test('5. the guard bites: no comment, a listing that does not say content/\'s texts or address, out of a comment, too far down; a console that says nothing, something else, twice, or a warning; anything before the doctype', skip, () => {
  for (const html of [homePage(), pageOf('starminator')]) {
    assert.deepEqual(listingProblems(html, 'p', LISTING), []);
    const says = (page, re) => assert.match(listingProblems(page, 'p', LISTING).join('\n'), re);
    const comment = listingComment(LISTING);
    const script = `<script>${listingScript(LISTING)}</script>`;
    says(mutant(html, comment, ''), /^p: no comment holds the listing "10 PRINT/);
    for (const [from, to] of [['OUR PAIN.', 'NO PAIN.'], ['AGAIN.', 'AT LAST.'], ['GOTO 10', 'GOTO 20'], ['zUrp-SoftWorks', 'another'], ['\n20', ' 20']]) says(mutant(html, comment, mutant(comment, from, to)), /^p: no comment holds the listing .*, one holds "<!--/);
    says(mutant(html, comment, `<p>${LISTING}</p>`), /^p: no comment holds the listing/);
    says(mutant(html, comment, `${'\n'.repeat(12)}${comment}`), /^p: the comment of the listing ends on line 21, expected in the first 20/);
    assert.deepEqual(listingProblems(mutant(html, comment, `${'\n'.repeat(11)}${comment}`), 'p', LISTING), []);
    says(mutant(html, script, ''), /^p: 0 script\(s\) say the listing/);
    says(mutant(html, 'console.log', 'console.warn'), /^p: 0 script\(s\) say the listing/);
    says(mutant(html, script, mutant(script, 'PAIN', 'GAIN')), /^p: 0 script\(s\) say the listing/);
    says(mutant(html, script, () => script + script), /^p: 2 script\(s\) say the listing/);
    for (const before of ['\n', comment]) says(`${before}${html}`, /^p: does not start with <!doctype html>/);
  }
});
