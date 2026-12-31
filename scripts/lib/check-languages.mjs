// A page of dist/ as a reader of one language sees it (zurp-o-matic 7ec8e70): what the post-build guards
// check of a page that holds a content in several languages — each in a group of the engine's
// mechanism of languages (zurp-o-matic/lang/page.mjs: an element `data-lang-group`, its versions its
// children marked `lang`, every one but the one shown without JavaScript `data-lang-off`) — is checked
// once per language of the page, on the page reduced to what that reader sees: each group replaced by
// its version of that language, else by the version it shows without JavaScript, as the mechanism
// shows it; each attribute written by language (`data-lang-attrs`: an alt text, an aria-label) set
// to its value in that language, else in English, else its first, as the mechanism sets it. The
// guards of a part (scripts/lib/check-page.mjs, check-manual.mjs)
// then read one version of it, as on a page written once.
//
// EVERY PAGE HOLDS TWO LANGUAGES at least (ticket #62): the site's own texts are written in each
// language of the site (src/lib/languages.mjs, SITE_LANGS; content/ and content/fr/), so every page
// holds them all, and the mechanism with them (langPageProblems): in its head, after its <title>, the
// engine's <style> and its inline <script> — no `src`, no request: every language is in the page —,
// given the languages of the page and English as the default; the button, a native <button> per
// language in a named <nav>, offering every language of the page; each group, a version per language it names, English (else its first)
// the one shown without JavaScript. A page that misses a language of the site fails.
//
// NO FRENCH WITHOUT JAVASCRIPT (noScriptProblems, ticket #62): without JavaScript a reader sees each
// group in English — its other versions hidden by the engine's <style> (`data-lang-off`) —, each
// attribute in English (its first language without it), and `<html lang="en">`; a content only a member writes in another language
// (a tab of a manual written in French only) is outside the groups, and shows as written.
//
// Pure functions on the HTML, read as a tree (html.mjs), tested by test/languages.test.mjs.

import { LANG_ATTRIBUTES, LANG_BOOT, LANG_STYLE, shownLang } from '../../zurp-o-matic/lang/page.mjs';
import { SITE_LANG, SITE_LANGS } from '../../src/lib/languages.mjs';
import { descendants, elementsWith, outermost, pathOf, textIn, treeOf } from './html.mjs';

/** The languages a group names. */
const namedBy = (group) => group.attrs[LANG_ATTRIBUTES.group].split(/\s+/).filter(Boolean);

/**
 * The languages of the groups of `html`, in the order they first appear (none: a page written once).
 * @param {string} html
 * @returns {string[]}
 */
export function pageLanguages(html) {
  const langs = [];
  for (const g of outermost(html, LANG_ATTRIBUTES.group)) for (const lang of namedBy(g)) if (!langs.includes(lang)) langs.push(lang);
  return langs;
}

