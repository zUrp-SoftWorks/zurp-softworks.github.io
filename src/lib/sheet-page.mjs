// What the site says of a product, computed from the product of the built catalog (src/data/catalog.ts)
// and the texts of content/ (site.yml, catalog.yml `statuses`, licences.yml): never a word of its own.
//   - THE SHELF LABEL (shelfLabel), under its box wherever it stands: the home page and its own page;
//   - ITS PAGE (productPage), part by part.
// Plain JavaScript, so that the pages (src/pages/), the post-build guard (scripts/lib/check-page.mjs)
// and the tests read the same model.
//
// THE RULES:
//   - NOTHING IS INVENTED, nothing stands in place of a datum the catalog does not carry: no
//     tagline, no category, no hardware licence, each left out. The shelf label alone always says its
//     four data, the absence of one being a fact too: the software licence, or that there is none
//     (`noLicence`); the version, the tag of the latest release, or that there is none (`noRelease`);
//     the status; the price, content/site.yml's;
//   - the full name of a licence, when it is known, is in sight on the page of the product (`details`): the
//     software one alone, its short one being on the shelf label, the hardware one after its own (`title`);
//   - a status out of content/catalog.yml is said by its value, as the sheet writes it;
//   - `copy`, the link to the latest release, exists only with a release. Without one, `soon` says the
//     product is coming, only for a status that is still to come (`soon: true` of content/catalog.yml):
//     a product given up, or already out, is never announced as coming;
//   - a block exists only when its datum does, in this order: the installation, the blocks of the
//     manual up to the one that presents the product (`replacesAbout` of the vocabulary), the
//     measurements, the other blocks of the manual, the file status;
//   - the gap of a comparison is the catalog's (`comparison.factor`, never recomputed), rounded to one
//     decimal, whole from 10;
//   - measurements the sheet declares test data (`illustrative`) are stamped SPECIMEN, never MEASURED,
//     and say so in words.
//
// THE LANGUAGES (src/lib/languages.mjs): the options are the site's words in one language
// (pageOptionsIn); a page computes the model in each and renders what differs in a group of the
// engine's mechanism. A text the sheet writes by language stays a table of languages in the model.
// What a member wrote in a sentence of the site, or in place of one of its words, is told apart (`written`:
// piecesOf, shelfLabel), for its language is the member's (memberLang).
// The three optional data (SHEET_DATA) make their blocks one version per language
// (productVariants); which blocks exist, and their anchors, are the same in every language.

import { fill, siteContent } from './content.mjs';
import { catalogContent, licenseContent, manualContentOf, statusLabel } from './vocabulary.mjs';
import { SITE_LANG, inLanguage, pageLangs, siteLangOf, withSiteLangs } from './languages.mjs';
import { productLicense } from './license-stamp.mjs';
import { manualTabs } from './manual.mjs';
import { provisionalBoxPath } from './provisional-box.mjs';
import { FILE_STATES, SHEET_DATA } from './sheet-data.mjs';

/** The anchors of the blocks of the sheet (a block of the manual is anchored by its id), and of the sentence of the conditions in the measurements. Stable: they are linked from outside. */
export const ANCHORS = Object.freeze({ install: 'installation', measurements: 'measurements', status: 'status', conditions: 'conditions' });

/**
 * The anchors of the blocks of the sheet the page of `product` has, and of what they hold: with those of
 * its manual, all that a link of the manual may name out of its file.
 * @param {any} product its three optional data judged (src/lib/interpretation.mjs, sheetDataOf)
 */
export const sheetAnchors = (product) => [
  ...(product.installCommand ? [ANCHORS.install] : []),
  ...(product.measurements ? [ANCHORS.measurements, ANCHORS.conditions] : []),
  ...(product.fileStatus ? [ANCHORS.status] : []),
];

/** The keys of content/site.yml the pages of the products read, each a text. */
const TEXT_KEYS = [
  ...['licence', 'noLicence', 'version', 'noRelease', 'status', 'price', 'amount'].map((k) => `label.${k}`),
  'box.alt',
  'box.provisional',
  ...['title', 'information', 'category', 'hardware', 'copy', 'software', 'soon', 'source', 'newTabArrow', 'contents', 'install.title', 'install.prompt', 'value', 'factor', 'none', 'wins', 'tie'].map((k) => `product.${k}`),
  ...['title', 'quantity', 'reference', 'product', 'gap', 'referenceValue', 'conditions', 'run', 'runs', 'commit', 'passes', 'passesValue', 'machine', 'date', 'valid', 'stamp', 'specimen', 'illustrative'].map((k) => `product.measurements.${k}`),
  ...['title', 'state', 'item', ...FILE_STATES.map((s) => `states.${s}`)].map((k) => `product.fileStatus.${k}`),
  ...['code', 'table'].map((k) => `product.manual.frames.${k}`),
];

/**
 * The texts of the products, from a parsed content/site.yml, every key checked — a missing one fails
 * the build, named.
 * @param {any} site content/site.yml, parsed (siteContent)
 * @returns {{ label: any, box: any, product: any }}
 */
