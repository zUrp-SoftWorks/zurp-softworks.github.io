// SOURCE: zurp-astronomics-site — reads content/: the texts and short data of the site and of the README kit (YAML, Markdown, Mustache markers)
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active
// REVISED: 2026-10-06 (ticket #66) — content/licences/ is gone: a product's licence is its repository's
//   LICENSE, as GitHub detects it (src/lib/license-stamp.mjs); the site holds no licence rule of its own
// REVISED: 2026-10-06 (ticket #72) — content/catalog.yml lists no products any more: the site
//   publishes the products it discovers in the organisation's repositories (zurp-o-matic/catalog/)
// REVISED: 2026-10-06 (ticket #75) — content/licences.yml (licenseContent): the vocabulary of the two
//   licences of a product, software and hardware — badges, the titles of the hardware
//   licences. Still no licence of a product here: each one is its repository's file
//
// THE RULE (the human's, ticket #49): a fixed structure on one side (src/, scripts/), the resources
// on the other — content/, at the repository root. Every text meant for a reader (prose, titles, link
// texts, labels, alt / title / aria-label, meta, the README templates) is in
// content/, and the code only places it. content/README.md says what is where.
//
// Plain JavaScript, so that the site (Astro), the scripts that run after the build
// (scripts/check-dist.mjs) and the tests read content/ through the SAME
// functions.
//
// HERE, the texts a page places: those of content/site.yml, a prose, a template filled. Beside it, one file for
// each other role: the files themselves (content-files.mjs), the languages of the texts (translations.mjs), the
// vocabularies of the catalog and of the manuals (vocabulary.mjs).
//
// FORMATS
//   *.yml   short data (js-yaml);
//   *.md    prose and templates. A YAML front matter (`---` … `---`, the file's own header) opens
//           every one of them and is never part of the text. Markers `{{…}}` are filled by Mustache
//           (logic-less: values, `{{#list}}…{{/list}}` loops and `{{^x}}…{{/x}}` when-absent blocks,
//           no code); prose is then rendered by markdown-it (CommonMark, inline HTML allowed, no
//           typographic substitution: the text comes out as written).

import Mustache from 'mustache';
import MarkdownIt from 'markdown-it';
import { CONTENT_DIR, readFile } from './content-files.mjs';
import { SITE_LANG, SITE_LANGS } from './languages.mjs';
import { SHOWN_PROSE, readYamlIn } from './translations.mjs';

const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * A Markdown file of content/, without its front matter (and the blank lines right after it).
 * The rest is returned as written, trailing newline included: a template keeps its exact layout.
 * In another language of the site than English (`lang`), a prose a page shows (SHOWN_PROSE): its
 * file of content/<lang>/.
 */
export function readMarkdown(rel, root, lang = SITE_LANG) {
  if (lang !== SITE_LANG && !(SITE_LANGS.includes(lang) && SHOWN_PROSE.includes(rel))) {
    throw new Error(`content: ${CONTENT_DIR}/${rel} is not a prose the site shows in ${JSON.stringify(lang)} (SHOWN_PROSE, SITE_LANGS)`);
  }
  const text = readFile(lang === SITE_LANG ? rel : `${lang}/${rel}`, root);
  if (!FRONT_MATTER.test(text)) throw new Error(`content: ${CONTENT_DIR}/${rel} has no front matter (--- … ---)`);
  return text.replace(FRONT_MATTER, '').replace(/^(?:[ \t]*\r?\n)+/, '');
}

/**
 * Fills the Mustache markers of `template` with `view`. `escape` is what `{{x}}` applies (default:
 * nothing — the text is Markdown, rendered and escaped afterwards); `{{{x}}}` is never escaped.
 */
export function fill(template, view = {}, { escape = (s) => String(s) } = {}) {
  return Mustache.render(template, view, {}, { escape });
}

const markdown = new MarkdownIt({ html: true, linkify: false, typographer: false });
// An HTML entity is written out as the author wrote it (`10&nbsp;million` stays `&nbsp;`, not the
// raw U+00A0 character markdown-it would decode it to: the same text, but invisible in the page
// source). That needs the entity tokens kept apart from the text around them (core rule
// `text_join` off) and rendered by hand; a backslash escape (`\*`) renders its character, escaped.
markdown.core.ruler.disable('text_join');
markdown.renderer.rules.text_special = (tokens, idx) =>
  tokens[idx].info === 'entity' ? tokens[idx].markup : markdown.utils.escapeHtml(tokens[idx].content);

/** One paragraph of Markdown as inline HTML (no <p> around it: the page places it). */
function inlineMarkdown(text) {
  return markdown.renderInline(text.trim());
}

/**
 * One paragraph of Markdown as inline HTML, each sentence in a <span class="sentence"> the page may keep
 * whole; a blank between two, so that the text without its tags is the one content/ writes. A mark (a
 * link, an emphasis) holds inside one sentence.
 */
export function sentenceSpans(text) {
  return text.trim().split(/(?<=[.!?…])[ \t\r\n]+/).map((s) => `<span class="sentence">${inlineMarkdown(s)}</span>`).join(' ');
}

/**
 * content/site.yml: the site's name, tagline, description, signature, titles, labels and alt texts — in `lang`, a
 * language of the site (readYamlIn; English by default).
 * `signature` comes back filled (its `{{name}}` / `{{affiliation}}` markers: one source for the
 * affiliation).
 */
export function siteContent(root, lang = SITE_LANG) {
  const site = readYamlIn('site.yml', root, lang);
  return { ...site, signature: fill(site.signature, siteView(site)) };
}

/** The site-wide markers of content/site.yml's texts: `{{name}}`, `{{affiliation}}`. */
const siteView = (site) => ({ name: site.name, affiliation: site.affiliation });
