// The texts of content/ in each language of the site, and what a translation owes them.
//
// THE LANGUAGES OF THE SITE'S TEXTS (src/lib/languages.mjs, SITE_LANGS): the files of content/ are
// English, the site's default language; each other language of the site writes, in content/<lang>/
// under the same name, the texts a page shows (SHOWN_TEXTS, SHOWN_PROSE) and nothing else. Read in a
// language (readYamlIn, and readMarkdown of content.mjs, with `lang`), a file is the
// English one with those texts in that language: the same keys, the same markers, the same shape.
// What no page shows in the reader's language — a name, an address, a colour, the <title> and the
// meta description, the README kit's texts, the texts of an image — is listed in UNSHOWN_TEXTS with
// why, and stays the English file's; the engine reads the English files only (zurp-o-matic.yml
// `files`), so the README kit is the same in every language. A translation that misses a text, or
// writes one no page shows, fails the build, named (translationProblems).

import { CONTENT_DIR, hasFile, readYaml } from './content-files.mjs';
import { SITE_LANG, SITE_LANGS } from './languages.mjs';

/**
 * The texts a page shows, per YAML file of content/: each one written in every language of the site,
 * in content/<lang>/<file> for a language other than English. A path names keys from the file's top,
 * `*` any key, `[]` any item of a list (addressed by its `id`, else by its rank); a text is a string,
 * or a list of strings (as many in each language).
 */
export const SHOWN_TEXTS = Object.freeze({
  'site.yml': Object.freeze([
    'header.homeLabel',
    'header.subtitle',
    'footer.*.label',
    'footer.maker.phrase',
    'footer.restocked.rev',
    'languages.label',
    'languages.names.*',
    'home.*',
    'label.*',
    'box.*',
    'product.information',
    'product.category',
    'product.software',
    'product.hardware',
    'product.copy',
    'product.soon',
    'product.source',
    'product.newTabArrow',
    'product.contents',
    'product.install.*',
    'product.value',
    'product.factor',
    'product.none',
    'product.wins',
    'product.tie',
    'product.measurements.*',
    'product.fileStatus.title',
    'product.fileStatus.state',
    'product.fileStatus.item',
    'product.fileStatus.states.*',
    'product.manual.label',
    'product.manual.frames.*',
    'product.manual.fallback.*',
    'product.manual.tabs[].title',
  ]),
  'catalog.yml': Object.freeze(['sections[].title', 'statuses.*.label']),
  'licences.yml': Object.freeze(['software.unrecognised', 'hardware.unrecognised']),
});

/** The prose of content/ a page shows: each written in every language of the site, in content/<lang>/<file> (content.mjs, readMarkdown). */
export const SHOWN_PROSE = Object.freeze(['home/pitch.md']);

/**
 * The texts of the same files that no page shows in the reader's language, each with why: they stay
 * the English file's, in every language. Every text of these files is one or the other
 * (test/languages.test.mjs).
 */
export const UNSHOWN_TEXTS = Object.freeze({
  'site.yml': Object.freeze({
    name: 'a name (zUrp SoftWorks), never translated',
    tagline: 'the README kit: English',
    description: 'the meta description, og:description and twitter:description, read without JavaScript: English',
    affiliation: 'the README kit and the signature image (brand/signature.png): English',
    signature: 'the README kit and the signature image (brand/signature.png): English',
    'org.url': 'an address',
    featured: 'an identifier: the slug of the product put forward, the same in every language',
    'footer.*.name': 'a name (GitHub, zurp-o-matic), never translated',
    'product.title': 'the <title> and og:title, read without JavaScript: English',
    'product.manual.tabs[].id': 'an identifier: a file name and an anchor',
    'product.manual.tabs[].holds': 'a line of the README kit guide (in French already), on no page',
  }),
  'catalog.yml': Object.freeze({
    'sections[].id': 'an identifier: what a sheet writes in `section:`',
    'statuses.*.badgeColor': 'a colour',
    'statusBadge.*': 'the status badge of a README, drawn by shields.io from a JSON: an image, English',
  }),
  'licences.yml': Object.freeze({
    '*.badge.*': 'the licence badges of a README, SVG images: English',
    'hardware.titles[].*': 'the names of the hardware licences and the first line that identifies them, never translated',
    'badge.labelColor': 'a colour',
  }),
});

const PATH_SEGMENT = /^([^[\]]*)(\[\])?$/;
/** A path of SHOWN_TEXTS or UNSHOWN_TEXTS as its segments: keys, `*`, and `[]` for an item of a list. */
const patternOf = (path) => path.split('.').flatMap((s) => {
  const [, key, item] = PATH_SEGMENT.exec(s);
  return item ? [key, '[]'] : [key];
});
const isText = (v) => typeof v === 'string';
const isLines = (v) => Array.isArray(v) && v.length > 0 && v.every(isText);
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Every text of a parsed YAML file: `{ steps, at }` — its steps from the top (a key, or `{ item }`
 * for an item of a list, its `id` else its rank) and its path as said (`product.manual.tabs[overview].title`).
 * A text is a string or a list of strings; numbers and booleans are no text.
 */
function textsOf(doc, steps = [], at = '') {
  if (isText(doc) || isLines(doc)) return [{ steps, at, value: doc }];
  if (Array.isArray(doc)) return doc.flatMap((v, i) => textsOf(v, [...steps, { item: isMap(v) && isText(v.id) ? v.id : i }], `${at}[${isMap(v) && isText(v.id) ? v.id : i}]`));
  if (isMap(doc)) return Object.entries(doc).flatMap(([k, v]) => textsOf(v, [...steps, k], at ? `${at}.${k}` : k));
  return [];
}