export function productTexts(site) {
  const at = (key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), site);
  const missing = TEXT_KEYS.filter((key) => typeof at(key) !== 'string' || at(key).trim() === '');
  if (missing.length) throw new Error(`content: content/site.yml: ${missing.map((k) => `\`${k}\``).join(', ')} missing`);
  const wrong = Object.entries(site.product.manual?.fallback ?? {}).filter(([, v]) => typeof v !== 'string' || v.trim() === '');
  if (wrong.length) throw new Error(`content: content/site.yml: ${wrong.map(([k]) => `\`product.manual.fallback.${k}\``).join(', ')} must be a non-empty text`);
  manualContentOf(site);
  return { label: site.label, box: site.box, product: site.product };
}

/**
 * The options of shelfLabel and productPage in `lang`, a language of the site.
 * @param {string | undefined} root
 * @param {string} lang
 */
export const pageOptionsIn = (root, lang) => ({
  texts: productTexts(siteContent(root, lang)),
  statuses: catalogContent(root, lang).statuses,
  licences: licenseContent(root, lang),
});

/** A value and its unit. */
export const formatValue = (value, unit, t) => fill(t.value, { value: String(value), unit });

/** A factor (≥ 1, unrounded): one decimal, whole when that is 10 or more (9.96 → ×10, 9.94 → ×9.9). */
export const formatFactor = (factor, t) => {
  const tenth = factor.toFixed(1);
  return fill(t.factor, { factor: Number(tenth) >= 10 ? factor.toFixed(0) : tenth });
};

/** The address of the latest release of a product, or null. */
export const releaseUrl = (product) => (product.release ? `${product.repo}/releases/tag/${encodeURIComponent(product.release.tag)}` : null);

/**
 * The shelf label of a product: its name and its four data, always the same, in their order, each
 * `{ key, label, value }` (and `title`, the full name of the licence when it is known; `written`, a
 * status the site has no word for, as the sheet writes it).
 * @param {any} product a product of the built catalog
 * @param {ReturnType<typeof pageOptionsIn>} options
 */
export function shelfLabel(product, { texts: { label: t }, statuses, licences }) {
  const licence = productLicense(product, 'software', licences);
  return {
    name: product.name,
    fields: [
      { key: 'licence', label: t.licence, value: licence?.label ?? t.noLicence, title: licence?.title ?? null },
      { key: 'version', label: t.version, value: product.release?.tag ?? t.noRelease },
      { key: 'status', label: t.status, value: statusLabel(statuses, product.status), ...(Object.hasOwn(statuses, product.status) ? {} : { written: true }) },
      { key: 'price', label: t.price, value: t.amount },
    ],
  };
}

/** Whether a product without a release is still to come (`soon` of its status in content/catalog.yml). */
const isComing = (product, statuses) => !product.release && Object.hasOwn(statuses, product.status) && statuses[product.status].soon === true;

/** « Coming to a shelf near you », for a product still to come; null otherwise. */
export const soonText = (product, { texts, statuses }) => (isComing(product, statuses) ? texts.product.soon : null);

/**
 * The box of a product: its own poster (`own`), else the one the site draws, served at `src`
 * (src/lib/provisional-box.mjs); its alt text the sheet's `posterAlt` as written, for its own poster,
 * else the site's words — never the `posterAlt` of a poster the product lacks.
 * @returns {{ own: boolean, src: string | null, alt: unknown }}
 */
export function productBox(product, { texts: { box: t } }) {
  const view = { product: product.name };
  if (product.posterPath === null || product.posterPath === undefined) return { own: false, src: `/${provisionalBoxPath(product.slug)}`, alt: fill(t.provisional, view) };
  return { own: true, src: null, alt: product.posterAlt || fill(t.alt, view) };
}

/** Who wins a comparison, in words. */
const winsText = (comparison, product, t) =>
  comparison.winner === 'tie' ? t.tie : fill(t.wins, { name: comparison.winner === 'product' ? product.name : comparison.name });

/** The number of runs, in words: one, or several. */
const runsText = (runs, x) => fill(runs === 1 ? x.run : x.runs, { runs });

/** Where `written` goes in a text, until it is there: a character no text holds. */
const HOLE = '\u0000';
/**
 * A text of the site that holds words of a member, in pieces, `written` those of the member: the page says
 * their language apart. Together, they are the text.
 * @param {string} template
 * @param {Record<string, unknown>} view
 * @param {string} name the marker of the member's words
 * @returns {Array<{ text: string, written: boolean }>}
 */
const piecesOf = (template, view, name) =>
  fill(template, { ...view, [name]: HOLE })
    .split(HOLE)
    .flatMap((text, i) => [...(i ? [{ text: String(view[name]), written: true }] : []), { text, written: false }])
    .filter((p) => p.text);
const textOf = (pieces) => pieces.map((p) => p.text).join('');

/** The block of the measurements, or null. */
function measurementsOf(product, t) {
  const m = product.measurements;
  if (!m) return null;
  const x = t.measurements;
  const c = m.conditions;
  const conditions = piecesOf(x.conditions, { machine: c.machine, runs: runsText(c.runs, x), statistic: c.statistic }, 'statistic');
  const passes = piecesOf(x.passesValue, { runs: c.runs, statistic: c.statistic }, 'statistic');
  return {
    heads: [x.quantity, x.reference, fill(x.product, { product: product.name }), x.gap],
    rows: m.results.map((r) => ({
      quantity: r.quantity,
      protocol: r.protocol.url,
      reference: r.comparison ? fill(x.referenceValue, { name: r.comparison.name, value: formatValue(r.comparison.value, r.unit, t) }) : t.none,
      value: formatValue(r.value, r.unit, t),
      gap: r.comparison ? formatFactor(r.comparison.factor, t) : t.none,
      winner: r.comparison?.winner ?? null,
      wins: r.comparison ? winsText(r.comparison, product, t) : null,
    })),
    conditions: textOf(conditions),
    conditionsPieces: conditions,
    fields: [
      { key: 'commit', label: x.commit, value: c.commit },
      { key: 'passes', label: x.passes, value: textOf(passes), pieces: passes },
      { key: 'machine', label: x.machine, value: c.machine },
      { key: 'date', label: x.date, value: c.date },
    ],
    valid: x.valid,
    stamp: m.illustrative ? null : x.stamp,
    specimen: m.illustrative ? x.specimen : null,
    notice: m.illustrative ? x.illustrative : null,
  };
}

/**
 * The model of the page of `product`, its three optional data in the site's language, else in the
 * first language each is written in (productVariants gives the others).
 * @param {any} written a product of the built catalog
 * @param {ReturnType<typeof pageOptionsIn>} options
 */
export function productPage(written, options) {
  const { licences } = options;
  const t = options.texts.product;
  const product = inLanguage(written, SITE_LANG, SHEET_DATA);
  const software = productLicense(product, 'software', licences);
  const hardware = productLicense(product, 'hardware', licences);

  const vocabulary = manualContentOf({ product: t });
  const ids = vocabulary.tabs.map((x) => x.id);
  const lead = vocabulary.aboutTab ? ids.slice(0, ids.indexOf(vocabulary.aboutTab) + 1) : [];
  const manual = (manualTabs(product, ids) ?? []).map((x) => {
    const one = x.files.length === 1 ? x.files[0].lang : null;
    return {
      kind: 'manual',
      id: x.id,
      kicker: vocabulary.label,
      title: vocabulary.tabs.find((v) => v.id === x.id).title,
      langs: x.files.map((f) => f.lang),
      fallback: one !== null && one !== SITE_LANG ? (t.manual.fallback?.[one] ?? null) : null,
    };
  });
  const measurements = measurementsOf(product, t);
  const blocks = [
    product.installCommand && { kind: 'install', id: ANCHORS.install, title: t.install.title },
    ...manual.filter((b) => lead.includes(b.id)),
    measurements && { kind: 'measurements', id: ANCHORS.measurements, title: t.measurements.title },
    ...manual.filter((b) => !lead.includes(b.id)),
    product.fileStatus && { kind: 'fileStatus', id: ANCHORS.status, title: t.fileStatus.title },
  ].filter(Boolean);
  const copy = releaseUrl(product);

  return {
    information: t.information,
    name: product.name,
    tagline: product.tagline ?? null,
    details: [
      product.category && { key: 'category', label: t.category, value: product.category },
      // The full names of the licences, in sight; the shelf label has the short one of the first.
      software?.title && { key: 'software', label: t.software, value: software.title },
      hardware && { key: 'hardware', label: t.hardware, value: hardware.label, title: hardware.title },
    ].filter(Boolean),
    label: shelfLabel(product, options),
    copy: copy && { href: copy, text: t.copy, arrow: t.newTabArrow },
    soon: soonText(product, options),
    source: { href: product.repo, text: t.source, arrow: t.newTabArrow },
    contents: { label: fill(t.contents, { product: product.name }), links: blocks.map((b) => ({ href: `#${b.id}`, text: b.title })) },
    blocks,
    manual,
    install: product.installCommand ? { prompt: t.install.prompt, command: product.installCommand } : null,
    measurements,
    fileStatus: product.fileStatus && {
      heads: [t.fileStatus.state, t.fileStatus.item],
      entries: product.fileStatus.map((e) => ({ state: e.state, label: t.fileStatus.states[e.state], text: e.text })),
    },
  };
}

/**
 * The models of the page per language — those of the site's texts and those `fields` (some of the
 * three optional data) are written in, in that order: each the page as a reader of that language reads it.
 * @param {any} product a product of the built catalog
 * @param {(lang: string) => ReturnType<typeof pageOptionsIn>} optionsIn the options, in a language of the site
 * @param {readonly string[]} [fields]
 * @returns {Array<{ lang: string, page: ReturnType<typeof productPage> }>}
 */
export function productVariants(product, optionsIn, fields = SHEET_DATA) {
  const langs = withSiteLangs(pageLangs(fields.map((k) => product[k])));
  return langs.map((lang) => ({ lang, page: productPage(inLanguage(product, lang, SHEET_DATA), optionsIn(siteLangOf(lang))) }));
}
