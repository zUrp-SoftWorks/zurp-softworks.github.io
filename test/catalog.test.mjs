// The catalog as the site reads it, and the README kit the organisation consumes.
//
// Run with `npm test` (needs `npm ci`). The catalog is read by the engine (zurp-o-matic/, a copy of
// zurp-o-matic's) with the site's configuration (zurp-o-matic.yml), each product then read with the
// site's interpretation (src/lib/interpretation.mjs, `withInterpretation`: what the pages read). A
// case the simulator does not hold is built in a temporary simulator (makeSim); a temporary site root
// (tempRoot) when the build's snapshot is needed: the loader empties .zurp-catalog/ of its root, never
// the repository's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { SLUG, readConfig } from '../zurp-o-matic/config.mjs';
import { catalogSource, githubBackend, simulatorBackend } from '../zurp-o-matic/catalog/source.mjs';
import { readRepoProducts } from '../zurp-o-matic/catalog/read.mjs';
import { artifactFile, readAndSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { catalogReport } from '../zurp-o-matic/catalog/report.mjs';
import { publishableSnapshot } from '../zurp-o-matic/publish-gate.mjs';
import { CHECK_STEP, CHECK_WORKFLOW, KIT_CHECK, MEMBER_CI, SIGNAL_EVENT, SIGNAL_SECRET, SIGNAL_WORKFLOW, WORKFLOW_DIRS, watchedPaths } from '../zurp-o-matic/catalog/member-kit.mjs';
import { CUSTOM_FIELD, CUSTOM_NATURE } from '../zurp-o-matic/catalog/natures.mjs';
import { manualPath } from '../zurp-o-matic/catalog/manual.mjs';
import { siteContent } from '../src/lib/content.mjs';
import { licenseContent, manualContent } from '../src/lib/vocabulary.mjs';
import { productLicense } from '../src/lib/license-stamp.mjs';
import { pageSheetData, withInterpretation } from '../src/lib/interpretation.mjs';
import { SIGNATURE_HEIGHT, SIGNATURE_WIDTH, signaturePng, signatureTexts } from '../src/lib/signature-image.mjs';
import { deducedGap, sheetDataSchema } from '../src/lib/sheet-data.mjs';
import { z } from 'astro/zod';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIM = join(ROOT, 'catalog-simulator');
/** The engine's configuration of the site (zurp-o-matic.yml): its organisation, folders, vocabulary and fields. */
const CONFIG = readConfig(ROOT);
const { org } = CONFIG;
/** The sheet of a member: where its three optional data are written. */
const SHEET = CONFIG.members.sheet;
const SIMULATOR = { ZURP_CATALOG: 'simulator' };

const VALID_SHEET = `name: Gizmo
tagline: A gizmo.
slogan: Gizmo all the things
category: Gadget
section: software
status: wip
description:
  - First paragraph.
poster: poster.png
posterAlt: Gizmo poster.
accent: '#123456'
`;
const PNG = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } }).png().toBuffer();
const gizmo = (sheet = VALID_SHEET, extra = {}) => ({ '9_Assets/zurp.yml': sheet, '9_Assets/poster.png': PNG, ...extra });

/** A temporary simulator: repos { name: { path: content } }, releases { name: [...] }, licenses { name: license }. */
function makeSim(repos, { releases = {}, licenses = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-sim-'));
  const write = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  for (const [name, files] of Object.entries(repos)) {
    mkdirSync(join(dir, 'repos', name), { recursive: true });
    for (const [path, content] of Object.entries(files)) write(join(dir, 'repos', name, path), content);
  }
  for (const [name, list] of Object.entries(releases)) write(join(dir, 'releases', `${name}.json`), JSON.stringify(list));
  for (const [name, license] of Object.entries(licenses)) write(join(dir, 'licenses', `${name}.json`), JSON.stringify(license));
  return dir;
}

/**
 * The problems of `kinds` (zurp-o-matic/catalog/problems.mjs), by repository in their order, the
 * messages of each: what the old reader listed per kind (`skipped`) before the engine's one list.
 */
function kindByRepo(problems, ...kinds) {
  const out = [];
  for (const p of problems) {
    if (!kinds.includes(p.kind)) continue;
    let entry = out.find((e) => e.repo === p.repo);
    if (!entry) out.push((entry = { repo: p.repo, problems: [] }));
    entry.problems.push(p.message);
  }
  return out;
}

/** The products read, as the pages read them: with the site's interpretation (src/data/catalog.ts), `bytes` those of the artifacts. */
const asPages = (products, bytes) => products.map((p) => withInterpretation(p, bytes ?? ((sha256) => p.artifactFiles.get(sha256))));

/**
 * A temporary simulator read by the engine with the site's configuration: its products as the pages
 * read them, every problem, the products skipped by repository, and the problems of its three
 * optional data (the site's interpretation's `org-left-out` of the sheet).
 */
async function readSim(dir) {
  const { products, problems } = await readRepoProducts(simulatorBackend(dir, { org }), { config: CONFIG });
  return { products: asPages(products), problems, skipped: kindByRepo(problems, 'product-skipped'), sheetDataProblems: kindByRepo(problems.filter((p) => p.file === SHEET), 'org-left-out') };
}

/** A temporary site root: a copy of content/ and of the simulator, which `edit(simDir)` may change. */
function tempRoot(edit = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(SIM, join(root, 'catalog-simulator'), { recursive: true });
  edit(join(root, 'catalog-simulator'));
  return root;
}
/** The site's configuration, its simulator the one of the temporary root `root`. */
const configAt = (root) => ({ ...CONFIG, root, files: { ...CONFIG.files, simulator: join(root, 'catalog-simulator') } });

/**
 * The build's snapshot of a temporary root, and the catalog the scripts after the build assemble
 * from it (zurp-o-matic/catalog/built.mjs): `products` as the pages read them, `built` as the engine
 * gives it (the catalog report's input), the products skipped and the problems of the three data.
 */
async function built(root, env = SIMULATOR) {
  const config = configAt(root);
  await readAndSnapshot({ root, env, config });
  const snapshotFile = join(root, '.zurp-catalog', 'remote.json');
  const catalog = await loadBuiltCatalog({ snapshotFile, root, config });
  return {
    snapshotFile,
    ...catalog,
    built: catalog,
    products: asPages(catalog.products, (sha256) => readFileSync(artifactFile(root, sha256))),
    skipped: kindByRepo(catalog.problems, 'product-skipped'),
    sheetDataProblems: kindByRepo(catalog.problems.filter((p) => p.file === SHEET), 'org-left-out'),
  };
}

// 1 -------------------------------------------------------------------------------------------------
test('1. the build fails without a named catalog source; a catalog read from `simulator` is never published — built on GitHub Actions too, refused by the publication gate', async () => {
  assert.throws(() => catalogSource({}), /no source named/);
  const root = tempRoot();
  await assert.rejects(readAndSnapshot({ root, env: {}, config: configAt(root) }), /no source named/);
  const onActions = { ZURP_CATALOG: 'simulator', GITHUB_SERVER_URL: 'https://github.com' };
  assert.equal(catalogSource(onActions), 'simulator');
  const { snapshotFile } = await built(tempRoot(), onActions);
  assert.throws(() => publishableSnapshot(snapshotFile, CONFIG), /not from GitHub — not published/, 'the simulator read on GitHub Actions is never published');
  assert.equal(catalogSource({ ZURP_CATALOG: 'github', GITHUB_SERVER_URL: 'https://github.com' }), 'github');
});

// 2 -------------------------------------------------------------------------------------------------
test('2. an invalid repository sheet skips that product, the others are read; an unreadable poster skips nothing: the product is published without it', async () => {
  const sim = makeSim({
    alpha: gizmo(VALID_SHEET.replace('name: Gizmo\n', '')),
    bravo: { ...gizmo(), '9_Assets/poster.png': 'not an image' },
    charlie: gizmo(),
  });
  const { products, problems, skipped } = await readSim(sim);
  assert.deepEqual(products.map((p) => [p.slug, p.posterPath]), [['bravo', null], ['charlie', '9_Assets/poster.png']]);
  assert.deepEqual(skipped.map((s) => s.repo), ['alpha']);
  assert.match(skipped[0].problems.join('\n'), /repository alpha .*field `name`: missing/);
  assert.match(kindByRepo(problems, 'poster-left-out').find((s) => s.repo === 'bravo').problems.join('\n'), /repository bravo .*field `poster`: 9_Assets\/poster\.png does not decode as an image .* — the product is published without a poster/);
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a repository without 9_Assets/zurp.yml is not in the catalog, without an error', async () => {
  const sim = makeSim({ '.github': { 'profile/README.md': '# org\n' }, docs: { 'README.md': '# docs\n', '9_Assets/notes.txt': 'x' }, charlie: gizmo() });
  const { products, problems } = await readSim(sim);
  assert.deepEqual(products.map((p) => p.slug), ['charlie']);
  assert.deepEqual(problems, []);
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the status is the sheet’s, the version is the tag of the latest release; a status out of the vocabulary publishes the product at it, as written, and says so; one that differs by its case alone is the vocabulary’s; a status that is not a text skips the product', async () => {
  const sheet = (status) => VALID_SHEET.replace('status: wip', `status: ${status}`);
  const rel = (tag, at, more = {}) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false, ...more });
  const sim = makeSim(
    { alpha: gizmo(sheet('released')), bravo: gizmo(sheet('wip')), charlie: gizmo(sheet('future')), delta: gizmo(sheet('beta')), echo: gizmo(sheet('[beta]')), foxtrot: gizmo(sheet('Released').replace('section: software', 'section: SoftWare')) },
    {
      releases: {
        bravo: [rel('v1.0', '2026-09-01T00:00:00Z'), rel('v2.0-rc1', '2026-10-01T00:00:00Z', { prerelease: true }), rel('v3', '2026-10-05T00:00:00Z', { draft: true })],
        delta: [rel('v1.0', '2026-09-01T00:00:00Z')],
      },
    },
  );
  const { products, problems, skipped } = await readSim(sim);
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual([by.alpha.status, by.alpha.release], ['released', null], 'released by its sheet, without any release');
  assert.deepEqual([by.bravo.status, by.bravo.release?.tag], ['wip', 'v2.0-rc1'], 'a release does not change the status');
  assert.equal(by.charlie.status, 'future');
  // Out of the vocabulary (zurp-o-matic 19ef48c, the human's principle of 2026-12-03): published at
  // it, as written, never replaced, and said; not a text: skipped.
  assert.deepEqual([by.delta.status, by.delta.release?.tag], ['beta', 'v1.0'], 'a status out of the vocabulary: as written, its release read');
  assert.deepEqual([by.foxtrot.status, by.foxtrot.section], ['released', 'software'], 'the case aside, a value of the vocabulary: published as the vocabulary writes it, said by nothing');
  assert.deepEqual(kindByRepo(problems, 'sheet-off-vocabulary').map((s) => s.repo), ['delta']);
  assert.match(kindByRepo(problems, 'sheet-off-vocabulary')[0].problems.join('\n'), /field `status`: "beta" is not a status of the vocabulary \(expected one of: wip, future, released\) — published as written/);
  assert.deepEqual(skipped.map((s) => s.repo), ['echo']);
  assert.match(skipped[0].problems.join('\n'), /field `status`: must be a non-empty text/);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. licences: a recognised spdx_id gives its name, NOASSERTION the generic one, null none; the hardware licence is the first line of LICENSE-HARDWARE, none without the file', async () => {
  const texts = licenseContent(ROOT);
  const sim = makeSim(
    {
      alpha: gizmo(VALID_SHEET, { 'LICENSE-HARDWARE': '\n  Open Community License (OCL v1.1)\n\nThe text of the licence.\n' }),
      bravo: gizmo(),
      charlie: gizmo(),
    },
    {
      licenses: {
        alpha: { key: 'gpl-3.0', name: 'GNU General Public License v3.0', spdx_id: 'GPL-3.0', url: null, node_id: 'n' },
        bravo: { key: 'other', name: 'Other', spdx_id: 'NOASSERTION', url: null, node_id: 'o' },
        charlie: null,
      },
    },
  );
  const { products } = await readSim(sim);
  const by = Object.fromEntries(products.map((p) => [p.slug, { p, software: productLicense(p, 'software', texts), hardware: productLicense(p, 'hardware', texts) }]));
  assert.deepEqual(by.alpha.software, { label: 'GPL-3.0', title: 'GNU General Public License v3.0' });
  assert.deepEqual(by.bravo.software, { label: 'Other licence', title: null });
  assert.equal(by.charlie.p.license, null);
  assert.equal(by.charlie.software, null);
  assert.deepEqual(by.alpha.p.hardwareLicense, { title: 'Open Community License (OCL v1.1)' });
  assert.deepEqual(by.alpha.hardware, { label: 'OCL v1.1', title: 'Open Community License v1.1' });
  assert.equal(by.bravo.p.hardwareLicense, null, 'no LICENSE-HARDWARE: no hardware licence');
  assert.equal(by.bravo.hardware, null);
});

