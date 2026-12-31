// The vocabularies of the site, read in content/ and judged here: the tabs of a manual (content/site.yml,
// `product.manual`), the sections and the statuses of the catalog (content/catalog.yml), the two licences of a
// product (content/licences.yml). A malformed one is the site's fault, not a member's: it fails, each key named.

import { CONTENT_DIR, readYaml } from './content-files.mjs';
import { SITE_LANG } from './languages.mjs';
import { readYamlIn } from './translations.mjs';

/** An id of the vocabulary: a file name and an anchor — lower case letters, digits and `-`. */
const MANUAL_TAB_ID = /^[a-z][a-z0-9-]*$/;
/**
 * Anchors of a product page that a tab may not take: each block of the manual is anchored by its
 * id, beside the blocks of the sheet (src/lib/sheet-page.mjs, ANCHORS: the installation, the
 * measurements, their conditions, the file status).
 */
export const MANUAL_RESERVED_IDS = Object.freeze(['installation', 'measurements', 'status', 'conditions']);

/**
 * The manual's texts and its VOCABULARY (ticket #119), from a parsed content/site.yml
 * `product.manual`: `label` (the line over the title of each block of the manual) and `tabs`, the tabs a manual may have, in the order of the page — each
 * `{ id, title, holds }`; each one a page shows is a block of it — and `aboutTab`, the id of the
 * tab marked `replacesAbout: true` (at most one; null when none): the page has no « About » any
 * more, and the tab that replaced it keeps its place, before the sections of the sheet (the blocks
 * of the manual up to it come first on the page, src/lib/sheet-page.mjs). The ONE source of the tabs:
 * the order and titles of the blocks (src/lib/manual.mjs) and the table of § 7 of the README kit guide
 * (zurp-o-matic/readme-kit.mjs reads its titles here) come from it; its ids are also in
 * zurp-o-matic.yml (`vocabulary.manualTabs`: the tabs the README kit's guide lists — the engine
 * delivers every file of 9_Assets/manual/, whatever its name) — the two change together.
 * A malformed vocabulary is the site's fault, not a project's: it fails, with the key named.
 * @param {unknown} site content/site.yml, parsed
 * @returns {{ label: string, tabs: Array<{ id: string, title: string, holds: string }>, aboutTab: string | null }}
 */
