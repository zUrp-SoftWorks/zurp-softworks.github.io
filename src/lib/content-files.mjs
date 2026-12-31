// The files of content/, at the repository root, as they are written. What is read in them: the texts of the
// site (content.mjs), in each of its languages (translations.mjs), and its vocabularies (vocabulary.mjs).
//
// Read with node:fs from the repository root (the working directory of `npm run …`, like src/lib/drawing.mjs and
// its fonts), never cached: `astro dev` sees an edit at the next page load.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';

export const CONTENT_DIR = 'content';

/** content/ under `root` (default: the working directory, the repository root for `npm run …`). */
function contentDir(root = process.cwd()) {
  const dir = resolve(root, CONTENT_DIR);
  if (!existsSync(dir)) {
    throw new Error(`content: no ${CONTENT_DIR}/ directory at ${dir} — run from the repository root`);
  }
  return dir;
}

/** Whether content/ has the file `rel`. */
export const hasFile = (rel, root) => existsSync(join(contentDir(root), rel));

/** A file of content/, as written; one that is not there fails. */
export function readFile(rel, root) {
  if (!hasFile(rel, root)) throw new Error(`content: missing file ${CONTENT_DIR}/${rel}`);
  return readFileSync(join(contentDir(root), rel), 'utf8');
}

/** A YAML file of content/, parsed. */
export function readYaml(rel, root) {
  return yaml.load(readFile(rel, root), { filename: `${CONTENT_DIR}/${rel}` });
}