// 6 -------------------------------------------------------------------------------------------------
/** A fetch answering like api.github.com for `repos` and `files` ({ 'Repo/path': bytes }); 404 elsewhere; `fail` answers `status` to URLs holding `match`. */
function mockGitHub({ repos, files, fail }) {
  return async (url) => {
    if (fail && url.includes(fail.match)) return new Response('boom', { status: fail.status });
    const path = new URL(url).pathname;
    if (path === `/orgs/${org}/repos`) {
      return Response.json(repos.map((name) => ({ name, html_url: `https://github.com/${org}/${name}`, license: null })));
    }
    const m = path.match(new RegExp(`^/repos/${org}/([^/]+)/(contents/(.+)|releases)$`));
    if (m?.[2] === 'releases') return Response.json([]);
    const key = m && `${decodeURIComponent(m[1])}/${decodeURIComponent(m[3])}`;
    return key in files ? new Response(files[key]) : new Response('{"message":"Not Found"}', { status: 404 });
  };
}

test('6. GitHub: a failed request fails the build, except the 404 of a sheet, a poster or LICENSE-HARDWARE — a poster absent publishes its product without one', async () => {
  const repos = ['Alpha', 'Bravo', 'Charlie'];
  const files = { 'Bravo/9_Assets/zurp.yml': VALID_SHEET, 'Charlie/9_Assets/zurp.yml': VALID_SHEET, 'Charlie/9_Assets/poster.png': PNG };
  const read = (fail) => readRepoProducts(githubBackend({ org, fetchImpl: mockGitHub({ repos, files, fail }) }), { config: CONFIG });
  // Alpha: no sheet (404); Bravo: no poster (404), published without one; Charlie: no LICENSE-HARDWARE (404).
  const { products, problems } = await read();
  assert.deepEqual(asPages(products).map((p) => [p.slug, p.hardwareLicense, p.posterPath]), [['bravo', null, null], ['charlie', null, '9_Assets/poster.png']]);
  assert.deepEqual(kindByRepo(problems, 'product-skipped'), []);
  assert.deepEqual(kindByRepo(problems, 'poster-left-out').map((s) => s.repo), ['Bravo']);
  for (const fail of [
    { match: '/orgs/', status: 502 },
    { match: 'Charlie/contents/9_Assets/zurp.yml', status: 500 },
    { match: 'Charlie/contents/9_Assets/poster.png', status: 403 },
    { match: 'Charlie/contents/LICENSE-HARDWARE', status: 500 },
    { match: 'Charlie/releases', status: 502 },
  ]) {
    await assert.rejects(read(fail), new RegExp(`HTTP ${fail.status}`), fail.match);
  }
  const offline = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(readRepoProducts(githubBackend({ org, fetchImpl: offline }), { config: CONFIG }), /fetch failed/);
});

// The product header of Kraken, exactly as campaign #81 fixed it (ticket #83); the others differ by the slug only.
const KRAKEN_HEADER = `<!-- zurp-readme-header:begin — paste this block once, never again: the poster and the badges update themselves at each build of the site — do not edit it -->
<div align="center">

<a href="https://zurp-softworks.github.io/kraken/"><img src="9_Assets/kraken.webp" alt="zUrp SoftWorks product poster" width="420"></a>

![status](https://img.shields.io/endpoint?url=https%3A%2F%2Fzurp-softworks.github.io%2Fbrand%2Fstatus%2Fkraken.json)
![software licence](https://zurp-softworks.github.io/brand/badges/kraken/software.svg)
![hardware licence](https://zurp-softworks.github.io/brand/badges/kraken/hardware.svg)

</div>

<!-- zurp-readme-header:end -->`;

// The footer block of every product README (ticket #115), byte for byte: the plate (a link to the
// site), the signature, the two links in text — and nothing else, no product name.
const FOOTER = `<!-- zurp-readme-footer:begin — paste this block once, at the end of the README, never again: the plate and the signature update themselves at each build of the site — do not edit it -->
<p align="center"><a href="https://zurp-softworks.github.io/"><img src="https://zurp-softworks.github.io/brand/zurp-plate.webp" alt="zUrp SoftWorks corporate logotype" width="400"></a></p>

<p align="center"><img src="https://zurp-softworks.github.io/brand/signature.png" alt="zUrp SoftWorks signature" width="400"></p>

<p align="center"><a href="https://zurp-softworks.github.io/">Website</a> · <a href="https://github.com/zUrp-SoftWorks">GitHub organisation</a></p>
<!-- zurp-readme-footer:end -->`;

// The table of the natures of the guide's § 5 (ticket #45), as the template says them in French
// from the view (`natures`), here from the natures the engine resolves (`natures` of a configuration):
// a requirement by its form, those of an `anyOf` one of which is enough, an `anyOf` in an `anyOf`
// said one level down — deeper, not said; `custom`, its label's field.
function requirementSaid(req, depth = 0) {
  if ('manual' in req) return `une page \`${req.manual}\` du manuel : \`${manualPath(CONFIG.members.manual, req.manual, '<lang>')}\``;
  if ('field' in req) return `le champ \`${req.field}\` de la fiche`;
  if ('repoFile' in req) return `le fichier \`${req.repoFile}\` à la racine du dépôt`;
  if (depth === 0) return `au choix, ${req.anyOf.map((r) => requirementSaid(r, 1)).join(', **ou** ')}`;
  if (depth === 1) return `l'un de ceux-ci : ${req.anyOf.map((r) => requirementSaid(r, 2)).join(', ou ')}`;
  return '';
}
const natureRows = (natures) =>
  Object.entries(natures)
    .map(([id, { requires }]) =>
      id === CUSTOM_NATURE
        ? `| \`${id}\` | aucune : la nature d'un projet que les autres ne disent pas ; la fiche porte son libellé, le champ \`${CUSTOM_FIELD}\` |`
        : `| \`${id}\` | ${requires.length ? requires.map((r) => requirementSaid(r)).join(' ; **et** ') : 'aucune'} |`,
    )
    .join('\n');

// The natures of a test configuration (ticket #45): one of the engine's given a requirement more, a
// nature of the organisation's own with every form of a requirement, an `anyOf` in an `anyOf` included.
const TEST_NATURES = `natures:
  web:
    requires:
      - field: url
      - repoFile: LICENSE-HARDWARE
  kiln:
    requires:
      - manual: usage
      - field: slogan
      - anyOf:
          - field: tagline
          - anyOf:
              - manual: overview
              - repoFile: LICENSE-HARDWARE
`;
const KILN_ROW = "| `kiln` | une page `usage` du manuel : `9_Assets/manual/usage.<lang>.md` ; **et** le champ `slogan` de la fiche ; **et** au choix, le champ `tagline` de la fiche, **ou** l'un de ceux-ci : une page `overview` du manuel : `9_Assets/manual/overview.<lang>.md`, ou le fichier `LICENSE-HARDWARE` à la racine du dépôt |";