/** Whether the steps of a text match a path of SHOWN_TEXTS or UNSHOWN_TEXTS. */
function matches(steps, path) {
  const pattern = patternOf(path);
  return pattern.length === steps.length && pattern.every((p, i) => (typeof steps[i] === 'object' ? p === '[]' : p === '*' || p === steps[i]));
}

/** The value at `steps` in a parsed YAML file, or undefined: an item of a list by its `id`, else its rank. */
function valueAt(doc, steps) {
  let v = doc;
  for (const step of steps) {
    if (typeof step === 'object') v = Array.isArray(v) ? (typeof step.item === 'number' ? v[step.item] : v.find((x) => isMap(x) && x.id === step.item)) : undefined;
    else v = isMap(v) ? v[step] : undefined;
    if (v === undefined) return undefined;
  }
  return v;
}

/** `doc` with the value at `steps` replaced by `value` (`doc` a copy of the parsed file). */
function setAt(doc, steps, value) {
  const parent = valueAt(doc, steps.slice(0, -1));
  const last = steps.at(-1);
  if (typeof last === 'object') parent[typeof last.item === 'number' ? last.item : parent.findIndex((x) => isMap(x) && x.id === last.item)] = value;
  else parent[last] = value;
}

/**
 * The texts of a YAML file of content/ (English), each classified: `shown` the texts a page shows
 * (SHOWN_TEXTS), `unshown` those it does not (UNSHOWN_TEXTS, with why), `unclassified` those in
 * neither — a text added to the file and not yet said shown or not.
 * @param {string} rel a file of SHOWN_TEXTS
 * @param {string} [root]
 */
export function siteTexts(rel, root) {
  const shownPaths = SHOWN_TEXTS[rel];
  if (!shownPaths) throw new Error(`content: ${CONTENT_DIR}/${rel} is not a file of the site's texts (SHOWN_TEXTS)`);
  const unshownPaths = Object.entries(UNSHOWN_TEXTS[rel] ?? {});
  const all = textsOf(readYaml(rel, root)).map((t) => ({
    ...t,
    shown: shownPaths.some((p) => matches(t.steps, p)),
    why: unshownPaths.find(([p]) => matches(t.steps, p))?.[1] ?? null,
  }));
  const strip = ({ shown, why, ...t }) => t;
  return {
    shown: all.filter((t) => t.shown).map(strip),
    unshown: all.filter((t) => !t.shown && t.why !== null).map(({ shown, ...t }) => t),
    unclassified: all.filter((t) => !t.shown && t.why === null).map(strip),
  };
}

/**
 * The problems of the translation of a YAML file of content/ in `lang` (content/<lang>/<rel>): a
 * text a page shows that it does not write — or writes empty, or not as a text of the English shape
 * (a string; a list of as many strings) —, and a text it writes that is none a page shows (its
 * items' `id`s aside: they address the items).
 * @param {string} rel a file of SHOWN_TEXTS
 * @param {string} lang a language of the site other than English
 * @param {string} [root]
 * @returns {string[]}
 */
export function translationProblems(rel, lang, root) {
  const file = `${CONTENT_DIR}/${lang}/${rel}`;
  if (!hasFile(`${lang}/${rel}`, root)) return [`${file} is missing`];
  const { shown } = siteTexts(rel, root);
  const doc = readYaml(`${lang}/${rel}`, root);
  const problems = [];
  for (const t of shown) {
    const v = valueAt(doc, t.steps);
    if (v === undefined || v === null) problems.push(`\`${t.at}\` missing`);
    else if (isText(t.value) && !(isText(v) && v.trim() !== '')) problems.push(`\`${t.at}\` must be a non-empty text`);
    else if (isLines(t.value) && !(isLines(v) && v.length === t.value.length && v.every((l) => l.trim() !== ''))) problems.push(`\`${t.at}\` must be a list of ${t.value.length} non-empty texts`);
  }
  const shownAt = new Set(shown.map((t) => t.at));
  for (const t of textsOf(doc)) {
    if (shownAt.has(t.at) || (t.steps.at(-1) === 'id' && typeof t.steps.at(-2) === 'object')) continue;
    problems.push(`\`${t.at}\` is no text a page shows in content/${rel} (SHOWN_TEXTS)`);
  }
  return problems;
}

/**
 * A YAML file of content/ in a language of the site: the English file, its texts a page shows
 * (SHOWN_TEXTS) taken from content/<lang>/<rel>; English: the file as it is. A translation with a
 * problem fails, named (translationProblems).
 * @param {string} rel
 * @param {string} [root]
 * @param {string} [lang]
 */
export function readYamlIn(rel, root, lang = SITE_LANG) {
  const doc = readYaml(rel, root);
  if (lang === SITE_LANG) return doc;
  if (!SITE_LANGS.includes(lang)) throw new Error(`content: ${JSON.stringify(lang)} is not a language of the site (SITE_LANGS: ${SITE_LANGS.join(', ')})`);
  const problems = translationProblems(rel, lang, root);
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/${lang}/${rel}: ${problems.join('; ')}`);
  const translation = readYaml(`${lang}/${rel}`, root);
  const out = structuredClone(doc);
  for (const t of siteTexts(rel, root).shown) setAt(out, t.steps, valueAt(translation, t.steps));
  return out;
}
