// The icon of a product: the image of 9_Assets/ its sheet names by `icon`, a field of the organisation
// (`sheetFields` of zurp-o-matic.yml), optional. The list of products of the organisation README
// (content/readme-kit/projects-table.md) shows it in place of the thumbnail of the poster, and nothing else does.
//
// To the engine, `icon` is a text: it reads no file for it. The site does, right after the engine has read
// the catalog (`withIcons`, src/content.config.ts), with the engine's own backend, its rule of a path and its
// reading of an image. That is during `npm run build`, the one step of a deployment that has the token of
// GitHub. What runs after reads what it left:
//   .zurp-catalog/icons/<slug>.<ext>   the icon, its bytes as the repository has them;
//   `icon` of a product                in the snapshot as in the collection, only when the icon can be shown.
//                                      One that cannot (a file absent or unreadable, a path out of 9_Assets/,
//                                      another format, a field written by language) is taken out of the
//                                      product, said by a problem of the catalog's report, and never stops
//                                      the build: the list falls back on the poster, if any.
// So a product that has an `icon` has a file at iconPath(slug), and a template tests the field alone.
// A request GitHub answers badly, a file absent aside, fails the build, as it does for a poster.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { SNAPSHOT_DIR, SNAPSHOT_FILE, readSnapshot } from '../../zurp-o-matic/catalog/loader.mjs';
import { failsStrict, problem } from '../../zurp-o-matic/catalog/problems.mjs';
import { sheetImageProblem } from '../../zurp-o-matic/catalog/read.mjs';
import { problemWarning } from '../../zurp-o-matic/catalog/report.mjs';
import { POSTER_EXT, sheetShape } from '../../zurp-o-matic/catalog/schema.mjs';
import { TOKEN_VAR, catalogSource, githubBackend, simulatorBackend } from '../../zurp-o-matic/catalog/source.mjs';
import { readConfig } from '../../zurp-o-matic/config.mjs';

/** Where the icons are served, relative to the site: the README kit links them there, it never changes. */
export const ICON_FOLDER = 'brand/icons';
export const iconPath = (slug) => `${ICON_FOLDER}/${slug}.webp`;
/** px: the square a served icon holds in. The list shows it 100 px wide: three times that, for a dense screen. */
export const ICON_SIDE = 300;

/** The icon of `product` as its repository has it, beside the snapshot. */
export const iconFile = (root, { slug, icon }) => join(root, SNAPSHOT_DIR, 'icons', `${slug}${icon.match(POSTER_EXT)[0].toLowerCase()}`);

/** `image`, a file or its bytes, as the list shows it: upright, whole, in its proportions, its ground kept, never enlarged; a WebP. */
export const iconWebp = (image) => sharp(image).autoOrient().resize(ICON_SIDE, ICON_SIDE, { fit: 'inside', withoutEnlargement: true }).webp({ lossless: true }).toBuffer();

/** The repositories of the organisation, from the source the build names, as the engine reads them. */
function membersOf(config, env) {
  const { org } = config;
  return catalogSource(env, { org }) === 'github' ? githubBackend({ token: env[TOKEN_VAR] || undefined, org }) : simulatorBackend(config.files.simulator, { org });
}

/** The bytes of the icon `product` names, or why it cannot be shown. */
async function readIcon(backend, repo, { icon }, config) {
  if (typeof icon !== 'string') return { why: 'must be written once, not by language' };
  // The engine's rule of an image named by a sheet, the poster's.
  const rule = sheetShape(config).poster.safeParse(icon);
  if (!rule.success) return { why: rule.error.issues[0].message };
  const path = `${config.members.assets}/${icon}`;
  const bytes = await backend.readFile(repo, path);
  if (bytes === null) return { why: `${path} does not exist in the repository` };
  const bad = await sheetImageProblem(bytes);
  return bad ? { why: `${path} ${bad}` } : { bytes };
}

/**
 * Reads the icon of each product of the snapshot under `root` that names one: writes those that can be shown,
 * and takes the others out of their product, in the snapshot, each said by a problem there.
 * @param {{ root: string, env?: Record<string, string | undefined>, config?: ReturnType<typeof readConfig> }} options
 * @returns {Promise<Array<{ slug: string, problem: ReturnType<typeof problem> }>>} the icons left out
 */
export async function readIcons({ root, env = process.env, config = readConfig(root) }) {
  const file = join(root, SNAPSHOT_FILE);
  const snapshot = readSnapshot(file, config);
  const named = snapshot.products.filter((p) => p.icon !== undefined);
  const leftOut = [];
  if (!named.length) return leftOut;
  const backend = membersOf(config, env);
  for (const product of named) {
    // The name of the repository, its case kept: the slug has lost it.
    const repo = decodeURIComponent(new URL(product.repo).pathname.split('/').at(-1));
    const { bytes, why } = await readIcon(backend, repo, product, config);
    if (bytes) {
      const kept = iconFile(root, product);
      mkdirSync(dirname(kept), { recursive: true });
      writeFileSync(kept, bytes);
      continue;
    }
    delete product.icon;
    const { sheet } = config.members;
    const shown = product.posterPath === null ? 'no image' : 'its poster';
    const message = `${product.origin} (${sheet}): field \`icon\`: ${why} — the product is published without it, the organisation README shows ${shown}`;
    leftOut.push({ slug: product.slug, problem: problem('org-left-out', { repo, file: sheet, field: 'icon', message }) });
  }
  if (!leftOut.length) return leftOut;
  const problems = leftOut.map((l) => l.problem);
  if (config.strict && problems.some(failsStrict)) throw new Error(`catalog: ${config.file} is strict (\`strict: true\`): the build fails —\n${problems.map((p) => `  ${p.message}`).join('\n')}`);
  snapshot.problems.push(...problems);
  writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`);
  return leftOut;
}

/** The engine's loader of the products, then their icons. */
export const withIcons = (loader) => ({
  ...loader,
  async load(context) {
    await loader.load(context);
    const { store, logger, config } = context;
    for (const { slug, problem: said } of await readIcons({ root: fileURLToPath(config.root) })) {
      const { data: { icon: _, ...data }, ...entry } = store.get(slug);
      store.set({ ...entry, data });
      logger.warn(problemWarning(said));
    }
  },
});