// 7 -------------------------------------------------------------------------------------------------
test('7. the README kit is generated from the built catalog: one header per product, no Mustache marker left empty; a product without a poster (Berserker) shows none, in its header or in the organisation README', async () => {
  const root = tempRoot();
  const { snapshotFile, products } = await built(root);
  const out = join(root, 'kit');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--catalog', snapshotFile, '--out', out], { stdio: 'pipe' });
  const headers = readdirSync(join(out, 'readme-kit', 'repos')).sort();
  assert.deepEqual(headers, products.map((p) => `${p.slug}.md`).sort(), 'one header per product of the built catalog');
  const files = ['profile/README.md', 'readme-kit/README.md', 'readme-kit/footer.md', ...headers.map((h) => `readme-kit/repos/${h}`)];
  // The step of the check of a member, as the kit writes it (readme-kit/member-check.yml): its line
  // holds `}}` (a program of node), text and not a marker — taken out of the guide before its markers are looked for.
  const step = readFileSync(join(out, CHECK_STEP), 'utf8').trim();
  for (const f of files) {
    // A GitHub Actions expression `${{ … }}` of a workflow extract is text, not a marker (guide, § 6).
    const text = readFileSync(join(out, f), 'utf8').replace(step, '').replace(/\$\{\{ [^{}]+ \}\}/g, '');
    assert.doesNotMatch(text, /\{\{|\}\}|<%|%>/, `${f}: a marker left as is`);
    assert.doesNotMatch(text, /="\s*"|\]\(\s*\)|!\[\s*\]|<a href="[^"]+">\s*<\/a>|<!--\s*—/, `${f}: a marker filled with nothing`);
  }
  assert.ok(products.some((p) => p.slug === 'kraken'), 'Kraken is in the built catalog (its header is checked as written)');
  // Kraken's block, byte for byte the one its README carries (campaign #81): its sheet names kraken.webp.
  assert.equal(readFileSync(join(out, 'readme-kit', 'repos', 'kraken.md'), 'utf8').trim(), KRAKEN_HEADER);
  for (const p of products) {
    const header = readFileSync(join(out, 'readme-kit', 'repos', `${p.slug}.md`), 'utf8');
    // Ticket #83: the poster by its relative path in the product repository — the file its sheet
    // names (`poster:`, the engine's posterPath: 9_Assets/<slug>.webp before, whatever the sheet
    // named); the badges stay absolute.
    assert.ok(header.includes(`/brand/badges/${p.slug}/hardware.svg`), p.slug);
    assert.ok(!header.includes('/brand/posters/'), `${p.slug}: no poster URL in the product header`);
    if (p.posterPath === null) {
      // Without a poster (the engine publishes it so): the block without its poster line, no image of a file that is not there.
      assert.ok(!header.includes('<img'), `${p.slug}: no poster in its header\n${header}`);
      assert.equal(header.trim(), KRAKEN_HEADER.replaceAll('kraken', p.slug).replace(/<a href="[^"]*"><img src="9_Assets\/[^"]*"[^\n]*<\/a>\n/, ''), p.slug);
      continue;
    }
    assert.ok(header.includes(`<img src="${p.posterPath}"`), p.slug);
    // Byte for byte, the block of the human's decision (campaign #81): the product READMEs carry it
    // verbatim — but for the poster's path where the sheet names another file than <slug>.webp.
    assert.equal(header.trim(), KRAKEN_HEADER.replaceAll('kraken', p.slug).replace(`9_Assets/${p.slug}.webp`, p.posterPath), p.slug);
  }
  // Ticket #115: one footer block for every product, byte for byte, out of repos/ (it names no product).
  assert.equal(readFileSync(join(out, 'readme-kit', 'footer.md'), 'utf8').trim(), FOOTER);
  // The guide's § 6 (tickets #96, #101): the workflow extract keeps its expression, the dispatch names the site's repository.
  const guide = readFileSync(join(out, 'readme-kit', 'README.md'), 'utf8');
  // Ticket #115: § 2 names the footer block, where it is published, its markers, its two images, and
  // its skeleton closes on it in place of the hand-written signature.
  assert.ok(guide.includes('[`zUrp-SoftWorks/.github` → `readme-kit/footer.md`](https://github.com/zUrp-SoftWorks/.github/blob/main/readme-kit/footer.md)'));
  assert.ok(guide.includes('<!-- zurp-readme-footer:begin … -->') && guide.includes('<!-- zurp-readme-footer:end -->'));
  assert.ok(guide.includes('https://zurp-softworks.github.io/brand/zurp-plate.webp') && guide.includes('https://zurp-softworks.github.io/brand/signature.png'));
  assert.ok(!guide.includes('… la signature …'), 'the skeleton shows the footer block, not a hand-written signature');
  assert.ok(guide.replace(/\s+/g, ' ').includes('le porte-étiquette du produit montre la licence du fichier `LICENSE`, et `NONE` sans elle'), 'the guide says the licence of the shelf label');
  // Ticket #98: the org's real secret, no placeholder left.
  assert.ok(guide.includes('GH_TOKEN: ${{ secrets.ZURP_SITE_DISPATCH }}'), 'the GitHub expression of the workflow extract, as written');
  assert.ok(!guide.includes('<SECRET>'), 'no <SECRET> placeholder left in the guide');
  assert.ok(guide.includes('gh api repos/zUrp-SoftWorks/zurp-softworks.github.io/dispatches -f event_type=zurp-catalog'));
  // Ticket #52 (the human's decision of 2026-12-03): § 6 says what the page does today — the tag of
  // the latest release, the sheet's install command, no file of a release to install — and that a
  // product wanting to publish something to install says so to the site's maintainers first; the
  // contract of the release files (#101, #102, #107) is out of the guide, the README sentence that
  // promised an install from the product page with it. The workflow extract and the dispatch stay.
  assert.ok(!guide.includes('Install it from your browser'), 'no README sentence promising an install the page does not make');
  assert.ok(!guide.includes('(Chrome or Edge)'), 'no ESP Launchpad browser list left in the guide');
  assert.ok(guide.includes('## 6. Publier un logiciel'));
  assert.doesNotMatch(guide, /launchpad|zurp-firmware|flashConfigURL/i);
  const flat = guide.replace(/\s+/g, ' ');
  const section6 = flat.slice(flat.indexOf('## 6. Publier un logiciel'), flat.indexOf("## 7. Le manuel d'un produit"));
  assert.ok(section6.length > 500, '§ 6 found');
  for (const said of [
    'le porte-étiquette du produit montre son tag (« Version »), ou « No release » quand le produit n\'en a aucune, et la page du produit mène à cette release (« Get your copy »)',
    "La page du produit montre la commande de sa fiche, `installCommand`",
    "La page n'affiche aucun des fichiers attachés à une release",
    '**le signale aux mainteneurs du site avant de publier**',
    'Le site ajoute ce qu\'il faut',
    '### Le workflow de release',
  ]) assert.ok(section6.includes(said), `§ 6 says: ${said}`);
  for (const former of [
    'bloc **Install**',
    'bloc Install',
    '`#install`',
    "l'onglet **Setup**",
    'ESP Web Tools',
    'manifest.json',
    '.hex',
    '.img.xz',
    '_bench.html',
    'Banc web',
    '### La phrase du README du produit',
    '### La release retenue',
    '<produit>_<version>_<cible>.<ext>',
    'le site le vérifie à chaque build',
    'architecte',
  ]) assert.ok(!section6.includes(former), `§ 6 no longer says: ${former}`);
  // Ticket #119: § 7's table of the tabs and their anchors come from the vocabulary of
  // content/site.yml, in its order; the template lists no tab by hand; asking for a tab is said.
  const { tabs } = manualContent(ROOT);
  const rows = tabs.map((t) => `| ${t.title} | \`${t.id}.<langue>.md\` | ${t.holds} |`).join('\n');
  assert.ok(guide.includes(`| onglet | fichier | ce qu'il porte |\n|---|---|---|\n${rows}\n\n`), 'the table of § 7, row by row from the vocabulary');
  assert.ok(guide.includes(`: ${tabs.map((t) => `\`https://zurp-softworks.github.io/<slug>/#${t.id}\``).join(', ')}.\n`), 'the anchors of § 7');
  assert.ok(guide.includes('### Demander un onglet') && flat.includes("il le signale aux mainteneurs du site, en disant ce que la page porterait"), 'how to ask for a tab, or any page of a manual the site does not show');
  // Ticket #37: what the engine 2eff520 asks of a member and checks — its natures (a), the signal
  // workflow (b), the check in its CI (c), what the build compares with the kit (d) — read on the
  // guide as rendered, its line breaks folded (`flat`, above).
  const released = CONFIG.readmeKit.releasedStatus;
  // § 7 says what the page does with the manual: a block per tab written, in the vocabulary's order, all
  // shown without JavaScript; the anchors; every language of a tab published, the reader's shown.
  const section7 = flat.slice(flat.indexOf("## 7. Le manuel d'un produit"), flat.indexOf('### Ce que le site signale'));
  assert.ok(section7.length > 1000, '§ 7 found');
  for (const said of [
    'Chaque onglet que le projet écrit est **un bloc de la page du produit**, titré par le site',
    "Les blocs se suivent dans l'ordre du vocabulaire",
    "La page les montre tous, l'un sous l'autre, sans JavaScript (seul le choix de la langue en demande, plus bas)",
    'Les blocs de la fiche ont aussi la leur : `#installation`, `#measurements`, `#conditions`',
    '**Le site publie toutes les langues livrées** : aucun fichier n\'est écarté pour sa langue',
    "celle qu'il a choisie avec le bouton des langues, sinon celle de son navigateur, sinon l'anglais",
    "Écrit dans une autre langue que l'anglais, une ligne en tête de son bloc le dit",
    '**Aucune traduction n\'est exigée**',
    'vers un autre fichier du manuel (`[Setup](setup.en.md)`), au bloc de son onglet ; vers une section d\'un autre fichier (`[Mise au point](usage.en.md#focus)`) ou du même (`[Installer](#installer)`), à cette section',
    "Un lecteur à qui l'onglet visé est montré dans une autre langue arrive au bloc de cet onglet, dans sa langue",
    "Une section que le fichier visé n'a pas mène aussi au bloc, et elle est signalée",
    '### Les ancres',
    'Elle mène à son bloc sur la page du produit',
    "n'a pas de bloc Setup pour autant : seul un fichier `setup.*.md` en fait un",
    // Ticket #52: what the build does with each file, said as it does it.
    '**Un sous-dossier de `9_Assets/manual/` n\'est pas lu** : ses fichiers ne sont ni publiés ni signalés',
    'le premier titre du fichier prend le niveau juste en dessous',
    'Un `#` est rangé de la même façon, sous le titre du bloc, jamais au niveau du nom du produit',
    "**Seules les images d'un fichier d'un onglet sont servies**, dans toutes ses langues",
    'tenu par les mainteneurs du site',
    // The five cases of an image left out (engine v1.1.0, catalog/manual.mjs), and what follows.
    '**Une image est écartée dans cinq cas** : absente du dépôt (un chemin faux, un fichier pas poussé) ; hors de `9_Assets/` ; donnée par une adresse en ligne (`https://…`, un badge par exemple) ; d\'un autre format que ces quatre (`.svg`, `.gif`…) ; illisible',
    "Elle est signalée avec le fichier du manuel qui l'appelle, le reste du manuel est publié, et le contrôle en CI passe, avec un avertissement",
  ]) {
    assert.ok(section7.includes(said), `§ 7 says: ${said}`);
  }
  for (const former of [
    "d'utilisation**, en onglets",
    '### Le bloc Install dans Setup',
    "L'ancre `#install` de la page ouvre l'onglet Setup",
    'a un onglet Setup même sans `setup.*.md`',
    "Sans ancre, la page s'ouvre sur son premier onglet",
    'garde sa page sans onglets',
    'puis son bloc Install',
    'mène à son onglet sur la page',
    'le bloc Install du site y est ajouté',
    '`#install`',
    // Ticket #52: an H1 is not shown as written, it is ranked under the block's title; no agent named.
    'Un `#` est affiché tel quel',
    '**La page montre un bloc à la fois**',
    'onglet de classement',
    // Ticket #57: no language left out.
    'une page dans une autre langue n\'est pas montrée',
    'un `.fr.md` seul est un repli',
    'un fichier dans une langue que le site ne montre pas',
    'architecte',
    "l'agence",
  ]) {
    assert.ok(!section7.includes(former), `§ 7 no longer says: ${former}`);
  }
  // (a) The natures (ticket #45): the table of § 5 is the view's `natures` — the configuration's,
  // resolved by the engine (CONFIG.natures) —, one row per nature in its order, each requirement said
  // in French from its form; the template writes none of them by hand (below).
  assert.ok(flat.includes('### Les natures du projet (`kinds`)'), '(a) the natures have their section');
  assert.ok(guide.includes(`| nature | exigence |\n|---|---|\n${natureRows(CONFIG.natures)}\n\n`), '(a) the table of § 5, row by row from the natures of the engine');
  for (const field of [`**\`${CUSTOM_FIELD}\`** — un texte non vide, le libellé de la nature \`${CUSTOM_NATURE}\``, '**`url`** — une adresse `https://`', '**`docs`** — une adresse `https://`']) assert.ok(flat.includes(field), `(a) ${field}`);
  // The rules of the engine b794a6e (« blocking by danger only », catalog/natures.mjs, member-check/check.mjs):
  // nothing of the natures fails the check or leaves the product out, at any status — the status from the view.
  assert.ok(flat.includes(`**Une faute de déclaration n'écarte pas le produit, et ne fait pas échouer le contrôle, quel que soit le statut du projet** : une nature inconnue, une nature écrite deux fois, \`${CUSTOM_NATURE}\` dans \`kinds\` sans le champ \`${CUSTOM_FIELD}\`, ou le champ \`${CUSTOM_FIELD}\` sans \`${CUSTOM_NATURE}\` dans \`kinds\`.`), '(a) a fault of declaration never fails the check');
  assert.ok(flat.includes("Le build publie le produit avec ses natures telles qu'écrites, son rapport signale la faute, et le contrôle l'écrit en avertissement."), '(a) the build publishes the product despite it, the check warns');
  assert.ok(flat.includes(`**Une exigence non remplie n'écarte jamais le produit, et ne fait jamais échouer le contrôle, quel que soit le statut du projet** : le contrôle l'écrit en avertissement, et le build publie le produit quand même, son rapport signalant l'exigence non remplie — au statut publié, \`${released}\`, il la range à part.`), '(a) a requirement not met never blocks, at any status');
  assert.ok(flat.includes('**Aucune nature déclarée** (`kinds` absent ou vide) : un avertissement du contrôle, jamais un échec.'), '(a) no nature declared is a warning');
  assert.ok(flat.includes('**Un champ mal formé est retiré**, comme tout champ facultatif de la fiche') && flat.includes('Le build publie le produit sans ce champ, et son rapport le nomme ; le contrôle l\'écrit en avertissement.'), '(a) an ill-typed field of the natures is left out, the product published');
  // What the guide said before the engine b794a6e, now false: none of it is left (each fails on the former text).
  for (const former of [
    'Un champ mal formé écarte le produit',
    'mais fait échouer le contrôle',
    "ne bloque qu'au statut publié",
    'le contrôle échoue pour un projet',
    'la dit bloquante pour le contrôle',
    'Le build saute le produit et son rapport nomme le champ ; le contrôle échoue',
    "La fiche d'un produit exige une affiche",
    '(sa fiche, son slug, son affiche)',
    "une affiche dont l'extension n'est pas le format de ses octets, une faute de déclaration des natures quel que soit le statut",
    'ou le workflow lui-même',
  ]) assert.ok(!flat.includes(former), `no longer said: ${former}`);
  // The poster is optional (#120 of the engine): a product without one is published, the site draws
  // a box in its place, the header of its README none.
  assert.ok(flat.includes("**L'affiche, facultative.** La fiche d'un produit peut nommer son affiche"), 'the poster, optional');
  assert.ok(flat.includes("**est publié quand même** : le site dessine à sa place une **boîte provisoire** à son nom, aux mêmes endroits ; l'en-tête de son README n'en montre aucune"), 'without a poster: published, a box drawn by the site, none in the README');
  // Not naming one is permitted, naming one the site cannot show is a fault (engine v1.1.0, `poster-undeclared` and `poster-left-out`).
  assert.ok(flat.includes("**ne pas nommer d'affiche est permis** : c'est un avis, pas une faute"), 'no poster named: permitted');
  assert.ok(flat.includes("**nommer une affiche que le site ne peut pas montrer** (absente du dépôt, hors de `9_Assets/`, d'un format refusé ou illisible) **est une faute, à corriger**"), 'a poster named that cannot be shown: a fault');
  assert.ok(flat.includes('Dans les deux cas, le produit est publié, et le contrôle en CI passe, avec un avertissement.'), 'both published, the check passing');
  assert.ok(flat.includes('Elle peut être carrée ou en hauteur : le site la montre entière'), 'a poster of any proportions, whole');
  assert.ok(flat.includes('**Un produit publié sans affiche n\'en a pas dans son bloc**'), 'the header block without a poster');
  // The image of the README (`readmeImage`, test 23): what it does, its rules, the poster in its
  // place when it is left out, where a click on each leads, and when the header is pasted again.
  for (const said of [
    "**L'image du README, facultative.** La fiche peut nommer une autre image pour l'en-tête du README (`readmeImage:` de `9_Assets/zurp.yml`)",
    "l'en-tête la montre **à la place de l'affiche**",
    "Ses règles sont celles de l'affiche",
    "**l'en-tête revient à l'affiche**, ou à aucune image si le produit n'a pas d'affiche",
    '**Recolle-le quand tu ajoutes, changes ou retires `readmeImage:`**',
    "C'est l'exception au « never again » que dit le commentaire d'ouverture du bloc",
    "**l'image du README ouvre son fichier, en grand**",
    "**l'affiche mène à la page du produit** sur le site",
    '**Un bloc collé avant cette version** est à **recoller une fois**',
    '**il montre une image du README** (`readmeImage:`), et un clic sur elle mène à la page du produit',
  ]) assert.ok(flat.includes(said), `the image of the README: ${said}`);
  assert.ok(!flat.includes('Ne le recolle pas, ne le modifie pas'), 'no longer said: the header is never pasted again');
  // The fields (#118 and #125 of the engine): a field ill-formed is left out, an unknown one ignored,
  // an expected one missing said, the product published; a section or a status out of the vocabulary
  // published as written, shown under its value after the known ones, a warning of the member's CI —
  // no fallback value any more (zurp-o-matic 19ef48c); name, section, status that are no text still
  // leave the product out.
  assert.ok(flat.includes('**un champ mal formé est retiré**') && flat.includes('**un champ que la fiche ne connaît pas est ignoré**'), 'the fields left out or ignored, the product published');
  assert.ok(flat.includes('**un autre champ obligatoire absent est signalé**') && flat.includes('le produit est publié sans lui'), 'an expected field missing: said, the product published');
  // The fields of the organisation it expects (ticket #58: `tagline` and `category`, the theme's
  // baseline), named by the guide as the configuration declares them; the old « none today » gone.
  const expected = Object.entries(CONFIG.sheetFields).filter(([, f]) => !f.optional).map(([k]) => k);
  assert.deepEqual(expected, ['tagline', 'category'], 'zurp-o-matic.yml: the organisation expects `tagline` and `category`, nothing else');
  assert.ok(flat.includes("l'exemple de fiche marque `required` : `tagline`, l'accroche du logiciel, et `category`, le genre de logiciel que dit sa page, que chaque projet remplit ; absent ou écrit vide, le rapport du build le nomme et le contrôle en CI du dépôt l'écrit en avertissement, et passe ; écrit par langue, il est présent) : le produit est publié sans lui"), 'the guide names the two expected fields: said, the product published');
  assert.ok(!flat.includes("aucun aujourd'hui, ils sont tous facultatifs"), 'no « none today, all optional » left in the guide');
  assert.ok(flat.includes(`**une section ou un statut écrit hors du vocabulaire est publié tel qu'écrit**, jamais remplacé par une autre valeur : un \`status:\` qui n'est aucun de ${CONFIG.vocabulary.statuses.map((x) => `\`${x}\``).join(', ')}, une \`section:\` qui n'est aucune de ${CONFIG.vocabulary.sections.map((x) => `\`${x}\``).join(', ')}. Le site l'affiche sous son nom, après les valeurs connues`), 'a section or a status out of the vocabulary: published as written, shown under its name');
  assert.ok(flat.includes("**Majuscules et minuscules ne comptent pas** : une section ou un statut qui ne diffère d'une valeur du vocabulaire que par la casse est cette valeur ; le produit est publié avec la forme de la liste"), 'the case of a section or a status does not count (test 4)');
  assert.ok(flat.includes("Le contrôle en CI du dépôt l'écrit en avertissement, et passe."), 'a warning of the member\'s CI');
  assert.ok(flat.includes("Une section ou un statut absent, ou qui n'est pas un texte, laisse toujours le projet hors du catalogue."), 'absent or not a text: still out');
  assert.doesNotMatch(flat, /fallback|valeur de repli|publiée? (au statut|en `)/i, 'no fallback value');
  // No nature requires anything (no `natures` in zurp-o-matic.yml): the guide says so, and its table « aucune » for each.
  assert.ok(Object.values(CONFIG.natures).every((n) => n.requires.length === 0), 'zurp-o-matic.yml declares no requirement of a nature');
  assert.ok(flat.includes("**Aucune nature n'a d'exigence aujourd'hui**"), 'the guide: no nature requires anything');
  for (const id of Object.keys(CONFIG.natures).filter((n) => n !== CUSTOM_NATURE)) assert.ok(flat.includes(`| \`${id}\` | aucune |`), `${id}: « aucune » in the table`);
  // Ticket #45: a new member starts from the example of a sheet and the skeleton of a README the kit
  // publishes — the guide links each by its path in the kit, in its section « Démarrer un projet ».
  const sheetExample = `${SHEET}.example`;
  assert.ok(existsSync(join(out, 'readme-kit', sheetExample)) && existsSync(join(out, 'readme-kit', 'member-readme.md')), 'the kit writes the example of a sheet and the skeleton of a README');
  const start = flat.slice(flat.indexOf('## Démarrer un projet'), flat.indexOf('## 1. README de l\'organisation'));
  assert.ok(start.includes(`[\`${sheetExample}\`](${sheetExample}) (ce dossier) est l'**exemple de fiche**`) && start.includes(`Copie-le en \`${SHEET}\` du dépôt`), 'the example of a sheet, where a project starts');
  assert.ok(start.includes("[`member-readme.md`](member-readme.md) (ce dossier) est le **squelette de README**") && start.includes('Copie-le en `README.md`'), 'the skeleton of a README, where a project starts');
  // (b) The signal workflow: copied as is, once, never edited; its event, the site's repository, the secret — the view's.
  assert.ok(existsSync(join(out, 'readme-kit', basename(SIGNAL_WORKFLOW))), '(b) the kit writes the signal workflow');
  const file = basename(SIGNAL_WORKFLOW);
  assert.ok(flat.includes(`Copie [\`${file}\`](${file}) (ce dossier) **tel quel** en \`${SIGNAL_WORKFLOW}\` du dépôt produit, **une seule fois**, et ne l'édite pas`), '(b) copy the signal workflow as is, once');
  assert.ok(flat.includes(`il envoie l'événement \`${SIGNAL_EVENT}\` au dépôt du site, [zUrp-SoftWorks/zurp-softworks.github.io](https://github.com/zUrp-SoftWorks/zurp-softworks.github.io), avec le secret de l'organisation \`${SIGNAL_SECRET}\``), '(b) its event, the site\'s repository, its secret');
  // The paths a push must touch to send the signal (#113 of the engine): the view's `signal.watched`, in its order, never a list of the template.
  const watched = watchedPaths(CONFIG);
  assert.ok(watched.includes('README.md') && watched.some((path) => path.startsWith('LICEN')), 'the engine watches the licence and the README too');
  assert.ok(guide.includes(`des caractères listés) :\n\n${watched.map((path) => `- \`${path}\``).join('\n')}\n`), '(b) the paths that send the signal, from the view');
  // § 6 sends to the passage on the signal workflow.
  assert.ok(flat.includes("le secret de l'org qu'utilise déjà le workflow de signal du dépôt (§ 5, « Le workflow de signal »)"), '§ 6 sends to the signal workflow');
  // (c) The check in CI: the step of the kit, byte for byte, rendered from the view; where, when it fails or passes, no check ran, 5 minutes.
  assert.ok(guide.includes('```yaml\n' + step + '\n```\n'), '(c) the guide holds the step of readme-kit/member-check.yml, byte for byte');
  // Where to put it (engine v1.1.0): the whole workflow of the kit, copied, in a project without a CI;
  // the step, pasted, in a CI it has — said wherever the guide speaks of it.
  const checkFile = basename(KIT_CHECK);
  const checkLink = `[\`${checkFile}\`](${checkFile})`;
  const stepLink = `[\`${basename(CHECK_STEP)}\`](${basename(CHECK_STEP)})`;
  const folders = WORKFLOW_DIRS.map((dir) => `\`${dir}/\``).join(' ou ');
  assert.ok(existsSync(join(out, KIT_CHECK)), '(c) the kit writes the workflow of the check');
  assert.ok(flat.slice(0, flat.indexOf('## Démarrer un projet')).includes(`${checkLink}, le workflow qui lance le contrôle d'un membre, pour un projet sans CI ; ${stepLink}, l'étape qui lance le même contrôle, pour un projet qui a déjà une CI`), '(c) the files of the folder: the workflow and the step');
  assert.ok(start.includes(`un projet sans CI copie ${checkLink} (ce dossier) tel quel en \`${CHECK_WORKFLOW}\` ; un projet qui a déjà une CI y colle plutôt l'étape de ${stepLink}`), '(c) where a project starts: copy the workflow, or paste the step');
  assert.ok(flat.includes(`le contrôle d'un membre : le workflow \`${CHECK_WORKFLOW}\`, ou une étape de la CI que le projet a déjà`), '(c) out of the tree of folders: the workflow, or the step');
  assert.ok(flat.includes(`**Un projet sans CI** copie ${checkLink} (ce dossier) **tel quel** en \`${CHECK_WORKFLOW}\` du dépôt produit, **une seule fois**`), '(c) without a CI: copy the workflow as is, once');
  assert.ok(flat.includes(`**Un projet qui a déjà une CI** y colle plutôt l'étape de ${stepLink}, **une seule fois**, dans un workflow de ${folders}, sous les \`steps:\` d'un job qui a récupéré le dépôt`), '(c) with a CI: where to paste the step');
  // Where the build looks for the line: both folders; the usual CI of Gitea is named as one path the signal watches, no more.
  assert.ok(flat.includes(`le build la cherche, telle quelle, dans les fichiers \`.yml\` et \`.yaml\` placés directement dans ${folders}, pas dans un sous-dossier`), '(c) where the build looks for the line');
  assert.equal(guide.split(MEMBER_CI).length - 1, 1, `(c) ${MEMBER_CI}: in the list of the paths of the signal, nowhere else`);
  // A push that changes the check's workflow alone sends no signal: the workflow does not watch it.
  assert.ok(!watched.includes(CHECK_WORKFLOW), 'the signal does not watch the workflow of the check');
  assert.ok(flat.includes("Un push qui ne change aucun de ces fichiers n'envoie rien, même s'il change un autre workflow, celui du contrôle compris"), '(b) what sends no signal');
  assert.ok(flat.includes('**elle échoue** quand le contrôle trouve une erreur') && flat.includes('**elle passe** sinon'), '(c) when the step fails, when it passes');
  assert.ok(flat.includes("ce pour quoi le build écarterait le produit — sa fiche (illisible, ou son `name`, sa `section` ou son `status` absent ou qui n'est pas un texte), son slug —, et rien d'autre"), '(c) it fails on what the build leaves out, and nothing else');
  assert.ok(flat.includes('ce que le build publierait sans, ou tel qu\'écrit (un champ obligatoire absent, un champ mal formé, un champ inconnu, une section ou un statut hors du vocabulaire'), '(c) it passes, warning, on what the build publishes without or as written');
  assert.ok(flat.includes("elle avertit que **no check ran** (`NO CHECK RAN` dans son journal), et passe : aucun contrôle n'a tourné"), '(c) no check ran, and the step passes');
  assert.ok(flat.includes('**Un changement des règles met jusqu\'à 5 minutes**'), '(c) 5 minutes');
  // (d) What the build compares with the kit: never a reason to leave the product out.
  assert.ok(flat.includes("**Un écart n'empêche jamais la publication du produit**"), '(d) a gap never stops the publication');
  for (const gap of [
    '`README.md` absent, ou sans le bloc d\'en-tête de son produit (§ 2), ou avec ce bloc retouché',
    'de même pour le bloc de pied de page',
    `\`${SIGNAL_WORKFLOW}\` absent, ou différent de [\`${file}\`](${file})`,
    `la ligne du contrôle, absente de tous les fichiers \`.yml\` et \`.yaml\` placés directement dans ${folders}`,
    'Du workflow du contrôle copié dans le dépôt, seule la ligne du contrôle est comparée, pas le reste',
    'même dans un commentaire',
  ]) assert.ok(flat.includes(gap), `(d) ${gap}`);
  assert.ok(guide.includes('**signalé\n  au build**'), 'a name outside the vocabulary is reported');
  const template = readFileSync(join(ROOT, 'content', 'readme-kit', 'guide.md'), 'utf8');
  for (const t of tabs) assert.ok(!template.includes(`\`${t.id}.en.md\``) && !template.includes(`#${t.id}\``), `${t.id}: not written by hand in the template`);
  // Ticket #45: the template writes none of the values of the signal (its event, its secret, its
  // workflow), nor the host of GitHub's raw files — each comes from the view —, and its section on
  // the natures (its table, its rules, its example) names no nature by hand, its Mustache tags aside.
  for (const value of [SIGNAL_EVENT, SIGNAL_SECRET, SIGNAL_WORKFLOW, basename(SIGNAL_WORKFLOW), CHECK_WORKFLOW, checkFile, basename(CHECK_STEP), WORKFLOW_DIRS[1], 'raw.githubusercontent.com', 'LICENSE.md', 'COPYING']) {
    assert.ok(!template.includes(value), `${value}: not written by hand in the template`);
  }
  const naturesSection = template.slice(template.indexOf('### Les natures du projet'), template.indexOf('### Les données facultatives de la fiche'));
  assert.ok(naturesSection.includes('{{#natures}}'), 'the section on the natures walks the view');
  const naturesText = naturesSection.replace(/\{\{[^{}]*\}\}\}?/g, '');
  for (const id of Object.keys(CONFIG.natures)) assert.doesNotMatch(naturesText, new RegExp(`\\b${id}\\b`), `${id}: no nature written by hand in the section on the natures`);
  // Ticket #45: the natures are the configuration's — one of the engine's given a requirement more and
  // a nature added, in the configuration of a test site, change the rendered guide, its template the same.
  writeFileSync(join(root, 'zurp-o-matic.yml'), `${readFileSync(join(ROOT, 'zurp-o-matic.yml'), 'utf8')}\n${TEST_NATURES}`);
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  const testNatures = readConfig(root).natures;
  assert.deepEqual(Object.keys(testNatures), [...Object.keys(CONFIG.natures), 'kiln'], 'the test configuration adds a nature');
  const outNatures = join(root, 'kit-natures');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--root', root, '--catalog', snapshotFile, '--out', outNatures], { stdio: 'pipe' });
  const guideNatures = readFileSync(join(outNatures, 'readme-kit', 'README.md'), 'utf8');
  assert.ok(guideNatures.includes(`| nature | exigence |\n|---|---|\n${natureRows(testNatures)}\n\n`), 'the table of § 5 follows the natures of the configuration');
  assert.ok(guideNatures.includes(KILN_ROW) && guideNatures.includes('| `web` | le champ `url` de la fiche ; **et** le fichier `LICENSE-HARDWARE` à la racine du dépôt |'), 'the nature added and the requirement added, said');
  assert.ok(!guide.includes('`kiln`') && !guide.includes('`web` | le champ `url` de la fiche ;'), 'the site\'s guide is not the test configuration\'s');
  const org = readFileSync(join(out, 'profile', 'README.md'), 'utf8');
  for (const p of products) assert.ok(org.includes(`>${p.name}</a>`), `${p.name} in the organisation README`);
  // The links of each row, all of them, in order: its image, when it has one, and its name lead to its repository,
  // the badge at its end, alone, to its page on the site.
  const tableRows = org.match(/<tr>[\s\S]*?<\/tr>/g);
  assert.equal(tableRows.length, products.length, 'one row per product');
  for (const p of products) {
    const row = tableRows.find((r) => r.includes(`>${p.name}</a></b>`));
    const image = (folder, alt) => [p.repo, `<img src="https://zurp-softworks.github.io/brand/${folder}/${p.slug}.webp" alt="${p.name} ${alt}" width="100">`];
    const images = p.iconPath !== null ? [image('icons', 'icon')] : p.posterPath !== null ? [image('shelf', 'box')] : [];
    assert.deepEqual([...row.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)].map(([, href, content]) => [href, content]), [
      ...images,
      [p.repo, p.name],
      [`https://zurp-softworks.github.io/${p.slug}/`, '<img src="https://img.shields.io/badge/-Website-181717" alt="Product page on the website">'],
    ], `${p.slug}: the links of its row`);
    if (images.length === 0) assert.ok(row.includes('<td width="112"></td>'), `${p.slug}: neither image nor link in the cell of the image`);
  }
  // The org README lives in another repository: its posters keep their absolute URLs (ticket #83) —
  // none for a product without a poster, whose URL the site does not serve.
  assert.deepEqual(products.filter((p) => p.posterPath === null).map((p) => p.slug), ['berserker'], 'Berserker, without a poster in the built catalog');
  // The thumbnail is the icon of a product that has one, Starminator's here, else the image the home page shows: each its own
  // address, the second served for a product with a poster.
  assert.deepEqual(products.filter((p) => p.iconPath !== null).map((p) => p.slug), ['starminator'], 'Starminator, with an icon in the built catalog');
  for (const p of products) {
    assert.equal(org.includes(`/brand/icons/${p.slug}.webp`), p.iconPath !== null, `${p.slug}: its icon in the organisation README, only when it has one`);
    assert.equal(org.includes(`/brand/shelf/${p.slug}.webp`), p.iconPath === null && p.posterPath !== null, `${p.slug}: its poster in the organisation README, only without an icon`);
  }
  assert.ok(!org.includes('/brand/posters/'), 'no other');
});