/** An attribute's value as the HTML writes it, its entities read. */
const decode = (v) => v.replace(/&quot;|&#34;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** A value written in an attribute: its HTML special characters escaped. */
const encode = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The attributes of an element written by language (`data-lang-attrs`): each attribute → its value per
 * language; null when it has none, or when it does not read.
 * @returns {Record<string, Record<string, string>> | null}
 */
export function langAttrsOf(el) {
  if (!(LANG_ATTRIBUTES.values in el.written)) return null;
  try {
    return JSON.parse(decode(el.written[LANG_ATTRIBUTES.values].value));
  } catch {
    return null;
  }
}

/** The value of an attribute written by language for a reader of `lang`: that language, else English, else the first (the mechanism's rule). */
const attrIn = (values, lang) => (Object.hasOwn(values, lang) ? values[lang] : Object.hasOwn(values, SITE_LANG) ? values[SITE_LANG] : Object.values(values)[0]);

/** The languages the attributes of `html` are written in and no group is: an alt text may be all a page shows in a language. */
export function attributeLanguages(html) {
  const grouped = pageLanguages(html);
  const written = descendants(treeOf(html)).flatMap((n) => Object.values(langAttrsOf(n) ?? {}).flatMap(Object.keys));
  return [...new Set(written)].filter((lang) => !grouped.includes(lang));
}

/** `html` with each attribute written by language set to its value for a reader of `lang`, as the mechanism sets it. */
function attributesInLanguage(html, lang) {
  let out = '';
  let pos = 0;
  for (const el of descendants(treeOf(html))) {
    const set = Object.entries(langAttrsOf(el) ?? {}).map(([attr, byLang]) => {
      // An attribute the element has not is written after the name of its tag.
      const { at, end } = el.written[attr] ?? { at: el.at + 1 + el.tag.length, end: el.at + 1 + el.tag.length };
      return { at, end, text: `${at === end ? ' ' : ''}${attr}="${encode(attrIn(byLang, lang))}"` };
    });
    for (const { at, end, text } of set.sort((a, b) => a.at - b.at)) {
      out += html.slice(pos, at) + text;
      pos = end;
    }
  }
  return out + html.slice(pos);
}

/**
 * `html` as a reader of `lang` sees it: each group replaced by the inner HTML of its version in `lang`
 * — else of its version shown without JavaScript (no `data-lang-off`), else by nothing —, the groups
 * in that version read the same way; each attribute written by language set to its value in `lang`.
 * @param {string} html
 * @param {string} lang
 * @returns {string}
 */
export function pageInLanguage(html, lang) {
  return attributesInLanguage(groupsInLanguage(treeOf(html), lang), lang);
}

/** The inner HTML of `el`, each group in it replaced by its version for a reader of `lang` (pageInLanguage), down the groups it holds. */
function groupsInLanguage(el, lang) {
  let out = '';
  let pos = el.open;
  for (const g of outermost(el, LANG_ATTRIBUTES.group)) {
    const versions = outermost(g, 'lang');
    const pick = versions.find((v) => v.attrs.lang === lang) ?? versions.find((v) => !(LANG_ATTRIBUTES.off in v.attrs));
    out += el.html.slice(pos, g.at) + (pick ? groupsInLanguage(pick, lang) : '');
    pos = g.end;
  }
  return out + el.html.slice(pos, el.close);
}

/**
 * The problems `check(html)` finds on `html` read in each of its languages (once, as it is, without a
 * group), each said with the language it was found in.
 * @param {string} html
 * @param {(html: string, lang: string | null) => string[]} check
 * @returns {string[]}
 */
export function problemsInEachLanguage(html, check) {
  const langs = pageLanguages(html);
  if (!langs.length) return check(html, null);
  return [...new Set([...langs, ...attributeLanguages(html)].flatMap((lang) => check(pageInLanguage(html, lang), lang).map((p) => `${p} (read in ${lang})`)))];
}

/** Whether `el` is in the head of its page. */
const inHead = (el) => pathOf(el).some((n) => n.tag === 'head');

/**
 * The problems of the engine's mechanism of languages on a page (above): its head, its button, its
 * groups — or their absence on a page that holds fewer than two languages.
 * @param {string} html a page of dist/
 * @param {string} where the page, for the messages
 * @returns {string[]}
 */
export function langPageProblems(html, where) {
  const problems = [];
  const langs = pageLanguages(html);
  const boot = `(${LANG_BOOT})(window, `;
  const nodes = descendants(treeOf(html));
  const mechanism = nodes.filter((n) => n.tag === 'script' && n.inner.startsWith(boot));
  const styles = nodes.filter((n) => n.tag === 'style' && n.inner === LANG_STYLE);
  const choices = nodes.filter((n) => LANG_ATTRIBUTES.choice in n.attrs);

  // Every page holds the site's texts in each language of the site (ticket #62).
  const missing = SITE_LANGS.filter((l) => !langs.includes(l));
  if (missing.length) problems.push(`${where}: holds ${JSON.stringify(langs)}, no version in ${missing.join(', ')}: every page holds the site's texts in each language of the site (${SITE_LANGS.join(', ')})`);
  if (langs.length < 2) {
    problems.push(`${where}: holds ${langs.length} language(s): every page holds two at least, the mechanism and the button with them`);
    return problems;
  }
  langs.push(...attributeLanguages(html));

  // The head: the <title>, then the style, then the inline script, each once.
  const title = nodes.find((n) => n.tag === 'title' && inHead(n));
  const placed = (n) => inHead(n) && n.at > (title?.at ?? -1);
  if (!title) problems.push(`${where}: holds ${langs.join(', ')} and its head has no <title>`);
  if (styles.length !== 1 || !placed(styles[0])) problems.push(`${where}: holds ${langs.join(', ')}: expected the engine's <style> (LANG_STYLE) once in its head, after its <title> (${styles.length} found)`);
  if (mechanism.length !== 1 || !placed(mechanism[0])) {
    problems.push(`${where}: holds ${langs.join(', ')}: expected the engine's inline <script> (LANG_BOOT) once in its head, after its <title> (${mechanism.length} found)`);
  } else {
    const [script] = mechanism;
    if ('src' in script.attrs) problems.push(`${where}: the script of the languages has a src: it is inline, it makes no request`);
    let cfg = null;
    try {
      cfg = JSON.parse(script.inner.slice(boot.length).replace(/\);\s*$/, ''));
    } catch {
      problems.push(`${where}: the configuration of the script of the languages does not read`);
    }
    if (cfg) {
      const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
      if (!Array.isArray(cfg.langs) || !same(cfg.langs, langs)) problems.push(`${where}: the script of the languages is given ${JSON.stringify(cfg.langs)}, the page holds ${JSON.stringify(langs)}`);
      if (cfg.defaultLang !== SITE_LANG) problems.push(`${where}: the script of the languages is given the default ${JSON.stringify(cfg.defaultLang)}, the site's is ${JSON.stringify(SITE_LANG)}`);
    }
  }

  // The button: a native <button> per language of the page, in a <nav> named for screen readers
  // (scripts/lib/check-page.mjs, frameProblems, holds it to one), offering every language of the page.
  const navs = outermost(html, 'data-langs');
  for (const nav of navs.length ? navs : [treeOf(html)]) {
    const said = elementsWith(nav, LANG_ATTRIBUTES.choice).map((c) => c.attrs[LANG_ATTRIBUTES.choice]);
    if (JSON.stringify([...said].sort()) !== JSON.stringify([...langs].sort())) problems.push(`${where}: the choices of language are ${JSON.stringify(said)}, the page holds ${JSON.stringify(langs)}`);
  }
  for (const c of choices) {
    const name = c.attrs[LANG_ATTRIBUTES.choice];
    if (c.tag !== 'button' || (c.attrs.type ?? '').toLowerCase() !== 'button') problems.push(`${where}: the choice of ${name} is a <${c.tag}>${c.tag === 'button' ? ` of type ${JSON.stringify(c.attrs.type ?? null)}` : ''}, expected a <button type="button"> (a tab stop, Enter and Space)`);
    if (!textIn(c) && !(c.attrs['aria-label'] ?? '').trim()) problems.push(`${where}: the choice of ${name} has no name (no text, no aria-label)`);
    if (!['true', 'false'].includes(c.attrs['aria-pressed'])) problems.push(`${where}: the choice of ${name} has no aria-pressed`);
  }
  if (!navs.length || navs.some((nav) => nav.tag !== 'nav' || !(nav.attrs['aria-label'] ?? '').trim()) || choices.some((c) => !navs.some((nav) => pathOf(c).includes(nav)))) {
    problems.push(`${where}: the choices of language are not in <nav data-langs> named by its aria-label`);
  }

  // Each group: a version per language it names, as its children; the one shown without JavaScript English, else its first.
  for (const g of elementsWith(html, LANG_ATTRIBUTES.group)) {
    const named = namedBy(g);
    const versions = outermost(g, 'lang');
    const at = `${where}: the group ${JSON.stringify(named.join(' '))}`;
    if (JSON.stringify(versions.map((v) => v.attrs.lang)) !== JSON.stringify(named)) problems.push(`${at} holds the versions ${JSON.stringify(versions.map((v) => v.attrs.lang))}`);
    if (g.text || g.children.some((n) => !versions.includes(n))) problems.push(`${at} holds something else than its versions`);
    const shown = versions.filter((v) => !(LANG_ATTRIBUTES.off in v.attrs)).map((v) => v.attrs.lang);
    const want = named.length ? shownLang(named, SITE_LANG) : null;
    if (JSON.stringify(shown) !== JSON.stringify(want === null ? [] : [want])) problems.push(`${at} shows ${JSON.stringify(shown)} without JavaScript, expected ${JSON.stringify(want)}`);
  }
  return problems;
}

