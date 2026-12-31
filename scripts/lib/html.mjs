// A page of dist/, or a part of one, read as a tree: the one reader of the HTML of the guards, without a
// browser. What a check asks of a page — an element by its attribute, a text, a script, a comment — it asks of
// this tree, so that two checks never understand the same page differently.
//
// Every element knows where it stands in the text it was read from (`at`, `open`, `close`, `end`): what a check
// takes out of a page, or changes in it, it does there (check-languages.mjs, check-fonts.mjs).
//
// The value of an attribute, and a text, are read as the engine's guard reads them (attributesOf, textOf of
// zurp-o-matic/install/check-dist.mjs): entities decoded, blanks folded.

import { textOf } from './check-install.mjs';
import { readLately, readOnce } from './keep.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const ATTRIBUTE = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

/** An element of a page, or its root (`#root`). */
class Element {
  /** What it holds, in its order: its elements, and its own texts as written, each `{ text, at }`. */
  content = [];
  /** Its own texts, its children's left out. That of a script or a style is not read: `inner` has it. */
  text = '';

  constructor(html, tag, at, open, parent) {
    this.html = html;
    this.tag = tag;
    /** Its attributes: names in lower case, values as read (textOf). */
    this.attrs = {};
    /** Each attribute as written: `value`, and where it stands in `html`, from its name to its end. */
    this.written = {};
    this.children = [];
    this.parent = parent;
    /** Where its opening tag begins and ends, where its closing tag begins and ends. */
    Object.assign(this, { at, open, close: open, end: open });
  }

  /** What it holds, as written. */
  get inner() {
    return this.html.slice(this.open, this.close);
  }
}

/** Gives `el` the attributes of `text`, which stands at `from` in its page. */
function readAttributes(el, text, from) {
  for (const m of text.matchAll(ATTRIBUTE)) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    el.attrs[name] = textOf(value);
    el.written[name] = { value, at: from + m.index, end: from + m.index + m[0].length };
  }
}

/**
 * The tree of `html`, under a root of tag `#root`, which holds its comments too (`comments`, each `{ text, at }`,
 * as written). It is the caller's own: it may change it.
 * @param {string} html
 */
export function parseHtml(html) {
  const root = Object.assign(new Element(html, '#root', 0, 0, null), { close: html.length, end: html.length, comments: [] });
  let node = root;
  let at = 0;
  /** Leaves the elements open under `el`, and it, at a closing tag that goes from `close` to `end`. */
  const leave = (el, close, end) => {
    for (; node !== el; node = node.parent) Object.assign(node, { close, end: close });
    Object.assign(el, { close, end });
    node = el.parent;
  };
  const texts = (until) => {
    const text = html.slice(at, until);
    if (text) node.content.push({ text, at });
    if (text.trim()) node.text = `${node.text} ${text}`;
  };
  const re = /<!--[\s\S]*?-->|<!(?:[^>]*)>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    texts(m.index);
    at = re.lastIndex;
    if (!m[2]) {
      if (m[0].startsWith('<!--')) root.comments.push({ text: m[0], at: m.index });
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      let open = node;
      while (open && open.tag !== tag) open = open.parent;
      if (open?.parent) leave(open, m.index, re.lastIndex);
      continue;
    }
    const el = new Element(html, tag, m.index, re.lastIndex, node);
    readAttributes(el, m[3], m.index + 1 + m[2].length);
    node.children.push(el);
    node.content.push(el);
    if (RAW.has(tag)) {
      const end = html.slice(re.lastIndex).search(new RegExp(`</${tag}`, 'i'));
      re.lastIndex = end < 0 ? html.length : re.lastIndex + end;
      at = re.lastIndex;
      node = el;
    } else if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) node = el;
  }
  texts(html.length);
  while (node !== root) leave(node, html.length, html.length);
  for (const el of descendants(root)) if (el.text) el.text = textOf(el.text);
  return root;
}

const pageTree = readLately(parseHtml);
/** The tree of a text, shared by all who read it: not to be changed. An element is given back as it is. */
export const treeOf = (source) => (typeof source === 'string' ? pageTree(source) : source);

/** Every element under `node`, in the document's order. */
export function descendants(node) {
  const out = [];
  const walk = (n) => {
    for (const c of n.children) {
      out.push(c);
      walk(c);
    }
  };
  walk(node);
  return out;
}

/** An element from the root of the page: its ancestors, the element last. */
export function pathOf(el) {
  const path = [];
  for (let n = el; n && n.tag !== '#root'; n = n.parent) path.unshift(n);
  return path;
}

/**
 * Every element of a page, or of an element of one, that carries the attribute `name` — and, when given, the
 * value `value` —, in the document's order. Shared: not to be changed.
 * @param {string | Element} source
 * @param {string} name
 * @param {string} [value]
 */
export const elementsWith = (source, name, value) => descendants(treeOf(source)).filter((n) => name in n.attrs && (value === undefined || n.attrs[name] === value));

/** The elements [name] of a page, or of an element of one, that are in no other one. */
export const outermost = (source, name) => treeOf(source).children.flatMap((n) => (name in n.attrs ? [n] : outermost(n, name)));

/** The words of a member in a sentence of the site ([data-written], src/components/Pieces.astro): no blank between them and the rest. */
const PIECE = 'data-written';
/**
 * The whole text of an element, in its order, a blank for each tag in it; without what `apart` says yes to.
 * @param {string | Element} source
 * @param {(el: Element) => boolean} [apart]
 */
export function textIn(source, apart = () => false) {
  const read = (el) => el.content.map((c) => ('tag' in c ? (apart(c) ? ' ' : PIECE in c.attrs ? read(c) : ` ${read(c)} `) : c.text)).join('');
  return textOf(read(treeOf(source)));
}

const classesIn = readOnce((text) => text.split(/\s+/).filter(Boolean));
export const classesOf = (el) => classesIn(el.attrs.class ?? '');

/** How an element is named in a message: its tag, its classes but Astro's, its data attributes. */
export function nameOf(el) {
  const classes = classesOf(el).filter((c) => !/^astro-/.test(c)).map((c) => `.${c}`).join('');
  const data = Object.entries(el.attrs)
    .filter(([k]) => k.startsWith('data-') && !k.startsWith('data-astro') && k !== 'data-lang-attrs')
    .map(([k, v]) => (v ? `[${k}="${v}"]` : `[${k}]`))
    .join('');
  return `<${el.tag}${classes}${data}>`;
}

/** The stylesheets a page links, by the address it writes, in its order: a browser reads no other. */
export const linkedSheets = (html) => descendants(treeOf(html)).filter((n) => n.tag === 'link' && /(^|\s)stylesheet(\s|$)/i.test(n.attrs.rel ?? '')).map((n) => n.attrs.href ?? '');

/** The selector inlineStyles gives a style="" attribute: whose it is, it does not say. */
export const ANY_STYLED = '[style]';

/** The CSS a page carries itself: its <style> elements, then its style="" attributes. */
export function inlineStyles(html) {
  const nodes = descendants(treeOf(html));
  return [...nodes.filter((n) => n.tag === 'style').map((n) => n.inner), ...nodes.filter((n) => 'style' in n.attrs).map((n) => `${ANY_STYLED}{${n.attrs.style}}`)].join('\n');
}

export { textOf };