// 8 -------------------------------------------------------------------------------------------------
test('8. the offline build publishes every product of the simulator — the eight of the organisation, Cyclops and Wraith included, Gremlin, the library of the sheet data, Mirage, the library of the test data, Chimera, the library of the long words, Wyvern, the sheet without the organisation\'s fields, Golem and Sphinx, a status and a section out of the vocabulary, Starminator, the one of the first release of the site — each with its repository as « Source » link', async () => {
  const orgUrl = siteContent(ROOT).org.url.replace(/\/+$/, '');
  const { products, skipped } = await built(tempRoot());
  assert.deepEqual(skipped, [], 'no sheet of the simulator is skipped');
  const repos = readdirSync(join(SIM, 'repos'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.deepEqual(products.map((p) => p.slug).sort(), repos.map((r) => r.toLowerCase()).sort(), 'one product per repository of the simulator');
  assert.equal(products.length, 15);
  for (const slug of ['cyclops', 'wraith', 'gremlin', 'mirage', 'chimera', 'wyvern', 'golem', 'sphinx', 'starminator']) assert.ok(products.some((p) => p.slug === slug), `${slug} is published`);
  for (const p of products) assert.equal(p.repo, `${orgUrl}/${p.slug}`, `${p.slug}: its « Source » link is its repository`);
});

// 9 -------------------------------------------------------------------------------------------------
test('9. the signature image of the README footer is drawn from content/site.yml — `signature` (name, affiliation) and `header.subtitle`: change one, the image changes; an opaque PNG, 800 × 118 px', async () => {
  const image = (root) => signaturePng(signatureTexts(siteContent(root)));
  /** A temporary root whose content/site.yml has `from` replaced by `to`. */
  const editedSite = (from, to) => {
    const root = tempRoot();
    const file = join(root, 'content', 'site.yml');
    const yml = readFileSync(file, 'utf8');
    assert.ok(yml.includes(from), `site.yml holds ${from}`);
    writeFileSync(file, yml.replace(from, to));
    return root;
  };
  const site = siteContent(ROOT);
  assert.deepEqual(signatureTexts(site), { signature: 'zUrp SoftWorks — a zUrp Industries company.', subtitle: 'Our pain. Your gain.' });
  const original = await image(ROOT);
  assert.ok(original.equals(await image(tempRoot())), 'the same texts draw the same bytes');
  const meta = await sharp(original).metadata();
  assert.equal(meta.format, 'png');
  assert.deepEqual([meta.width, meta.height], [800, 118]);
  assert.deepEqual([SIGNATURE_WIDTH, SIGNATURE_HEIGHT], [800, 118]);
  // Opaque: its own ground carries the contrast on GitHub's light and dark backgrounds.
  assert.equal(meta.hasAlpha, false, 'no transparency');
  for (const [from, to] of [
    ['affiliation: a zUrp Industries company', 'affiliation: a zUrp Holdings company'],
    ['name: zUrp SoftWorks', 'name: zUrp Optics'],
    ['subtitle: Our pain. Your gain.', 'subtitle: Our pain. Your loss.'],
  ]) {
    assert.ok(!original.equals(await image(editedSite(from, to))), `${to}: the image changes`);
  }
});

// 10 ------------------------------------------------------------------------------------------------
// The organisation README (zUrp-SoftWorks/.github → profile/README.md) but its list of projects,
// written here by hand. The engine regenerates it at each deployment: everything but that list must
// come out as written here. Its header's image is the zUrp SoftWorks plate served by the site, its alt
// text the site's name.
const ORG_README = `<div align="center">

<img src="https://zurp-softworks.github.io/brand/zurp-plate.webp" alt="zUrp SoftWorks" width="400">

# zUrp SoftWorks

*Our pain. Your gain.*

![status](https://img.shields.io/badge/status-work_in_progress-orange)
![license](https://img.shields.io/badge/license-GPL--3.0-blue)

[**🌐 zurp-softworks.github.io**](https://zurp-softworks.github.io)

</div>

---

## 👋 Hi here

Rewritten from scratch. Again.

## 🚀 Projects

### Work in Progress ⚠ NOT YET VALIDATED ⚠

- *the list of the projects*

### Released ✅

*Soon ©️*

---

<div align="center">

*zUrp SoftWorks — a zUrp Industries company.*

</div>
`;

test('10. the organisation README comes out as written here, but for the list of projects (from the catalog) and the generation comment: the plate and the two badges of its header, the pitch, the signature', async () => {
  const root = tempRoot();
  const { snapshotFile, products } = await built(root);
  const out = join(root, 'kit');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--catalog', snapshotFile, '--out', out], { stdio: 'pipe' });
  const generated = readFileSync(join(out, 'profile', 'README.md'), 'utf8');
  // The one line of its own: the generation comment, first.
  const [comment, ...rest] = generated.split('\n');
  assert.match(comment, /^<!-- zUrp-SoftWorks\/\.github → profile\/README\.md — generated by zurp-o-matic\/readme-kit\.mjs .* -->$/);
  const body = rest.join('\n');
  // Header, image, badges, « Hi here »: identical up to the projects.
  const projects = '## 🚀 Projects\n\n';
  const head = ORG_README.slice(0, ORG_README.indexOf(projects) + projects.length);
  assert.equal(body.slice(0, head.length), head, 'header, image, two badges and « Hi here » as written');
  // The header's image is the plate the site serves, named by the site's name; the old image is gone.
  const images = [...body.slice(0, head.length).matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(images, ['<img src="https://zurp-softworks.github.io/brand/zurp-plate.webp" alt="zUrp SoftWorks" width="400">'], 'one image in the header: the plate');
  assert.doesNotMatch(generated, /DIY hell|1MB_of_bash/i, 'nothing left of the README this one was copied from');
  // The WiP title, with the qualifier of the architect's decision.
  assert.ok(body.startsWith(`${head}### Work in Progress ⚠ NOT YET VALIDATED ⚠\n\n`), 'the WiP title');
  // The released part and the footer: identical (the simulator holds no released product).
  assert.ok(!products.some((p) => p.status === 'released'), 'no released product in the simulator');
  const tail = ORG_README.slice(ORG_README.indexOf('### Released ✅'));
  assert.ok(body.endsWith(tail), 'Released, « Soon », the signature and the footer as written');
  // Between the two: only the list of projects, from the catalog — one entry per product.
  const list = body.slice(head.length, body.length - tail.length);
  for (const p of products) assert.ok(list.includes(`>${p.name}</a>`), `${p.name} listed`);
});

// The optional data of a sheet: its measurements, its file status, its install command — opaque for
// the engine (zurp-o-matic.yml), judged by the site's interpretation (src/lib/sheet-data.mjs through
// src/lib/interpretation.mjs). A wrong one never skips the product: it is left out, and reported.
const DATA = `measurements:
  conditions:
    machine: Bench box
    runs: 7
    statistic: median
    date: 2026-11-20
    commit: 'abcdef1'
  results:
    - quantity: Decode
      value: 400
      unit: µs
      protocol: BENCHMARKS.md#decode
      reference: { name: Upstream, value: 1000, better: lower }
    - quantity: Size
      value: 12
      unit: KB
      protocol: https://example.org/size
fileStatus:
  - { state: done, text: Parser. }
installCommand: pio pkg install gizmo
`;
const NEW_KEYS = ['measurements', 'fileStatus', 'installCommand'];
/**
 * The keys of a product without the sheet data, as the pages read it: the engine's product (its base
 * and the organisation's fields, zurp-o-matic/catalog/schema.mjs) and what the site's interpretation
 * adds (`hardwareLicense`, `install`); `basedOn` only when its sheet has one.
 */
const KEYS_BEFORE = ['slug', 'origin', 'name', 'section', 'status', 'tagline', 'slogan', 'category', 'description', 'posterAlt', 'accent', 'repo', 'release', 'license', 'artifacts', 'repoFiles', 'manual', 'posterPath', 'posterFile', 'readmeImagePath', 'iconPath', 'iconFile', 'hardwareLicense', 'install'];
/** A sheet carrying `results` (YAML items) under valid conditions. */
const withResults = (results) => `${VALID_SHEET}measurements:
  conditions: { machine: m, runs: 1, statistic: median, date: 2026-11-20, commit: 'abcdef1' }
  results:
${results}`;
/** A product's problems of sheet data, flattened. */
const dataProblems = (r, repo) => r.sheetDataProblems.filter((d) => d.repo === repo).flatMap((d) => d.problems);

// 11 ------------------------------------------------------------------------------------------------
test('11. a sheet without measurements, file status or install command stays valid and reads as before; the three data change nothing else of the product; every product of the simulator without the fields of a demonstration is published as before', async () => {
  const read = await readSim(makeSim({ plain: gizmo(), full: gizmo(VALID_SHEET + DATA) }));
  assert.deepEqual(read.skipped, [], 'neither sheet is skipped: the three fields are allowed');
  assert.deepEqual(read.sheetDataProblems, []);
  const by = Object.fromEntries(read.products.map((p) => [p.slug, p]));
  assert.deepEqual(NEW_KEYS.map((k) => by.plain[k]), [null, null, null], 'none declared: none published');
  const rest = ({ slug, origin, repo, posterFile, measurements, fileStatus, installCommand, ...others }) => others;
  assert.deepEqual(rest(by.full), rest(by.plain), 'the data change no other key of the product');

  const { products } = await built(tempRoot());
  // Basilisk writes its three data by language (ticket #57).
  const old = products.filter((p) => !['gremlin', 'mirage', 'chimera', 'wyvern', 'golem', 'sphinx', 'basilisk', 'starminator'].includes(p.slug));
  assert.equal(old.length, 7);
  for (const p of old) {
    const expected = [...KEYS_BEFORE, ...('basedOn' in p ? ['basedOn'] : []), ...NEW_KEYS].sort();
    assert.deepEqual(Object.keys(p).sort(), expected, `${p.slug}: the keys of before, and the three new ones`);
    assert.deepEqual(NEW_KEYS.map((k) => p[k]), [null, null, null], `${p.slug}: no sheet data`);
  }
});

// 12 ------------------------------------------------------------------------------------------------
test('12. a sheet carrying the three, valid, gets them in the built catalog and through the schema the pages read them with — Gremlin, the library of the simulator, exercises every case', async () => {
  const { products, sheetDataProblems } = await built(tempRoot());
  const g = products.find((p) => p.slug === 'gremlin');
  assert.ok(g, 'Gremlin is published');
  assert.equal(g.section, 'software');
  assert.notEqual(g.status, 'released', 'the organisation README expects no released product (test 10)');
  const repo = `${siteContent(ROOT).org.url.replace(/\/+$/, '')}/gremlin`;
  assert.equal(g.measurements.illustrative, false, 'its sheet does not say: measurements, not test data');
  assert.deepEqual(g.measurements.conditions, { machine: 'ESP32-S3 at 240 MHz, ESP-IDF 5.3', runs: 50, statistic: 'median', date: '2026-11-20', commit: '3f9c2e1' });
  const rows = g.measurements.results;
  assert.deepEqual(rows.map((r) => r.quantity), ['Decode time, 1 KB document', 'Throughput, streamed document', 'Flash footprint', 'Peak RAM, 1 KB document'], 'the measurement without a protocol is not published');
  assert.deepEqual(rows[0], {
    quantity: 'Decode time, 1 KB document',
    value: 412,
    unit: 'µs',
    protocol: { ref: 'BENCHMARKS.md#decode', url: `${repo}/blob/HEAD/BENCHMARKS.md#decode` },
    comparison: { name: 'ArduinoJson 7', value: 1030, better: 'lower', factor: 2.5, winner: 'product' },
  });
  assert.deepEqual([rows[1].comparison.better, rows[1].comparison.factor, rows[1].comparison.winner], ['higher', 2, 'product'], 'higher is better, the product wins');
  assert.deepEqual([rows[2].comparison.better, rows[2].comparison.winner], ['lower', 'reference'], 'the reference wins');
  assert.ok(Math.abs(rows[2].comparison.factor - 1.44898) < 1e-5, `14.2 KB against 9.8 KB: ${rows[2].comparison.factor}`);
  assert.equal(rows[2].protocol.url, `${repo}/blob/HEAD/7_Docs/footprint.md`);
  assert.equal(rows[3].comparison, null, 'no comparison: neither factor nor winner');
  assert.equal(rows[3].protocol.url, 'https://github.com/zUrp-Embedded/gremlin/blob/main/BENCHMARKS.md#ram', 'an https:// protocol is kept as is');
  assert.deepEqual(g.fileStatus.map((e) => e.state), ['done', 'in-progress', 'not-started', 'out-of-scope'], 'the four states of the file');
  assert.ok(g.fileStatus.every((e) => e.text.length > 0));
  assert.equal(g.installCommand, 'pio pkg install --library "zurp-embedded/gremlin"');
  assert.deepEqual(sheetDataProblems.map((r) => r.repo), ['gremlin'], 'only Gremlin has a datum left out: its measurement without a protocol');

  // zod drops in silence every key it does not declare: what the schema returns is all the page gets.
  const data = Object.fromEntries(NEW_KEYS.map((k) => [k, g[k]]));
  assert.deepEqual(z.object(sheetDataSchema(z)).parse(data), data, 'every key of the three data passes the schema');
  for (const p of products) assert.doesNotThrow(() => z.object(sheetDataSchema(z)).parse(Object.fromEntries(NEW_KEYS.map((k) => [k, p[k]]))), p.slug);
  // The collection of the engine carries them as written (opaque): the pages read them once the site
  // has judged them, through this schema (src/lib/interpretation.mjs, withInterpretation — what
  // src/data/catalog.ts and scripts/check-dist.mjs call).
  assert.deepEqual(['measurements', 'fileStatus', 'installCommand'].map((k) => CONFIG.sheetFields[k]?.type), ['opaque', 'opaque', 'opaque'], 'the engine passes the three on as written');
  assert.deepEqual(pageSheetData(g, 'gremlin'), data, 'what the pages read: the three data, through the schema');
  const off = { ...data, measurements: { ...data.measurements, illustrative: undefined } };
  assert.throws(() => pageSheetData(off, 'gremlin'), /gremlin: .*measurements\.illustrative/, 'a datum off the schema fails, naming the product and the key');
  const interpretation = readFileSync(join(ROOT, 'src', 'lib', 'interpretation.mjs'), 'utf8');
  const withInterpretationCode = interpretation.slice(interpretation.indexOf('export function withInterpretation('), interpretation.indexOf('export function pageSheetData('));
  assert.match(withInterpretationCode, /\.\.\.pageSheetData\(fields, product\.slug\)/, 'withInterpretation gives the pages the three data through the schema');
  for (const file of ['src/data/catalog.ts', 'scripts/check-dist.mjs']) assert.match(readFileSync(join(ROOT, file), 'utf8'), /withInterpretation\(product|withInterpretation\(p,/, `${file} reads the catalog through withInterpretation`);
});

// 13 ------------------------------------------------------------------------------------------------
test('13. no protocol, no line: a measurement without one is left out, the catalog report names it with its repository — through the real chain (readAndSnapshot, loadBuiltCatalog, catalogReport); the product and its other measurements are published', async () => {
  const root = tempRoot();
  const catalog = await built(root);
  const g = catalog.products.find((p) => p.slug === 'gremlin');
  assert.equal(g.measurements.results.length, 4);
  assert.ok(!g.measurements.results.some((r) => r.quantity.startsWith('Encode time')), 'absent from the built catalog');
  // The report of the engine (E12: it no longer sums up the data of each product): what the site's
  // interpretation left out is a part left out by the organisation, its message the site's, the
  // repository named — and Gremlin is published, with that part left out.
  const report = catalogReport(catalog.built);
  const left = report.warnings.filter((w) => w.startsWith('left out by the organisation (product published) — ') && w.includes(`(${SHEET})`));
  assert.deepEqual(left, ['left out by the organisation (product published) — repository gremlin (9_Assets/zurp.yml): field `measurements`, result 5 ("Encode time, 1 KB document"): `protocol`: missing — no protocol, no line — not published']);
  assert.deepEqual(
    // Golem and Sphinx aside, their sheet out of the vocabulary on purpose (test 19).
    catalog.problems.filter((p) => p.file === SHEET && !['golem', 'sphinx'].includes(p.repo)).map((p) => [p.kind, p.repo, p.field]),
    [['poster-left-out', 'berserker', 'poster'], ['org-left-out', 'gremlin', 'measurements'], ['sheet-field-missing', 'wyvern', 'tagline'], ['sheet-field-missing', 'wyvern', 'category']],
    'one part of a sheet left out by the organisation, of Gremlin, its field named — beside Berserker, the simulator\'s product without a poster, and Wyvern, whose sheet writes neither of the two fields the organisation expects (test 20)',
  );
  assert.match(report.lines[0], / 15 product\(s\) published, 0 skipped, .* 1 part\(s\) left out /, 'every product published, one part left out');
  assert.match(report.lines.find((l) => l.startsWith('  gremlin ')), /a part LEFT OUT \(problems below\)$/);
  assert.match(report.markdown, /### Parts left out by the organisation \(the product is published\)\n\n- repository gremlin \(9_Assets\/zurp\.yml\): field `measurements`, result 5 \("Encode time, 1 KB document"\): `protocol`: missing/);

  const sim = makeSim({ alpha: gizmo(withResults(`    - { quantity: With, value: 1, unit: s, protocol: P.md }
    - { quantity: Without, value: 2, unit: s }
    - { quantity: Empty, value: 3, unit: s, protocol: '' }
`)) });
  const r = await readSim(sim);
  assert.deepEqual(r.products.map((p) => p.slug), ['alpha'], 'the product is published');
  assert.deepEqual(r.products[0].measurements.results.map((m) => m.quantity), ['With']);
  assert.deepEqual(dataProblems(r, 'alpha').map((p) => p.match(/^repository alpha .*result \d \("(\w+)"\): `protocol`: missing/)?.[1]), ['Without', 'Empty']);
});

// 14 ------------------------------------------------------------------------------------------------
test('14. a malformed measurement (value not a number, incomplete comparison, protocol out of form, unknown field) or file status entry (state outside the four) is left out and reported; wrong conditions leave out the whole set; the product is always published', async () => {
  const sheet = withResults(`    - { quantity: Good, value: 1, unit: s, protocol: P.md }
    - { quantity: Text, value: fast, unit: s, protocol: P.md }
    - { quantity: NoBetter, value: 1, unit: s, protocol: P.md, reference: { name: R, value: 2 } }
    - { quantity: NoValue, value: 1, unit: s, protocol: P.md, reference: { name: R, better: lower } }
    - { quantity: NoName, value: 1, unit: s, protocol: P.md, reference: { value: 2, better: lower } }
    - { quantity: Sideways, value: 1, unit: s, protocol: P.md, reference: { name: R, value: 2, better: sideways } }
    - { quantity: Absolute, value: 1, unit: s, protocol: /P.md }
    - { quantity: Parent, value: 1, unit: s, protocol: ../P.md }
    - { quantity: Http, value: 1, unit: s, protocol: 'http://example.org/p' }
    - { quantity: Script, value: 1, unit: s, protocol: 'javascript:alert(1)' }
    - { quantity: Typo, value: 1, unit: s, protocol: P.md, unti: s }
    - { quantity: Zero, value: 0, unit: s, protocol: P.md, reference: { name: R, value: 2, better: lower } }
fileStatus:
  - { state: done, text: Kept. }
  - { state: wip, text: Not a state. }
  - { state: done }
installCommand: [not, a, text]
`);
  const r = await readSim(makeSim({ alpha: gizmo(sheet) }));
  assert.deepEqual(r.products.map((p) => p.slug), ['alpha'], 'the product is published');
  assert.deepEqual(r.skipped, []);
  const p = r.products[0];
  assert.deepEqual(p.measurements.results.map((m) => m.quantity), ['Good']);
  assert.deepEqual(p.fileStatus, [{ state: 'done', text: 'Kept.' }]);
  assert.equal(p.installCommand, null);
  const problems = dataProblems(r, 'alpha');
  const about = (label) => problems.filter((x) => x.includes(`("${label}")`));
  for (const [label, why] of [
    ['Text', /`value`: "fast" is not a number/],
    ['NoBetter', /`reference\.better`: \(missing\) is not one of: lower, higher/],
    ['NoValue', /`reference\.value`: \(missing\) is not a number/],
    ['NoName', /`reference\.name`: missing/],
    ['Sideways', /`reference\.better`: "sideways"/],
    ['Absolute', /`protocol`: "\/P\.md" must be a path inside the repository/],
    ['Parent', /`protocol`: "\.\.\/P\.md" must be a path inside the repository/],
    ['Http', /`protocol`: "http:\/\/example\.org\/p" is not an https:\/\/ URL/],
    ['Script', /`protocol`: "javascript:alert\(1\)" is not an https:\/\/ URL/],
    ['Typo', /`unti`: unknown field/],
    ['Zero', /a comparison needs two values > 0/],
  ]) {
    assert.equal(about(label).length, 1, `${label}: one problem reported`);
    assert.match(about(label)[0], new RegExp(`^repository alpha \\(9_Assets/zurp\\.yml\\): field \`measurements\`, result \\d+ .*${why.source}.* — not published$`), label);
  }
  assert.ok(problems.some((x) => /^repository alpha .*field `fileStatus`, entry 2: `state`: "wip" is not one of: done, in-progress, not-started, out-of-scope — not published$/.test(x)));
  assert.ok(problems.some((x) => /field `fileStatus`, entry 3: `text`: must be a non-empty text/.test(x)));
  assert.ok(problems.some((x) => /field `installCommand`: must be a non-empty text — not published$/.test(x)));
  assert.equal(problems.length, 14, problems.join('\n'));

  // Conditions: all five, of their form — or no measurement is published.
  const conditions = (c) => `${VALID_SHEET}measurements:\n  conditions: ${c}\n  results:\n    - { quantity: Q, value: 1, unit: s, protocol: P.md }\n`;
  const bad = {
    noMachine: conditions(`{ runs: 1, statistic: median, date: 2026-11-20, commit: 'abcdef1' }`),
    zeroRuns: conditions(`{ machine: m, runs: 0, statistic: median, date: 2026-11-20, commit: 'abcdef1' }`),
    badDate: conditions(`{ machine: m, runs: 1, statistic: median, date: 'yesterday', commit: 'abcdef1' }`),
    badCommit: conditions(`{ machine: m, runs: 1, statistic: median, date: 2026-11-20, commit: 1234567 }`),
    noConditions: `${VALID_SHEET}measurements:\n  results:\n    - { quantity: Q, value: 1, unit: s, protocol: P.md }\n`,
    good: conditions(`{ machine: m, runs: 1, statistic: median, date: '2026-11-20', commit: 'abcdef1' }`),
  };
  const c = await readSim(makeSim(Object.fromEntries(Object.entries(bad).map(([k, v]) => [k.toLowerCase(), gizmo(v)]))));
  assert.deepEqual(c.products.map((p) => p.slug).sort(), Object.keys(bad).map((k) => k.toLowerCase()).sort(), 'every product is published');
  for (const p of c.products) {
    if (p.slug === 'good') assert.equal(p.measurements.conditions.date, '2026-11-20', 'a quoted date is read as a date');
    else {
      assert.equal(p.measurements, null, `${p.slug}: no measurement without its conditions`);
      assert.match(dataProblems(c, p.slug).join('\n'), new RegExp(`^repository ${p.slug} .*field \`measurements\`: .*conditions.* — no measurement published$`), p.slug);
    }
  }
});

// 15 ------------------------------------------------------------------------------------------------
test('15. the gap is deduced, never declared: a factor ≥ 1 and the side that wins, right whichever way wins and when the reference wins; none without a comparison; a declared gap is refused', async () => {
  // The four ways, in figures written by hand (factor = the larger value over the smaller).
  assert.deepEqual(deducedGap(400, 1000, 'lower'), { factor: 2.5, winner: 'product' });
  assert.deepEqual(deducedGap(1000, 400, 'higher'), { factor: 2.5, winner: 'product' });
  assert.deepEqual(deducedGap(1000, 400, 'lower'), { factor: 2.5, winner: 'reference' });
  assert.deepEqual(deducedGap(400, 1000, 'higher'), { factor: 2.5, winner: 'reference' });
  assert.deepEqual(deducedGap(7, 7, 'lower'), { factor: 1, winner: 'tie' });

  const sheet = withResults(`    - { quantity: LowWins, value: 400, unit: s, protocol: P.md, reference: { name: R, value: 1000, better: lower } }
    - { quantity: HighWins, value: 30, unit: s, protocol: P.md, reference: { name: R, value: 10, better: higher } }
    - { quantity: RefWins, value: 10, unit: s, protocol: P.md, reference: { name: R, value: 40, better: higher } }
    - { quantity: Alone, value: 5, unit: s, protocol: P.md }
    - { quantity: Declared, value: 400, unit: s, protocol: P.md, factor: 9, reference: { name: R, value: 1000, better: lower } }
    - { quantity: DeclaredInRef, value: 400, unit: s, protocol: P.md, reference: { name: R, value: 1000, better: lower, winner: reference } }
`);
  const r = await readSim(makeSim({ alpha: gizmo(sheet), bravo: gizmo(`${VALID_SHEET}factor: 2\n`) }));
  const p = r.products.find((x) => x.slug === 'alpha');
  const by = Object.fromEntries(p.measurements.results.map((m) => [m.quantity, m.comparison]));
  assert.deepEqual(Object.keys(by), ['LowWins', 'HighWins', 'RefWins', 'Alone'], 'a measurement that declares its gap is not published');
  assert.deepEqual([by.LowWins.factor, by.LowWins.winner], [2.5, 'product']);
  assert.deepEqual([by.HighWins.factor, by.HighWins.winner], [3, 'product']);
  assert.deepEqual([by.RefWins.factor, by.RefWins.winner], [4, 'reference']);
  for (const m of Object.values(by).filter(Boolean)) assert.ok(m.factor >= 1);
  assert.equal(by.Alone, null, 'no comparison: neither factor nor winner');
  const problems = dataProblems(r, 'alpha');
  assert.match(problems.find((x) => x.includes('("Declared")')), /`factor`: not allowed \(the factor is deduced from the two values\) — not published$/);
  assert.match(problems.find((x) => x.includes('("DeclaredInRef")')), /`reference`: `winner`: not allowed \(the side that wins is deduced/);
  assert.equal(problems.length, 2);
  // At the root of the sheet, a gap is a field the sheet does not know: ignored by the engine, the
  // product published without it, and said (the engine's doctrine « blocking by danger only »).
  assert.deepEqual(r.skipped, []);
  assert.ok(!('factor' in r.products.find((x) => x.slug === 'bravo')), 'never published');
  assert.deepEqual(kindByRepo(r.problems, 'sheet-field-ignored'), [{ repo: 'bravo', problems: [`repository bravo (${SHEET}): field \`factor\`: unknown field — ignored, the product is published without it`] }]);
});

// 16 ------------------------------------------------------------------------------------------------
test('16. test data (ticket #19): `measurements.illustrative` is an optional boolean, false when absent; anything else leaves out the whole set, named in the catalog report, the product published — Mirage, the library of the simulator, declares it', async () => {
  const set = (line) => `${VALID_SHEET}measurements:
${line}  conditions: { machine: m, runs: 1, statistic: median, date: 2026-11-20, commit: 'abcdef1' }
  results:
    - { quantity: Q, value: 1, unit: s, protocol: P.md, reference: { name: R, value: 2, better: lower } }
`;
  const sheets = {
    yes: set('  illustrative: true\n'),
    no: set('  illustrative: false\n'),
    absent: set(''),
    text: set("  illustrative: 'yes'\n"),
    yaml11: set('  illustrative: yes\n'),
    number: set('  illustrative: 1\n'),
    empty: set('  illustrative:\n'),
  };
  const r = await readSim(makeSim(Object.fromEntries(Object.entries(sheets).map(([k, v]) => [k, gizmo(v)]))));
  assert.deepEqual(r.skipped, [], 'the field is allowed');
  assert.deepEqual(r.products.map((p) => p.slug).sort(), Object.keys(sheets).sort(), 'every product is published');
  const by = Object.fromEntries(r.products.map((p) => [p.slug, p]));
  assert.equal(by.yes.measurements.illustrative, true);
  assert.equal(by.no.measurements.illustrative, false);
  assert.equal(by.absent.measurements.illustrative, false, 'absent: false');
  // Apart from the field, the three sets read the same: the gap deduced, the conditions, the results
  // (each protocol linked in its own repository, the one difference of the three products).
  const rest = (slug) => {
    const { illustrative, ...others } = by[slug].measurements;
    return JSON.parse(JSON.stringify(others).replaceAll(`/zUrp-SoftWorks/${slug}/`, '/zUrp-SoftWorks/<repo>/'));
  };
  assert.match(by.yes.measurements.results[0].protocol.url, /\/zUrp-SoftWorks\/yes\/blob\/HEAD\/P\.md$/);
  assert.deepEqual(rest('yes'), rest('absent'));
  assert.deepEqual(rest('no'), rest('absent'));
  assert.deepEqual(by.yes.measurements.results[0].comparison, { name: 'R', value: 2, better: 'lower', factor: 2, winner: 'product' }, 'test data keep their deduced gap');
  for (const slug of ['yes', 'no', 'absent']) assert.deepEqual(dataProblems(r, slug), [], slug);
  for (const [slug, shown] of [['text', '"yes"'], ['yaml11', '"yes"'], ['number', '1'], ['empty', 'null']]) {
    assert.equal(by[slug].measurements, null, `${slug}: never published, not as test data nor as measurements`);
    assert.deepEqual(dataProblems(r, slug), [`repository ${slug} (9_Assets/zurp.yml): field \`measurements\`: \`illustrative\`: ${shown} is not true or false — no measurement published`], slug);
  }
  // Through the schema of the content collection: zod would drop an undeclared key in silence.
  const data = (p) => ({ measurements: p.measurements, fileStatus: p.fileStatus, installCommand: p.installCommand });
  assert.equal(z.object(sheetDataSchema(z)).parse(data(by.yes)).measurements.illustrative, true);
  assert.throws(() => z.object(sheetDataSchema(z)).parse({ ...data(by.yes), measurements: { ...by.yes.measurements, illustrative: undefined } }), /illustrative/, 'a published set always says');

  // The simulator: Mirage declares it, Gremlin does not; the report names the bad value with its repository.
  const catalog = await built(tempRoot());
  const mirage = catalog.products.find((p) => p.slug === 'mirage');
  assert.equal(mirage.measurements.illustrative, true);
  assert.deepEqual(mirage.measurements.results.map((m) => m.comparison && [m.comparison.name, m.comparison.winner]), [['Lorem Stack 1.0', 'product'], ['Ipsum Coadd 2.3', 'reference'], null]);
  assert.equal(catalog.products.find((p) => p.slug === 'gremlin').measurements.illustrative, false);
  const bad = await built(tempRoot((sim) => {
    const file = join(sim, 'repos', 'mirage', '9_Assets', 'zurp.yml');
    writeFileSync(file, readFileSync(file, 'utf8').replace('  illustrative: true', '  illustrative: "true"'));
  }));
  assert.equal(bad.products.find((p) => p.slug === 'mirage').measurements, null);
  assert.ok(catalogReport(bad.built).warnings.includes('left out by the organisation (product published) — repository mirage (9_Assets/zurp.yml): field `measurements`: `illustrative`: "true" is not true or false — no measurement published'));
});

// 17 ------------------------------------------------------------------------------------------------
test('17. MET-03: a zero or negative value, a reference at zero, a value that is not a finite number publish no comparison and no division; a measurement without a reference publishes no verdict', async () => {
  const sheet = withResults(`    - { quantity: Good, value: 3, unit: s, protocol: P.md, reference: { name: R, value: 6, better: lower } }
    - { quantity: ZeroValue, value: 0, unit: s, protocol: P.md, reference: { name: R, value: 2, better: lower } }
    - { quantity: ZeroRef, value: 2, unit: s, protocol: P.md, reference: { name: R, value: 0, better: higher } }
    - { quantity: Negative, value: 2, unit: s, protocol: P.md, reference: { name: R, value: -4, better: lower } }
    - { quantity: InfValue, value: .inf, unit: s, protocol: P.md }
    - { quantity: NanRef, value: 2, unit: s, protocol: P.md, reference: { name: R, value: .nan, better: lower } }
    - { quantity: TextRef, value: 2, unit: s, protocol: P.md, reference: { name: R, value: '4', better: lower } }
    - { quantity: NoRef, value: 0, unit: s, protocol: P.md }
`);
  const r = await readSim(makeSim({ alpha: gizmo(sheet) }));
  const p = r.products[0];
  assert.deepEqual(p.measurements.results.map((m) => m.quantity), ['Good', 'NoRef'], 'only the measurements that can be read are published');
  assert.deepEqual(p.measurements.results[0].comparison, { name: 'R', value: 6, better: 'lower', factor: 2, winner: 'product' });
  assert.equal(p.measurements.results[1].comparison, null, 'no reference: a value alone, no verdict');
  assert.equal(p.measurements.results[1].value, 0, 'a value of zero alone is shown as a value, never as a gain or a loss');
  for (const m of p.measurements.results) if (m.comparison) assert.ok(Number.isFinite(m.comparison.factor) && m.comparison.factor >= 1);
  const problems = dataProblems(r, 'alpha');
  const about = (label) => problems.filter((x) => x.includes(`("${label}")`));
  for (const [label, why] of [
    ['ZeroValue', /a comparison needs two values > 0 \(the factor is a ratio\), not 0 and 2/],
    ['ZeroRef', /a comparison needs two values > 0 \(the factor is a ratio\), not 2 and 0/],
    ['Negative', /a comparison needs two values > 0 \(the factor is a ratio\), not 2 and -4/],
    // An unquoted `.inf` or `.nan` is the text written (the engine reads a sheet without YAML's
    // numbers that are not finite): named as written, left out like any text where a number is due.
    ['InfValue', /`value`: "\.inf" is not a number/],
    ['NanRef', /`reference\.value`: "\.nan" is not a number/],
    ['TextRef', /`reference\.value`: "4" is not a number/],
  ]) {
    assert.equal(about(label).length, 1, `${label}: one problem reported\n${problems.join('\n')}`);
    assert.match(about(label)[0], why, label);
    assert.match(about(label)[0], / — not published$/, label);
  }
  assert.equal(problems.length, 6, problems.join('\n'));
});

// 18 ------------------------------------------------------------------------------------------------
test('18. Mustache is pinned to the exact version of the lockfile: the guard of the README kit leans on its internals (zurp-o-matic/readme-kit.mjs: Context.lookup, Writer.renderPartial)', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  const locked = lock.packages['node_modules/mustache'].version;
  assert.match(locked, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.dependencies.mustache, locked, 'package.json: an exact version, the lockfile’s — no range');
  assert.equal(lock.packages[''].dependencies.mustache, locked, 'package-lock.json: the root’s declaration, the same');
  assert.equal(JSON.parse(readFileSync(join(ROOT, 'node_modules', 'mustache', 'package.json'), 'utf8')).version, locked, 'the version installed by npm ci');
});

// 19 ------------------------------------------------------------------------------------------------
test('19. a section and a status out of the vocabulary are published as written, each said by a notice `sheet-off-vocabulary` of the catalog report, no product skipped (zurp-o-matic 19ef48c; the simulator\'s Sphinx and Golem); zurp-o-matic.yml declares no fallback and no requirement of a nature — through the real chain', async () => {
  const raw = readFileSync(join(ROOT, 'zurp-o-matic.yml'), 'utf8');
  assert.doesNotMatch(raw, /^\s*(fallbackSection|fallbackStatus|natures)\s*:/m, 'zurp-o-matic.yml: neither `fallbackSection`, `fallbackStatus` nor a section `natures`');
  assert.deepEqual(Object.keys(CONFIG.vocabulary), ['sections', 'statuses', 'manualTabs']);
  assert.equal(CONFIG.strict, false, 'the strict mode stays off');
  for (const [repo, field, value] of [['sphinx', 'section', 'observatories'], ['golem', 'status', 'retired']]) {
    const sheet = readFileSync(join(SIM, 'repos', repo, '9_Assets', 'zurp.yml'), 'utf8');
    assert.match(sheet, new RegExp(`^${field}: ${value}\\b`, 'm'), `${repo} writes \`${field}: ${value}\``);
    assert.ok(!CONFIG.vocabulary[`${field === 'section' ? 'sections' : 'statuses'}`].includes(value), `${value}: out of the vocabulary`);
  }

  const catalog = await built(tempRoot());
  const by = Object.fromEntries(catalog.products.map((p) => [p.slug, p]));
  assert.deepEqual([by.sphinx?.section, by.golem?.status], ['observatories', 'retired'], `each published, its value as written\n${catalog.problems.map((p) => p.message).join('\n')}`);
  assert.deepEqual(catalog.skipped, [], 'no product skipped');
  assert.deepEqual(catalog.problems.filter((p) => p.kind === 'product-skipped'), []);
  assert.deepEqual(
    catalog.problems.filter((p) => p.kind === 'sheet-off-vocabulary').map((p) => [p.repo, p.field]).sort(),
    [['golem', 'status'], ['sphinx', 'section']],
    'one notice each, its field named',
  );
  // The catalog's order: the known sections in their order, then Sphinx's.
  assert.deepEqual([...new Set(catalog.products.map((p) => p.section))], [...CONFIG.vocabulary.sections.filter((id) => catalog.products.some((p) => p.section === id)), 'observatories']);
  assert.deepEqual(catalog.sections.map((s) => s.id), [...CONFIG.vocabulary.sections, 'observatories'], 'the sections of the built catalog: the vocabulary\'s, then the one out of it');
  const report = catalogReport(catalog.built);
  const off = report.warnings.filter((w) => w.startsWith('section or status out of the vocabulary (product published as written) — '));
  assert.equal(off.length, 2, report.warnings.join('\n'));
  assert.ok(off.some((w) => /repository golem \(9_Assets\/zurp\.yml\): field `status`: "retired" is not a status of the vocabulary/.test(w)), off.join('\n'));
  assert.ok(off.some((w) => /repository sphinx \(9_Assets\/zurp\.yml\): field `section`: "observatories" is not a section of the vocabulary/.test(w)), off.join('\n'));
  assert.match(report.markdown, /### Sections or statuses out of the vocabulary \(the product is published with them as written\)\n\n- repository (golem|sphinx) /);
  assert.match(report.lines[0], / 0 skipped,/, report.lines[0]);
});

// 20 ------------------------------------------------------------------------------------------------
/** The fields of a sheet that are the organisation's own (zurp-o-matic.yml `sheetFields`) before the three optional data. */
const ORG_FIELDS = ['tagline', 'slogan', 'category', 'description', 'posterAlt', 'accent'];
/** The fields of the organisation it expects (ticket #58, the theme's baseline): said missing when not written, the product published. */
const EXPECTED_FIELDS = ['tagline', 'category'];
test('20. the organisation expects `tagline` and `category`, and only them (ticket #58); every other field of the organisation is optional (the human\'s decision, 2026-12-03): Wyvern, a sheet writing none of them, with a poster, is published — no product skipped, each expected field said missing once in the report, no other product said missing anything (Basilisk writing both by language), its README line without a tagline nor the « — » that introduces it, the example sheet asking for the two and showing the others optional, the check of a member warning of the two and passing', async () => {
  for (const k of ORG_FIELDS) {
    const expected = EXPECTED_FIELDS.includes(k);
    assert.equal(CONFIG.sheetFields[k]?.optional ?? false, !expected, `zurp-o-matic.yml: \`sheetFields.${k}\` is declared, ${expected ? 'expected (not optional)' : 'optional'}`);
  }
  const sheet = readFileSync(join(SIM, 'repos', 'wyvern', '9_Assets', 'zurp.yml'), 'utf8');
  for (const k of Object.keys(CONFIG.sheetFields)) assert.doesNotMatch(sheet, new RegExp(`^${k}:`, 'm'), `Wyvern's sheet writes no \`${k}\``);

  // Through the real chain: published, with its poster, and no `product-skipped` in the report.
  const root = tempRoot();
  const catalog = await built(root);
  const { products, snapshotFile } = catalog;
  const wyvern = products.find((p) => p.slug === 'wyvern');
  assert.ok(wyvern, `Wyvern is published\n${catalog.problems.map((p) => p.message).join('\n')}`);
  assert.equal(wyvern.posterPath, '9_Assets/wyvern.png', 'with its poster');
  for (const k of ORG_FIELDS) assert.equal(wyvern[k] ?? null, null, `no \`${k}\` in the built catalog, nothing in its place`);
  assert.deepEqual(catalog.problems.filter((p) => p.repo === 'wyvern' && p.kind === 'product-skipped'), []);
  const report = catalogReport(catalog.built);
  assert.match(report.lines[0], / 0 skipped,/, report.lines[0]);

  // Each expected field it does not write: said once, `sheet-field-missing`, the product published
  // without it — the field that would be optional said by nothing (schema.mjs of the engine).
  const missing = catalog.problems.filter((p) => p.kind === 'sheet-field-missing');
  assert.deepEqual(missing.map((p) => [p.repo, p.field]), EXPECTED_FIELDS.map((k) => ['wyvern', k]), `the expected fields Wyvern does not write, and nothing else\n${missing.map((p) => p.message).join('\n')}`);
  for (const k of EXPECTED_FIELDS) {
    const said = report.warnings.filter((w) => w.startsWith('field of the sheet expected, missing (product published without it) — repository wyvern (9_Assets/zurp.yml): ') && w.includes(`field \`${k}\`: missing — expected by the organisation, the product is published without it`));
    assert.equal(said.length, 1, `the report says Wyvern's \`${k}\` missing, once\n${report.warnings.join('\n')}`);
  }
  assert.match(report.markdown, /### Fields of a sheet expected and missing \(the product is published without them\)\n\n- repository wyvern /);
  // A product writing both — Basilisk, by language — is said missing nothing.
  const basilisk = products.find((p) => p.slug === 'basilisk');
  for (const k of EXPECTED_FIELDS) assert.ok(basilisk[k] && typeof basilisk[k] === 'object' && basilisk[k].en, `Basilisk writes \`${k}\` by language`);
  assert.deepEqual(catalog.problems.filter((p) => p.kind === 'sheet-field-missing' && p.repo !== 'wyvern'), [], 'no product writing both is said missing either');

  // The projects table of the organisation README: its line has no tagline and no « — »; a product
  // with one keeps it, as before.
  const out = join(root, 'kit');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--catalog', snapshotFile, '--out', out], { stdio: 'pipe' });
  const org = readFileSync(join(out, 'profile', 'README.md'), 'utf8');
  const line = (slug) => org.split('\n').find((l) => l.startsWith(`<td><b><a href="https://github.com/zUrp-SoftWorks/${slug}">`));
  assert.equal(line('wyvern'), '<td><b><a href="https://github.com/zUrp-SoftWorks/wyvern">Wyvern</a></b> <a href="https://zurp-softworks.github.io/wyvern/"><img src="https://img.shields.io/badge/-Website-181717" alt="Product page on the website"></a></td>');
  const kraken = products.find((p) => p.slug === 'kraken');
  assert.ok(line('kraken').startsWith(`<td><b><a href="https://github.com/zUrp-SoftWorks/kraken">Kraken</a></b> — ${kraken.tagline} <a href="https://zurp-softworks.github.io/kraken/">`), line('kraken'));
  assert.doesNotMatch(org, /\bundefined\b|\bnull\b/, 'no « undefined » nor « null » in the organisation README');

  // The example sheet the kit publishes (generated by the engine from the configuration): the two
  // expected fields required, written empty; every other optional, commented out.
  const example = readFileSync(join(out, 'readme-kit', '9_Assets', 'zurp.yml.example'), 'utf8');
  for (const k of ORG_FIELDS) {
    if (EXPECTED_FIELDS.includes(k)) {
      assert.match(example, new RegExp(`^# ${k} — required;`, 'm'), `the example says \`${k}\` required`);
      assert.match(example, new RegExp(`^${k}:$`, 'm'), `the example asks for \`${k}\`, written empty`);
      assert.doesNotMatch(example, new RegExp(`^# ${k}:`, 'm'), `the example does not leave \`${k}\` commented out`);
    } else {
      assert.match(example, new RegExp(`^# ${k} — optional;`, 'm'), `the example says \`${k}\` optional`);
      assert.match(example, new RegExp(`^# ${k}:`, 'm'), `the example leaves \`${k}\` commented out`);
      assert.doesNotMatch(example, new RegExp(`^${k}:`, 'm'), `the example does not ask for \`${k}\``);
    }
  }

  // The check of a member, run with the site's configuration on Wyvern's repository: no error, a
  // warning for each expected field it does not write, word for word the build's, and it passes (no
  // kit compared: a folder that does not exist, never the network).
  const check = spawnSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'member-check', 'check.mjs'), '--config', join(ROOT, 'zurp-o-matic.yml'), '--root', join(SIM, 'repos', 'wyvern'), '--kit', join(root, 'no-kit')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ZURP_MEMBER_KIT: '' } });
  const said = `${check.stdout}${check.stderr}`;
  assert.equal(check.status, 0, said);
  assert.doesNotMatch(said, /^error:/m, said);
  for (const k of EXPECTED_FIELDS) {
    const line = missing.find((p) => p.field === k).message;
    assert.ok(said.split('\n').includes(`warning: ${line}`), `the check warns of Wyvern's \`${k}\`, the build's words\n${said}`);
  }
  assert.match(said, /the check passes$/m, said);
});

// 21 ------------------------------------------------------------------------------------------------
test('21. Starminator is the sheet and the box the human decided, and nothing more', async () => {
  const { products } = await built(tempRoot());
  const s = products.find((p) => p.slug === 'starminator');
  assert.deepEqual([s.name, s.section, s.status, s.tagline, s.category], ['Starminator', 'software', 'wip', "I'll be stack.", 'Live astronomical imaging']);
  assert.deepEqual([s.release, s.license, s.manual, s.measurements, s.fileStatus, s.installCommand, s.hardwareLicense], [null, null, null, null, null, null, null]);
  const poster = readFileSync(join(SIM, 'repos', 'starminator', s.posterPath));
  assert.equal(createHash('sha256').update(poster).digest('hex'), '630892476fd6e8283574588533c2bbf79e18ecd49d64e9ba9783981b3364a0ed', 'the box the human gave');
});

test('22. no member may take the address of a folder of the site: every folder of dist/ that is not the page of a product, and that a repository could be named after, is reserved (`reservedSlugs`)', { skip: !existsSync(join(ROOT, 'dist', 'index.html')) && 'no dist/: run the build first' }, async () => {
  const { products } = await loadBuiltCatalog({ root: ROOT });
  const folders = readdirSync(join(ROOT, 'dist'), { withFileTypes: true }).filter((e) => e.isDirectory() && SLUG.test(e.name)).map((e) => e.name);
  assert.deepEqual(folders.filter((name) => !products.some((p) => p.slug === name)).sort(), [...CONFIG.reservedSlugs].sort());
});

// 23 ------------------------------------------------------------------------------------------------
test('23. the image a sheet names for its README (`readmeImage`) is the one its header block shows, 800 wide, with an alternative text, leading to its own file in full size, whatever its name, in place of the poster, the badges the same; without one, or with one absent, unreadable or ill-named, the block is byte for byte the one of before, with a poster or without', async () => {
  const POSTERLESS = VALID_SHEET.replace(/^poster: .*\n/m, '');
  const naming = (path, sheet = VALID_SHEET) => `${sheet}readmeImage: ${path}\n`;
  const shot = { '9_Assets/shots/main.png': PNG };
  const members = {
    // The image shown, with a poster and without; its path escaped for the attribute.
    shown: gizmo(naming('shots/main.png'), shot),
    'shown-posterless': gizmo(naming('shots/main.png', POSTERLESS), shot),
    'shown-escaped': gizmo(naming('this & that.png'), { '9_Assets/this & that.png': PNG }),
    'shown-reserved': gizmo(naming('"shots/M42 #1 50%25.png"'), { '9_Assets/shots/M42 #1 50%25.png': PNG }),
    // No image named, then each way for one to be left out.
    plain: gizmo(),
    absent: gizmo(naming('shots/main.png')),
    corrupt: gizmo(naming('shots/main.png'), { '9_Assets/shots/main.png': 'not an image' }),
    outside: gizmo(naming('../main.png'), { 'main.png': PNG }),
    'plain-posterless': gizmo(POSTERLESS),
    'absent-posterless': gizmo(naming('shots/main.png', POSTERLESS)),
    'corrupt-posterless': gizmo(naming('shots/main.png', POSTERLESS), { '9_Assets/shots/main.png': 'not an image' }),
  };
  const root = tempRoot((sim) => {
    rmSync(sim, { recursive: true });
    cpSync(makeSim(members), sim, { recursive: true });
  });
  const { snapshotFile, products, problems } = await built(root);
  assert.deepEqual(products.map((p) => p.slug).sort(), Object.keys(members).sort(), 'every one published');
  assert.deepEqual(problems.filter((p) => p.field === 'readmeImage').map((p) => [p.repo, p.kind]).sort(), [
    ['absent', 'readme-image-left-out'],
    ['absent-posterless', 'readme-image-left-out'],
    ['corrupt', 'readme-image-left-out'],
    ['corrupt-posterless', 'readme-image-left-out'],
    ['outside', 'sheet-field-left-out'],
  ], 'an image left out is said, none named is not');
  const out = join(root, 'kit');
  execFileSync(process.execPath, [join(ROOT, 'zurp-o-matic', 'readme-kit.mjs'), '--catalog', snapshotFile, '--out', out], { stdio: 'pipe' });

  // The block of before (KRAKEN_HEADER, as the READMEs carry it), its line of image `image`.
  const POSTER_LINE = /<a href="[^"]*"><img [^\n]*<\/a>\n/;
  assert.match(KRAKEN_HEADER, POSTER_LINE);
  const block = (slug, image) => `${KRAKEN_HEADER.replace(POSTER_LINE, () => image).replaceAll('kraken', slug)}\n`;
  const poster = (slug) => `<a href="https://zurp-softworks.github.io/${slug}/"><img src="9_Assets/poster.png" alt="zUrp SoftWorks product poster" width="420"></a>\n`;
  // The link of the image: its file in the repository, on its default branch, its path encoded.
  const preview = (slug, src, encoded) => `<a href="https://github.com/zUrp-SoftWorks/${slug}/raw/HEAD/${encoded}"><img src="${src}" alt="zUrp SoftWorks product preview" width="800"></a>\n`;
  const expected = {
    shown: preview('shown', '9_Assets/shots/main.png', '9_Assets%2Fshots%2Fmain.png'),
    'shown-posterless': preview('shown-posterless', '9_Assets/shots/main.png', '9_Assets%2Fshots%2Fmain.png'),
    'shown-escaped': preview('shown-escaped', '9_Assets/this &amp; that.png', '9_Assets%2Fthis%20%26%20that.png'),
    'shown-reserved': preview('shown-reserved', '9_Assets/shots/M42 #1 50%25.png', '9_Assets%2Fshots%2FM42%20%231%2050%2525.png'),
    plain: poster('plain'),
    absent: poster('absent'),
    corrupt: poster('corrupt'),
    outside: poster('outside'),
    'plain-posterless': '',
    'absent-posterless': '',
    'corrupt-posterless': '',
  };
  for (const [slug, image] of Object.entries(expected)) {
    assert.equal(readFileSync(join(out, 'readme-kit', 'repos', `${slug}.md`), 'utf8'), block(slug, image), slug);
  }
  // Decoded, as a server reads it, the address of the link is the exact path of the file.
  for (const [slug, path] of [['shown-escaped', '9_Assets/this & that.png'], ['shown-reserved', '9_Assets/shots/M42 #1 50%25.png']]) {
    const { pathname, search, hash } = new URL(/<a href="([^"]*)"><img /.exec(readFileSync(join(out, 'readme-kit', 'repos', `${slug}.md`), 'utf8'))[1]);
    assert.deepEqual([decodeURIComponent(pathname), search, hash], [`/zUrp-SoftWorks/${slug}/raw/HEAD/${path}`, '', ''], slug);
  }
});