/**
 * The problems of a page read without JavaScript (NO FRENCH WITHOUT JAVASCRIPT, above): the engine's
 * <style> in its head, which hides every version marked `data-lang-off` until the script runs —
 * without it, every version shows —; `<html lang>` the site's language; in each group that has an
 * English version, that version the one shown (no `data-lang-off`) and every other marked
 * `data-lang-off`; each attribute written by language, served in English, or in its first language without it.
 * @param {string} html a page of dist/
 * @param {string} where the page, for the messages
 * @returns {string[]}
 */
export function noScriptProblems(html, where) {
  const problems = [];
  const nodes = descendants(treeOf(html));
  if (!nodes.some((n) => n.tag === 'style' && inHead(n) && n.inner === LANG_STYLE)) problems.push(`${where}: its head has not the engine's <style> (LANG_STYLE): without JavaScript, every version of every group shows, French with English`);
  const lang = nodes.find((n) => n.tag === 'html')?.attrs.lang ?? null;
  if (lang !== SITE_LANG) problems.push(`${where}: <html lang=${JSON.stringify(lang)}>, expected ${JSON.stringify(SITE_LANG)}: the page without JavaScript is in English`);
  for (const g of elementsWith(html, LANG_ATTRIBUTES.group)) {
    const named = namedBy(g);
    if (!named.includes(SITE_LANG)) continue;
    const versions = outermost(g, 'lang');
    const shown = versions.filter((v) => !(LANG_ATTRIBUTES.off in v.attrs));
    const said = textIn(g).slice(0, 80);
    if (shown.length !== 1 || shown[0].attrs.lang !== SITE_LANG) problems.push(`${where}: the group ${JSON.stringify(named.join(' '))} (« ${said} ») shows ${JSON.stringify(shown.map((v) => v.attrs.lang))} without JavaScript, expected its English version alone`);
  }
  for (const el of nodes) {
    const values = langAttrsOf(el);
    if (LANG_ATTRIBUTES.values in el.attrs && !values) {
      problems.push(`${where}: a <${el.tag}>'s ${LANG_ATTRIBUTES.values} does not read`);
      continue;
    }
    for (const [attr, byLang] of Object.entries(values ?? {})) {
      const served = decode(el.written[attr]?.value ?? '');
      const want = attrIn(byLang, SITE_LANG);
      if (served !== want) problems.push(`${where}: a <${el.tag}>'s ${attr} is ${JSON.stringify(served)} without JavaScript, expected its ${Object.hasOwn(byLang, SITE_LANG) ? 'English' : 'first'} ${JSON.stringify(want)}`);
    }
  }
  return problems;
}
