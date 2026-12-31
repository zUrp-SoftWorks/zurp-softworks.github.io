// The site is zUrp SoftWorks's: the name of the site this repository was copied from is nowhere in it,
// but where it is a fact — the engine and the simulator's data, the fleet's own files, a line of
// provenance —, and nowhere in what the build writes but where the
// simulator's sheets and manuals write it. Run with `npm test`; test 2 reads the dist/ and the README
// kit the `## Test` sequence of CLAUDE.md writes first: without them, it is skipped and says so. Test
// 3: the deployment runs for this organisation only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

import { readConfig } from '../zurp-o-matic/config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const KIT = join(ROOT, '.zurp-catalog', 'readme-kit');

/** The inherited name, a line break or a comment's mark between its two words included. */
const INHERITED = /zurp(?:[ -]|\s*\n\s*(?:\/\/|#|\*)?\s*)embedded/gi;
/** Files read as text; the others (images, fonts) are the pixels' tests'. */
const TEXT = /\.(astro|mjs|js|ts|json|ya?ml|md|html|css|xml|txt|svg|webmanifest|example)$/i;

/** The files under `dir`, relative to it, but those a path of `out` starts. */
function filesOf(dir, out = []) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    if (out.includes(f.name)) return [];
    return f.isDirectory() ? filesOf(join(dir, f.name)).map((x) => join(f.name, x)) : [f.name];
  });
}

// The simulator's own words: each token of its sheets and manuals that holds the name (a package, an address).
const SIMULATOR = [...new Set(
  filesOf(join(ROOT, 'catalog-simulator'))
    .filter((f) => TEXT.test(f))
    .flatMap((f) => readFileSync(join(ROOT, 'catalog-simulator', f), 'utf8').match(/[^\s"'()<>]*zurp[ -]embedded[^\s"'()<>]*/gi) ?? []),
)].sort((a, b) => b.length - a.length);

/** `text` without the simulator's own words. */
const withoutSimulator = (text) => SIMULATOR.reduce((t, word) => t.replaceAll(word, ''), text);

test('1. the inherited name is nowhere in the repository but in the engine, the simulator, the fleet\'s files, a line of provenance, and the origin CLAUDE.md states', () => {
  const OUT = ['.git', 'node_modules', 'dist', '.astro', '.cache', '.zurp-catalog', '.claude', '.lcars', 'zurp-o-matic', 'catalog-simulator', '.lcars.json', '.gitea'];
  const found = [];
  for (const file of filesOf(ROOT, OUT).map((f) => f.split(sep).join('/'))) {
    if (file.startsWith('scripts/ci/') || file === 'test/identity.test.mjs' || !TEXT.test(file)) continue;
    let text = readFileSync(join(ROOT, file), 'utf8');
    if (file.startsWith('test/')) text = withoutSimulator(text); // an expected value copied from the simulator's data
    for (const m of text.matchAll(INHERITED)) {
      const from = text.lastIndexOf('\n', m.index) + 1;
      const line = text.slice(from, (text.indexOf('\n', m.index) + 1 || text.length + 1) - 1);
      if (/^\W*(SOURCE|REVISED):/.test(line)) continue;
      found.push(`${file}: ${line.trim().slice(0, 160)}`);
    }
  }
  // CLAUDE.md: one mention, the origin of the copy.
  const origin = found.filter((f) => f.startsWith('CLAUDE.md: '));
  assert.ok(origin.length <= 1, origin.join('\n'));
  assert.deepEqual(found.filter((f) => !origin.includes(f)), []);
});

const built = existsSync(join(DIST, 'index.html')) && existsSync(join(KIT, 'profile', 'README.md'));

test('2. what the build writes, dist/ and the README kit: the inherited name only where the simulator\'s sheets and manuals write it; every absolute address of the site on its own host', { skip: !built && 'no dist/ or no README kit: run the build and the kit first' }, () => {
  assert.ok(SIMULATOR.length >= 4, `the simulator's words: ${SIMULATOR.join(', ')}`);
  let read = 0;
  for (const [dir, name] of [[DIST, 'dist'], [KIT, 'readme-kit']]) {
    for (const file of filesOf(dir).filter((f) => TEXT.test(f))) {
      const text = readFileSync(join(dir, file), 'utf8').replaceAll('&quot;', '"');
      assert.deepEqual(withoutSimulator(text).match(INHERITED) ?? [], [], `${name}/${file}`);
      read++;
    }
  }
  assert.ok(read > 30, `${read} files read`);
  for (const file of filesOf(DIST).filter((f) => /(^|[\\/])index\.html$/.test(f))) {
    const html = readFileSync(join(DIST, file), 'utf8');
    const path = `/${dirname(file) === '.' ? '' : `${dirname(file)}/`}`;
    assert.equal(html.match(/<meta property="og:url" content="([^"]*)"/)?.[1], `https://zurp-softworks.github.io${path}`, file);
    assert.match(html.match(/<meta property="og:image" content="([^"]*)"/)?.[1] ?? '', /^https:\/\/zurp-softworks\.github\.io\/\S+$/, file);
  }
});

test('3. the deployment (.github/workflows/deploy.yml) is this organisation\'s: every job runs only when the owner of the repository is `org` of zurp-o-matic.yml; its triggers, a push to main, the members\' signal, a manual run and once a day', () => {
  const { org, site } = readConfig(ROOT);
  assert.deepEqual([org, site], ['zUrp-SoftWorks', 'https://zurp-softworks.github.io']);
  const { on, jobs } = yaml.load(readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8'));
  assert.deepEqual(Object.keys(jobs), ['build', 'deploy', 'org-readme']);
  for (const [id, job] of Object.entries(jobs)) assert.equal(job.if, `github.repository_owner == '${org}'`, `the owner guard of the job ${id}`);
  assert.deepEqual([on.push, on.repository_dispatch], [{ branches: ['main'] }, { types: ['zurp-catalog'] }]);
  assert.ok('workflow_dispatch' in on);
  assert.equal(on.schedule.length, 1);
  assert.match(on.schedule[0].cron, /^\d{1,2} \d{1,2} \* \* \*$/, 'once a day');
});

test('4. the sign is the human\'s, untouched; each font of the images has its licence', () => {
  assert.equal(createHash('sha256').update(readFileSync(join(ROOT, 'src/assets/brand/zurp-softworks-sign.png'))).digest('hex'), 'd7a364e1a3bf3b0704dbf49609d677c597a2fe1405d81d67c17a863ab3d68574');
  assert.deepEqual(readdirSync(join(ROOT, 'src/assets/fonts')).sort(), ['BarlowCondensed-ExtraBoldItalic.ttf', 'BarlowCondensed-OFL.txt', 'IBMPlexMono-Medium.ttf', 'IBMPlexMono-OFL.txt']);
});