export function manualContentOf(site) {
  const m = site?.product?.manual;
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  const problems = [];
  if (!text(m?.label)) problems.push('`product.manual.label` missing');
  const tabs = m?.tabs;
  if (!Array.isArray(tabs) || !tabs.length) problems.push('`product.manual.tabs` must be a non-empty list of { id, title, holds }');
  else {
    const seen = new Set();
    tabs.forEach((t, i) => {
      const at = (key) => `\`product.manual.tabs[${i}]${key ? `.${key}` : ''}\``;
      if (!t || typeof t !== 'object' || Array.isArray(t)) return problems.push(`${at()} is not { id, title, holds }`);
      if (typeof t.id !== 'string' || !MANUAL_TAB_ID.test(t.id)) problems.push(`${at('id')} ${JSON.stringify(t.id ?? null)} is not an id (lower case letters, digits and -, starting with a letter)`);
      else if (MANUAL_RESERVED_IDS.includes(t.id)) problems.push(`${at('id')} ${JSON.stringify(t.id)} is reserved (an anchor of the product page)`);
      else if (seen.has(t.id)) problems.push(`${at('id')} ${JSON.stringify(t.id)} is listed twice`);
      else seen.add(t.id);
      for (const key of ['title', 'holds']) if (!text(t[key])) problems.push(`${at(key)} missing`);
      if (t.replacesAbout !== undefined && typeof t.replacesAbout !== 'boolean') problems.push(`${at('replacesAbout')} is not true or false`);
    });
    if (tabs.filter((t) => t?.replacesAbout === true).length > 1) problems.push('`product.manual.tabs`: `replacesAbout` on more than one tab');
  }
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/site.yml: ${problems.join('; ')}`);
  return {
    label: m.label.trim(),
    tabs: tabs.map((t) => ({ id: t.id, title: t.title.trim(), holds: t.holds.trim() })),
    aboutTab: tabs.find((t) => t.replacesAbout === true)?.id ?? null,
  };
}

/** The manual's texts and vocabulary of content/site.yml under `root` (manualContentOf). */
export const manualContent = (root) => manualContentOf(readYaml('site.yml', root));

/** The ids of the vocabulary, in the order of the page. */
export const manualTabIds = (root) => manualContent(root).tabs.map((t) => t.id);

/**
 * content/catalog.yml: the sections (display order, titles), the status labels and badge colours,
 * the texts of the status badge JSON (src/lib/status-badge.mjs) and the colour of the badge of a
 * status out of `statuses` (`statusBadge.otherColor`) — in `lang` (readYamlIn; English by default).
 */
export function catalogContent(root, lang = SITE_LANG) {
  const c = readYamlIn('catalog.yml', root, lang);
  const problems = [];
  if (!Array.isArray(c?.sections) || !c.sections.length || !c.sections.every((s) => s && typeof s.id === 'string' && typeof s.title === 'string')) {
    problems.push('`sections` must be a non-empty list of { id, title }');
  }
  for (const status of ['wip', 'future', 'released']) {
    if (typeof c?.statuses?.[status]?.label !== 'string') problems.push(`\`statuses.${status}.label\` missing`);
    if (typeof c?.statuses?.[status]?.badgeColor !== 'string') problems.push(`\`statuses.${status}.badgeColor\` missing`);
    if (![undefined, true, false].includes(c?.statuses?.[status]?.soon)) problems.push(`\`statuses.${status}.soon\` is not true or false`);
  }
  for (const key of ['label', 'message', 'otherColor']) {
    if (typeof c?.statusBadge?.[key] !== 'string' || !c.statusBadge[key].trim()) problems.push(`\`statusBadge.${key}\` missing`);
  }
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/catalog.yml: ${problems.join('; ')}`);
  return { sections: c.sections, statuses: c.statuses, statusBadge: c.statusBadge };
}

// A section or a status out of content/catalog.yml. The engine publishes a sheet whose section or
// status is a text out of the vocabulary as written, with a notice (`sheet-off-vocabulary`,
// zurp-o-matic/catalog/schema.mjs; the human's principle of 2026-12-03: the site dresses what the
// members publish, it neither edits nor chooses). The site shows it under its value, as written:
// no label nor title of its own is made up for it.

/** The title of the section `id` (`sections` of catalogContent()): its title, or the value itself, as written. */
export const sectionTitle = (sections, id) => sections.find((s) => s.id === id)?.title ?? id;

/** The label of the status `id` (`statuses` of catalogContent()): its label, or the value itself, as written. */
export const statusLabel = (statuses, id) => (Object.hasOwn(statuses, id) ? statuses[id].label : id);

/**
 * The status `id` as its badge shows it (catalogContent()): its label and colour, or — a status out
 * of `statuses` — the value itself, as written, and the neutral colour `statusBadge.otherColor`.
 */
export const badgeStatus = ({ statuses, statusBadge }, id) => (Object.hasOwn(statuses, id) ? statuses[id] : { label: id, badgeColor: statusBadge.otherColor });

/** The two kinds of licence of a product (ticket #75), in the order they are shown. */
export const LICENSE_KINDS = /** @type {const} */ (['software', 'hardware']);

/**
 * content/licences.yml: the licence badges of the README headers, the label of an unknown licence,
 * the titles of the hardware licences (src/lib/license-stamp.mjs, src/lib/license-badge.mjs) — in
 * `lang` (readYamlIn; English by default).
 * Validated here: a missing text or colour, or two hardware titles that read the same (case and
 * spaces aside), fails with the key named.
 */
export function licenseContent(root, lang = SITE_LANG) {
  const c = readYamlIn('licences.yml', root, lang);
  const problems = [];
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  const colour = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  for (const kind of LICENSE_KINDS) {
    const k = c?.[kind];
    if (!text(k?.unrecognised)) problems.push(`\`${kind}.unrecognised\` missing`);
    if (!text(k?.badge?.label)) problems.push(`\`${kind}.badge.label\` missing`);
    if (!colour(k?.badge?.color)) problems.push(`\`${kind}.badge.color\` is not a #rrggbb colour`);
  }
  if (!colour(c?.badge?.labelColor)) problems.push('`badge.labelColor` is not a #rrggbb colour');
  const titles = c?.hardware?.titles;
  if (!Array.isArray(titles)) problems.push('`hardware.titles` must be a list of { title, label, name }');
  else {
    const seen = new Map();
    titles.forEach((t, i) => {
      for (const key of ['title', 'label', 'name']) if (!text(t?.[key])) problems.push(`\`hardware.titles[${i}].${key}\` missing`);
      if (!text(t?.title)) return;
      const key = licenseTitleKey(t.title);
      if (seen.has(key)) problems.push(`\`hardware.titles[${i}].title\` reads like \`hardware.titles[${seen.get(key)}].title\` (case and spaces aside)`);
      else seen.set(key, i);
    });
  }
  if (problems.length) throw new Error(`content: ${CONTENT_DIR}/licences.yml: ${problems.join('; ')}`);
  const trim = (s) => s.trim();
  const kindTexts = (k) => ({ unrecognised: trim(k.unrecognised), badge: { label: trim(k.badge.label), color: k.badge.color } });
  return {
    software: kindTexts(c.software),
    hardware: { ...kindTexts(c.hardware), titles: titles.map((t) => ({ title: trim(t.title), label: trim(t.label), name: trim(t.name) })) },
    badge: { labelColor: c.badge.labelColor },
  };
}

/**
 * How a licence title is compared (ticket #75: « la correspondance tolère la casse et les espaces »):
 * case folded, every white space removed.
 */
export const licenseTitleKey = (title) => String(title).normalize('NFC').toLowerCase().replace(/\s+/g, '');
