// The CSS of a page of dist/ read without a browser: the rules of a stylesheet, the selectors, the cascade
// and what it gives an element of the page (its tree: html.mjs), the colours. The guards of the styles stand on
// it, whatever the design is: they read what the CSS says, not a class nor a measure of today's drawing.
//
// What it does not know: the layout. An element laid over another one by its position is read on the
// ground of its ancestors. How wide a container is, which a @container query asks, is the layout's too: what
// is inside one is read at every width the container may have on a screen, from nothing to the whole screen,
// that its queries tell apart (readingsOf), two containers of a page as wide as each other. Of a query, only
// the widths are read: anything else it asks is taken as holding.
//
// What is read twice is kept (keep.mjs): the rules of a stylesheet, by its whole text, and what a value or a
// selector says, by its own. What an element is given is kept by one cascade alone (cascadeOf): a page may be
// changed, then read by another.

import { ANY_STYLED, classesOf, descendants, pathOf } from './html.mjs';
import { readLately, readOnce } from './keep.mjs';

// --- The CSS -------------------------------------------------------------------------------------

/** `text` split on `sep` outside of quotes, parentheses and brackets. */
export function splitTop(text, sep) {
  const out = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === sep && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Offset of the `}` closing the block opened at `open` (a `{`), quotes and comments-free text. */
function closing(css, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return css.length;
}

const IMPORTANT = /\s*!\s*important\s*$/i;
/** A declaration as it is read: `important` when it is written so, which its value no longer says. */
const declarationOf = (property, value) => ({ property: property.toLowerCase(), value: value.replace(IMPORTANT, '').trim(), important: IMPORTANT.test(value) });

/**
 * The style rules of a stylesheet: each with its selectors and its declarations, through the
 * conditional at-rules (@media, @supports, @layer, @container); @keyframes (keyframesOf) and
 * @font-face are not rules of an element and are left out.
 * Each rule carries `at`, the preludes of the at-rules it sits in, outermost first (empty at the top).
 * Shared by all who read `css`: not to be changed.
 * @param {string} css
 * @returns {Array<{ selectors: string[], declarations: Array<{ property: string, value: string, important: boolean }>, at: string[] }>}
 */
export const cssRules = readLately((css) => rulesIn(css, []));

/** cssRules, of a part of a stylesheet inside the at-rules `at`. */
function rulesIn(css, at) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    // A statement at-rule (@import …;) before the block belongs to nothing.
    const prelude = text.slice(i, open).split(';').pop().trim();
    const end = closing(text, open);
    const body = text.slice(open + 1, end);
    if (prelude.startsWith('@')) {
      if (/^@(media|supports|layer|container|scope|document)\b/i.test(prelude)) rules.push(...rulesIn(body, [...at, prelude.replace(/\s+/g, ' ')]));
    } else {
      const declarations = splitTop(body, ';')
        .map((d) => d.match(/^([-\w]+)\s*:\s*([\s\S]*)$/))
        .filter(Boolean)
        .map(([, property, value]) => declarationOf(property, value));
      rules.push({ selectors: splitTop(prelude, ','), declarations, at });
    }
    i = end + 1;
  }
  return rules;
}

/**
 * The @keyframes of a stylesheet, wherever they stand, in its order: each its name and its frames, one
 * for each offset (`at`, 0 to 1), from the first to the last.
 * @param {string} css
 * @returns {Array<{ name: string, frames: Array<{ at: number, declarations: Array<{ property: string, value: string }> }> }>}
 */
export function keyframesOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...text.matchAll(/@(?:-\w+-)?keyframes\s+([^\s{]+)\s*(?=\{)/gi)].map((m) => {
    const open = m.index + m[0].length;
    const offset = (s) => (/^from$/i.test(s) ? 0 : /^to$/i.test(s) ? 1 : parseFloat(s) / 100);
    const frames = rulesIn(text.slice(open + 1, closing(text, open)), []).flatMap((r) => r.selectors.map((s) => ({ at: offset(s), declarations: r.declarations })));
    return { name: m[1].replace(/["']/g, ''), frames: frames.sort((a, b) => a.at - b.at) };
  });
}

/** A length of a media query, in px (an em or a rem is 16 px). */
const mediaPx = (n, unit) => parseFloat(n) * (/^r?em$/i.test(unit) ? 16 : 1);

/** Whether the comparison `a op b` holds. */
const compare = (a, op, b) => (op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : a === b);
const flip = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '=': '=' };

/**
 * Whether the media query list `query` (what follows @media) matches a screen `width` px wide: its
 * widths read (min-width, max-width, and the range syntax), its other features taken as holding,
 * `print` never.
 */
export function mediaMatches(query, width) {
  return splitTop(query, ',').some((q) => {
    let s = q.trim().toLowerCase();
    const not = /^not\s/.test(s);
    s = s.replace(/^(not|only)\s+/, '');
    let ok = !/^print\b/.test(s);
    for (const [, feature] of s.matchAll(/\(([^()]*)\)/g)) {
      const f = feature.trim();
      const range = f.match(/^(min|max)-width\s*:\s*([\d.]+)(px|r?em)$/);
      if (range) {
        const v = mediaPx(range[2], range[3]);
        ok &&= range[1] === 'min' ? width >= v : width <= v;
        continue;
      }
      const parts = f.split(/\s*(<=|>=|<|>|=)\s*/);
      if (parts.includes('width') && parts.length >= 3) {
        const i = parts.indexOf('width');
        const len = (t) => {
          const x = t?.match(/^([\d.]+)(px|r?em)$/);
          return x ? mediaPx(x[1], x[2]) : null;
        };
        if (i >= 2) {
          const v = len(parts[i - 2]);
          if (v !== null) ok &&= compare(width, flip[parts[i - 1]], v);
        }
        if (i + 2 < parts.length) {
          const v = len(parts[i + 2]);
          if (v !== null) ok &&= compare(width, parts[i + 1], v);
        }
      }
    }
    return not ? !ok : ok;
  });
}

const ofMedia = (prelude) => /^@media\b/i.test(prelude);
/** Whether the @media among the at-rules `at` match a screen `width` px wide; a reduced motion is taken as not asked for. */
const mediaApply = (at, width) => at.every((prelude) => !ofMedia(prelude) || mediaMatches(prelude.replace(/^@media\s*/i, ''), width));

/** The @container among the at-rules `at`: each the name it asks for (null: any container) and its query. */
const containersIn = readOnce((preludes) =>
  preludes.split('\n').flatMap((prelude) => {
    const m = prelude.match(/^@container\s*(?:(?!not\b|style\(|scroll-state\()([-\w]+)\s*(?=\(|not\b|style\(|scroll-state\(|$))?(.*)$/i);
    return m ? [{ name: m[1] ?? null, query: m[2].replace(/\binline-size\b/gi, 'width') }] : [];
  }),
);
/** Whether every @container among the at-rules `at` holds in a container `room` px wide. */
const containersHold = (at, room) => containersIn(at.join('\n')).every(({ query }) => !query || mediaMatches(query, room));

/** Each length the queries `texts` write, in whole px, with the pixel on each side of it. */
const edgesOf = (texts) =>
  [...new Set(texts)].flatMap((text) =>
    [...text.matchAll(/([\d.]+)(px|r?em)\b/gi)].flatMap(([, n, unit]) => {
      const v = mediaPx(n, unit);
      return [Math.floor(v) - 1, Math.floor(v), Math.ceil(v), Math.ceil(v) + 1];
    }),
  );

/**
 * The widths of screen a page is read at: 320 and 390 px, and each width of a media query of the CSS from
 * 320 px up, with the pixel on each side of it, so that every set of rules is read.
 * @param {string} css
 * @returns {number[]}
 */
export function widthsOf(css) {
  return [...new Set([320, 390, ...edgesOf(cssRules(css).flatMap((r) => r.at.filter(ofMedia))).filter((w) => w >= 320)])].sort((a, b) => a - b);
}

/**
 * The widths of widthsOf, those at which the same @media apply together, each group in their order, the
 * groups in that of their first: outside of a container, the cascade gives an element the same at every
 * width of a group.
 * @param {string} css
 * @returns {number[][]}
 */
export const widthGroupsOf = readLately((css) => {
  const preludes = [...new Set(cssRules(css).flatMap((r) => r.at).filter(ofMedia))];
  return [...Map.groupBy(widthsOf(css), (width) => preludes.map((prelude) => Number(mediaApply([prelude], width))).join('')).values()];
});

/**
 * How a page is read, once for each set of rules that apply together. A view is a screen `width` px wide,
 * and a container in it `room` px wide, no wider than the screen; the views of a reading are all given the
 * same by the cascade, so that a check that reads nothing of the width but by the cascade reads the first
 * alone. What is in no container is read in the readings that are not `inside`, one for each group of
 * widthGroupsOf; what is in one (the `inside` of cascadeOf) in the others, one for each set of @container that
 * may hold together there.
 * @param {string} css
 * @returns {Array<{ inside: boolean, views: Array<{ width: number, room: number }> }>}
 */
export const readingsOf = readLately((css) => {
  const ats = [...new Map(cssRules(css).filter((r) => r.at.length).map((r) => [r.at.join('\n'), r.at])).values()];
  const rooms = [1, ...edgesOf(ats.flatMap((at) => containersIn(at.join('\n')).map((c) => c.query))).filter((room) => room > 0)].sort((a, b) => a - b);
  const views = widthsOf(css).flatMap((width) => [...new Set([...rooms.filter((room) => room < width), width])].map((room) => ({ width, room })));
  const applying = Map.groupBy(views, ({ width, room }) => ats.map((at) => Number(mediaApply(at, width) && containersHold(at, room))).join(''));
  return [
    ...widthGroupsOf(css).map((group) => ({ inside: false, views: group.map((width) => ({ width, room: width })) })),
    // One view for a width: the first room that gives it these rules.
    ...[...applying.values()].map((same) => ({ inside: true, views: same.filter((view, i) => same.findIndex((v) => v.width === view.width) === i) })),
  ];
});

/** The elements beside `el`, it among them. */
const siblingsOf = (el) => el.parent?.children ?? [el];

// --- Selectors -----------------------------------------------------------------------------------

/** A complex selector as its compounds, left to right, each with the combinator before it (null first). */
function complexParts(selector) {
  const parts = [];
  let current = '';
  let comb = null;
  let depth = 0;
  let quote = null;
  const s = selector.trim();
  const push = () => {
    if (current) parts.push({ comb, compound: current });
    current = '';
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      current += c;
      if (c === '\\') current += s[++i] ?? '';
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (depth === 0 && /[\s>+~]/.test(c)) {
      let j = i;
      let next = ' ';
      while (j < s.length && /[\s>+~]/.test(s[j])) {
        if (s[j] !== ' ' && !/\s/.test(s[j])) next = s[j];
        j++;
      }
      if (current) {
        push();
        comb = next;
      } else if (!parts.length) comb = next; // a relative selector (:has(> x))
      i = j - 1;
      continue;
    }
    current += c;
  }
  push();
  return parts;
}

/** A compound as its simple selectors: { kind: type|class|id|attr|pseudo|element, … }. */
function simples(compound) {
  const out = [];
  let i = 0;
  const s = compound;
  const name = () => {
    const m = s.slice(i).match(/^-?[_a-zA-Z0-9 -￿-]+|^\\./);
    if (!m) return '';
    i += m[0].length;
    return m[0];
  };
  const group = () => {
    // From an opening parenthesis at i to its match: its inside.
    let depth = 0;
    const start = i + 1;
    for (; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')' && --depth === 0) {
        i++;
        return s.slice(start, i - 1);
      }
    }
    return s.slice(start);
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '*') {
      i++;
      out.push({ kind: 'any' });
    } else if (c === '.') {
      i++;
      out.push({ kind: 'class', name: name() });
    } else if (c === '#') {
      i++;
      out.push({ kind: 'id', name: name() });
    } else if (c === '[') {
      const end = s.indexOf(']', i);
      const body = s.slice(i + 1, end < 0 ? s.length : end);
      i = end < 0 ? s.length : end + 1;
      const m = body.match(/^\s*([-\w:]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*(i|s)?)?\s*$/);
      out.push(m ? { kind: 'attr', name: m[1].toLowerCase(), op: m[2] ?? null, value: m[3] ?? m[4] ?? m[5] ?? '', fold: m[6] === 'i' } : { kind: 'unknown', text: body });
    } else if (c === ':' && s[i + 1] === ':') {
      i += 2;
      const n = name();
      if (s[i] === '(') group();
      out.push({ kind: 'element', name: n.toLowerCase() });
    } else if (c === ':') {
      i++;
      const n = name().toLowerCase();
      const arg = s[i] === '(' ? group() : null;
      // The pseudo-elements of CSS 2, written with one colon.
      if (['before', 'after', 'first-line', 'first-letter'].includes(n)) out.push({ kind: 'element', name: n });
      else out.push({ kind: 'pseudo', name: n, arg });
    } else if (/[a-zA-Z]/.test(c)) {
      out.push({ kind: 'type', name: name().toLowerCase() });
    } else {
      out.push({ kind: 'unknown', text: s.slice(i) });
      break;
    }
  }
  return out;
}

/** A selector list, parsed once: each complex selector its parts and their simples. */
const parseList = readOnce((list) => splitTop(list, ',').map((sel) => complexParts(sel).map((p) => ({ comb: p.comb, simples: simples(p.compound) }))));

/** Whether `an+b` (or odd, even, an integer) holds for the 1-based index `n`. */
function nth(arg, n) {
  const a = String(arg).trim().toLowerCase().replace(/\s+/g, '');
  if (a === 'odd') return n % 2 === 1;
  if (a === 'even') return n % 2 === 0;
  if (/^[+-]?\d+$/.test(a)) return n === Number(a);
  const m = a.match(/^([+-]?\d*)n([+-]\d+)?$/);
  if (!m) return false;
  const step = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
  const offset = Number(m[2] ?? 0);
  if (step === 0) return n === offset;
  const k = (n - offset) / step;
  return Number.isInteger(k) && k >= 0;
}

function attrMatches(s, el) {
  if (!Object.hasOwn(el.attrs, s.name)) return false;
  if (!s.op) return true;
  let got = el.attrs[s.name];
  let want = s.value;
  if (s.fold) [got, want] = [got.toLowerCase(), want.toLowerCase()];
  switch (s.op) {
    case '=':
      return got === want;
    case '~=':
      return got.split(/\s+/).includes(want);
    case '|=':
      return got === want || got.startsWith(`${want}-`);
    case '^=':
      return want !== '' && got.startsWith(want);
    case '$=':
      return want !== '' && got.endsWith(want);
    case '*=':
      return want !== '' && got.includes(want);
    default:
      return false;
  }
}

/** Whether the simple selector `s` matches `el`, in the state `ctx` ({ target, states }). */
function simpleMatches(s, el, ctx) {
  switch (s.kind) {
    case 'any':
      return true;
    case 'type':
      return el.tag === s.name;
    case 'class':
      return classesOf(el).includes(s.name);
    case 'id':
      return el.attrs.id === s.name;
    case 'attr':
      return attrMatches(s, el);
    case 'pseudo':
      return pseudoMatches(s, el, ctx);
    default:
      return false;
  }
}

function pseudoMatches(s, el, ctx) {
  const elements = siblingsOf(el);
  const index = elements.indexOf(el);
  switch (s.name) {
    case 'target':
      return el === ctx.target;
    case 'root':
      return el.tag === 'html';
    case 'first-child':
      return index === 0;
    case 'last-child':
      return index === elements.length - 1;
    case 'only-child':
      return elements.length === 1;
    case 'nth-child':
      return nth(s.arg, index + 1);
    case 'nth-last-child':
      return nth(s.arg, elements.length - index);
    case 'not':
      return !parseList(s.arg).some((parts) => complexMatches(parts, parts.length - 1, el, ctx));
    case 'is':
    case 'where':
    case 'matches':
      return parseList(s.arg).some((parts) => complexMatches(parts, parts.length - 1, el, ctx));
    case 'has': {
      // Read once per element and argument in a state: the state's cache.
      ctx.has ??= new Map();
      if (!ctx.has.has(el)) ctx.has.set(el, new Map());
      const known = ctx.has.get(el);
      if (!known.has(s.arg)) known.set(s.arg, parseList(s.arg).some((parts) => hasMatches(parts, el, ctx)));
      return known.get(s.arg);
    }
    case 'lang': {
      let n = el;
      while (n && !n.attrs?.lang) n = n.parent;
      const lang = (n?.attrs?.lang ?? '').toLowerCase();
      return splitTop(s.arg ?? '', ',').some((want) => {
        const w = want.replace(/["']/g, '').trim().toLowerCase();
        return lang === w || lang.startsWith(`${w}-`);
      });
    }
    case 'link':
    case 'any-link':
      return el.tag === 'a' && 'href' in el.attrs;
    case 'empty':
      return el.children.length === 0;
    default:
      // A state of the reader (hover, focus…): the ones the page is read in.
      if (s.name === 'hover' && ctx.pointed && !ctx.pointed.has(el)) return false;
      return ctx.states?.includes(s.name) ?? false;
  }
}

const compoundMatches = (simplesOf, el, ctx) => el.tag !== '#root' && simplesOf.every((s) => s.kind !== 'element' && s.kind !== 'unknown' && simpleMatches(s, el, ctx));

/** Whether parts[0..i] match with parts[i] on `el` (right to left, every way the combinators allow). */
function complexMatches(parts, i, el, ctx) {
  const part = parts[i];
  if (part.scope ? el !== ctx.scope : !compoundMatches(part.simples, el, ctx)) return false;
  if (i === 0) return true;
  const comb = part.comb ?? ' ';
  if (comb === '>') return Boolean(el.parent) && complexMatches(parts, i - 1, el.parent, ctx);
  if (comb === ' ') {
    for (let a = el.parent; a; a = a.parent) if (complexMatches(parts, i - 1, a, ctx)) return true;
    return false;
  }
  const sibs = siblingsOf(el);
  const at = sibs.indexOf(el);
  if (comb === '+') return at > 0 && complexMatches(parts, i - 1, sibs[at - 1], ctx);
  if (comb === '~') {
    for (let k = at - 1; k >= 0; k--) if (complexMatches(parts, i - 1, sibs[k], ctx)) return true;
    return false;
  }
  return false;
}

/** Whether the relative selector `parts` (:has()'s argument) matches from `el`. */
function hasMatches(parts, el, ctx) {
  const anchored = [{ scope: true }, { ...parts[0], comb: parts[0].comb ?? ' ' }, ...parts.slice(1)];
  const inner = { target: ctx.target, states: ctx.states, pointed: ctx.pointed, scope: el };
  const first = anchored[1].comb;
  const candidates = first === '+' || first === '~' ? siblingsOf(el).slice(siblingsOf(el).indexOf(el) + 1).flatMap((s) => [s, ...descendants(s)]) : descendants(el);
  return candidates.some((c) => complexMatches(anchored, anchored.length - 1, c, inner));
}

/** Whether the selector list `selector` matches `el` in the state `ctx`. */
export function matches(selector, el, ctx = {}) {
  return parseList(selector).some((parts) => complexMatches(parts, parts.length - 1, el, ctx));
}

/** The specificity of a complex selector's parts: [ids, classes + attributes + pseudo-classes, types]. */
function specificityOf(parts) {
  const total = [0, 0, 0];
  const add = (s) => {
    for (let k = 0; k < 3; k++) total[k] += s[k];
  };
  for (const part of parts) {
    for (const s of part.simples ?? []) {
      if (s.kind === 'id') add([1, 0, 0]);
      else if (s.kind === 'class' || s.kind === 'attr') add([0, 1, 0]);
      else if (s.kind === 'type' || s.kind === 'element') add([0, 0, 1]);
      else if (s.kind === 'pseudo') {
        if (s.name === 'where') continue;
        if (['is', 'not', 'has', 'matches'].includes(s.name)) {
          add(parseList(s.arg).map(specificityOf).reduce((a, b) => (higher(a, b) >= 0 ? a : b), [0, 0, 0]));
        } else add([0, 1, 0]);
      }
    }
  }
  return total;
}
const higher = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

// --- The cascade ---------------------------------------------------------------------------------

const PSEUDO_ELEMENT = /::|:(before|after|first-line|first-letter)\b/;
/** The two pseudo-elements that make a box of their own, at the end of a selector. */
const GENERATED = /::?(before|after)$/;

/** The pseudo-classes whose argument is a list of selectors. */
const NESTING = new Set(['is', 'where', 'matches', 'not', 'has']);
/** The pseudo-classes the page alone answers, whatever the reader does (pseudoMatches). */
const STRUCTURAL = new Set(['root', 'first-child', 'last-child', 'only-child', 'nth-child', 'nth-last-child', 'lang', 'link', 'any-link', 'empty']);
/** Whether what `parts` match may depend on the state of the reader. */
const ofAState = (parts) => parts.some((part) => part.simples.some((s) => s.kind === 'pseudo' && (NESTING.has(s.name) ? parseList(s.arg).some(ofAState) : !STRUCTURAL.has(s.name))));

/** Where the rules that ask an element for `name` first are kept (rankedRules): `kind`, id, class, attr or type; `any`, for all. */
const placeOf = (pseudo, kind, name = '') => `${pseudo} ${kind} ${name}`;
/**
 * The rules of `css` as a cascade reads them, one for each selector, its `rank` the higher the stronger it is:
 * by what an element must have for each — an id, a class, an attribute, else its tag —, for most rules
 * are told apart by it alone.
 */
const rankedRules = readLately((css) => {
  const rules = [];
  cssRules(css).forEach((r, order) => {
    if (!r.declarations.length) return;
    for (const selector of r.selectors) {
      // A style="" attribute is its own element's alone: read there, below.
      if (selector === ANY_STYLED) continue;
      const pseudo = selector.match(GENERATED)?.[1] ?? null;
      const own = pseudo ? selector.replace(GENERATED, '') : selector;
      if (PSEUDO_ELEMENT.test(own)) continue;
      const parts = parseList(own === '' || /[\s>+~]$/.test(own) ? `${own}*` : own)[0];
      const last = parts.at(-1).simples;
      const by = ['id', 'class', 'attr', 'type'].map((kind) => last.find((s) => s.kind === kind)).find(Boolean) ?? { kind: 'any' };
      const declarations = r.declarations.map((d) => ({ ...d, at: r.at, selector }));
      rules.push({ place: placeOf(pseudo, by.kind, by.name), parts, order, declarations, spec: specificityOf(parts), stateful: ofAState(parts) });
    }
  });
  rules.sort((a, b) => higher(a.spec, b.spec) || a.order - b.order).forEach((r, rank) => (r.rank = rank));
  return Map.groupBy(rules, (r) => r.place);
});
/** The rules that may reach `el`, or its `pseudo`, the strongest last. */
const rulesFor = (ranked, el, pseudo) =>
  [placeOf(pseudo, 'any'), placeOf(pseudo, 'type', el.tag), placeOf(pseudo, 'id', el.attrs.id), ...new Set(classesOf(el).map((c) => placeOf(pseudo, 'class', c))), ...Object.keys(el.attrs).map((name) => placeOf(pseudo, 'attr', name))]
    .flatMap((place) => ranked.get(place) ?? [])
    .sort((a, b) => a.rank - b.rank);

/** The declarations of a style="" attribute. */
const inlineDeclarations = readOnce((style) => splitTop(style, ';').map((d) => d.match(/^([-\w]+)\s*:\s*([\s\S]*)$/)).filter(Boolean).map(([, property, value]) => ({ ...declarationOf(property, value), at: [], selector: 'style=""' })));

/** What a container says it is: an element of a size its queries ask for, by `container` or `container-type`. */
const SIZED = /\b(inline-)?size\b/i;

/**
 * The cascade of `css` on the page `html`: a function of an element, a view (readingsOf; or the width of a
 * screen, any container of the page as wide as it) and the states of the reader (`hover`, `focus-visible`…)
 * that gives the declaration winning for a property, or null; one written `!important` wins over those that
 * are not, as in a browser. The rules of a pseudo-element style no element of the page: left out, but for
 * `before` and `after`, read when they are asked for (`pseudo`). A rule inside a @container is given to what
 * is in such a container alone. It keeps what it found for an element: a page that changes is read
 * by another cascade.
 *
 * In the state `hover`, every element is under the pointer; with `pointed`, an element of the page, it alone
 * and those it is in, as in a browser.
 *
 * Its `inside(el)`: whether an element is a container, or in one, at one width at least: which readings of
 * readingsOf are its own.
 */
export function cascadeOf(css, { pointed = null } = {}) {
  const ranked = rankedRules(css);
  const under = pointed && new Set(pathOf(pointed));
  const found = new Map();
  const contexts = new Map();
  const applying = new Map();
  /** Whether the @media among the at-rules `at` — the array of their rule — match a screen of `width`. */
  const mediaAt = (at, width) => {
    if (!applying.has(at)) applying.set(at, new Map());
    const known = applying.get(at);
    if (!known.has(width)) known.set(width, mediaApply(at, width));
    return known.get(width);
  };
  /** Whether the at-rules `at` give their rule to `el`, or to its `pseudo`, in `view`. */
  const appliesAt = (at, el, view, pseudo) => {
    if (!at.length) return true;
    if (!mediaAt(at, view.width)) return false;
    const asked = containersIn(at.join('\n'));
    if (!asked.length) return true;
    return containersHold(at, view.room) && asked.every(({ name }) => containerOf(pseudo ? el : el.parent, name, view));
  };
  /** The nearest container from `el` up, of that `name` when one is asked for; null without one. */
  const containerOf = (el, name, view) => {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
      if (!SIZED.test(read(n, ['container', 'container-type'], view)?.value ?? '')) continue;
      const names = read(n, ['container', 'container-name'], view)?.value.split('/')[0].trim().split(/\s+/) ?? [];
      if (name === null || names.includes(name)) return n;
    }
    return null;
  };
  /**
   * The declarations of `matched`, then the inline ones, by property, the strongest last, each with its rank
   * among them all: first those that are not `!important`, then those that are.
   */
  const byProperty = (matched, inline) => {
    const out = new Map();
    let rank = 0;
    const all = [...matched.flatMap((r) => r.declarations), ...inline];
    for (const declaration of [...all.filter((d) => !d.important), ...all.filter((d) => d.important)]) {
      if (!out.has(declaration.property)) out.set(declaration.property, []);
      out.get(declaration.property).push({ declaration, rank: rank++ });
    }
    return out;
  };
  /** The declarations that reach `el` in `states`. */
  const reaching = (el, states, pseudo) => {
    if (!found.has(el)) found.set(el, new Map());
    const own = found.get(el);
    const state = states.join(' ');
    const key = `${state}::${pseudo}`;
    if (own.has(key)) return own.get(key);
    if (!contexts.has(state)) contexts.set(state, { states, pointed: under });
    const ctx = contexts.get(state);
    const matching = (r) => complexMatches(r.parts, r.parts.length - 1, el, ctx);
    // The rules no state changes are matched once, whatever the state.
    if (!own.has(pseudo)) own.set(pseudo, rulesFor(ranked, el, pseudo).filter((r) => r.stateful || matching(r)));
    const candidates = own.get(pseudo);
    own.set(key, byProperty(candidates.filter((r) => !r.stateful || matching(r)), pseudo ? [] : inlineDeclarations(el.attrs.style ?? '')));
    return own.get(key);
  };
  const read = (el, properties, at, states = [], pseudo = null) => {
    const view = typeof at === 'number' ? { width: at, room: at } : at;
    const reached = reaching(el, states, pseudo);
    let best = null;
    for (const property of properties) {
      const last = reached.get(property)?.findLast((d) => appliesAt(d.declaration.at, el, view, pseudo));
      if (last && !(best?.rank > last.rank)) best = last;
    }
    return best?.declaration ?? null;
  };
  const within = new Map();
  const inside = (el) => {
    if (!el || el.tag === '#root') return false;
    if (!within.has(el)) within.set(el, inside(el.parent) || ['container', 'container-type'].some((property) => reaching(el, [], null).get(property)?.some((d) => SIZED.test(d.declaration.value))));
    return within.get(el);
  };
  return Object.assign(read, { inside });
}

// --- Colours -------------------------------------------------------------------------------------

// The named colours of CSS Color 4, and its system colours (the browser's palette, themed by it).
const NAMED = {
  aliceblue: 'f0f8ff', antiquewhite: 'faebd7', aqua: '00ffff', aquamarine: '7fffd4', azure: 'f0ffff', beige: 'f5f5dc', bisque: 'ffe4c4',
  black: '000000', blanchedalmond: 'ffebcd', blue: '0000ff', blueviolet: '8a2be2', brown: 'a52a2a', burlywood: 'deb887', cadetblue: '5f9ea0',
  chartreuse: '7fff00', chocolate: 'd2691e', coral: 'ff7f50', cornflowerblue: '6495ed', cornsilk: 'fff8dc', crimson: 'dc143c', cyan: '00ffff',
  darkblue: '00008b', darkcyan: '008b8b', darkgoldenrod: 'b8860b', darkgray: 'a9a9a9', darkgreen: '006400', darkgrey: 'a9a9a9',
  darkkhaki: 'bdb76b', darkmagenta: '8b008b', darkolivegreen: '556b2f', darkorange: 'ff8c00', darkorchid: '9932cc', darkred: '8b0000',
  darksalmon: 'e9967a', darkseagreen: '8fbc8f', darkslateblue: '483d8b', darkslategray: '2f4f4f', darkslategrey: '2f4f4f',
  darkturquoise: '00ced1', darkviolet: '9400d3', deeppink: 'ff1493', deepskyblue: '00bfff', dimgray: '696969', dimgrey: '696969',
  dodgerblue: '1e90ff', firebrick: 'b22222', floralwhite: 'fffaf0', forestgreen: '228b22', fuchsia: 'ff00ff', gainsboro: 'dcdcdc',
  ghostwhite: 'f8f8ff', gold: 'ffd700', goldenrod: 'daa520', gray: '808080', green: '008000', greenyellow: 'adff2f', grey: '808080',
  honeydew: 'f0fff0', hotpink: 'ff69b4', indianred: 'cd5c5c', indigo: '4b0082', ivory: 'fffff0', khaki: 'f0e68c', lavender: 'e6e6fa',
  lavenderblush: 'fff0f5', lawngreen: '7cfc00', lemonchiffon: 'fffacd', lightblue: 'add8e6', lightcoral: 'f08080', lightcyan: 'e0ffff',
  lightgoldenrodyellow: 'fafad2', lightgray: 'd3d3d3', lightgreen: '90ee90', lightgrey: 'd3d3d3', lightpink: 'ffb6c1', lightsalmon: 'ffa07a',
  lightseagreen: '20b2aa', lightskyblue: '87cefa', lightslategray: '778899', lightslategrey: '778899', lightsteelblue: 'b0c4de',
  lightyellow: 'ffffe0', lime: '00ff00', limegreen: '32cd32', linen: 'faf0e6', magenta: 'ff00ff', maroon: '800000', mediumaquamarine: '66cdaa',
  mediumblue: '0000cd', mediumorchid: 'ba55d3', mediumpurple: '9370db', mediumseagreen: '3cb371', mediumslateblue: '7b68ee',
  mediumspringgreen: '00fa9a', mediumturquoise: '48d1cc', mediumvioletred: 'c71585', midnightblue: '191970', mintcream: 'f5fffa',
  mistyrose: 'ffe4e1', moccasin: 'ffe4b5', navajowhite: 'ffdead', navy: '000080', oldlace: 'fdf5e6', olive: '808000', olivedrab: '6b8e23',
  orange: 'ffa500', orangered: 'ff4500', orchid: 'da70d6', palegoldenrod: 'eee8aa', palegreen: '98fb98', paleturquoise: 'afeeee',
  palevioletred: 'db7093', papayawhip: 'ffefd5', peachpuff: 'ffdab9', peru: 'cd853f', pink: 'ffc0cb', plum: 'dda0dd', powderblue: 'b0e0e6',
  purple: '800080', rebeccapurple: '663399', red: 'ff0000', rosybrown: 'bc8f8f', royalblue: '4169e1', saddlebrown: '8b4513', salmon: 'fa8072',
  sandybrown: 'f4a460', seagreen: '2e8b57', seashell: 'fff5ee', sienna: 'a0522d', silver: 'c0c0c0', skyblue: '87ceeb', slateblue: '6a5acd',
  slategray: '708090', slategrey: '708090', snow: 'fffafa', springgreen: '00ff7f', steelblue: '4682b4', tan: 'd2b48c', teal: '008080',
  thistle: 'd8bfd8', tomato: 'ff6347', turquoise: '40e0d0', violet: 'ee82ee', wheat: 'f5deb3', white: 'ffffff', whitesmoke: 'f5f5f5',
  yellow: 'ffff00', yellowgreen: '9acd32',
};
const SYSTEM = new Set(
  'accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext activeborder activecaption appworkspace background buttonhighlight buttonshadow captiontext inactiveborder inactivecaption inactivecaptiontext infobackground infotext menu menutext scrollbar threeddarkshadow threedface threedhighlight threedlightshadow threedshadow window windowframe windowtext'.split(' '),
);

const hexRgba = (hex) => {
  const h = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
};

const channel = (t, max) => (t.endsWith('%') ? (parseFloat(t) / 100) * max : parseFloat(t));
const alphaOf = (t) => (t === undefined ? 1 : t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t));
const numeric = (t) => /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?(%|deg|turn|rad|grad)?$/i.test(t);

/** The arguments of a colour function, legacy (commas) or modern (spaces, `/ alpha`). */
function colourArgs(args) {
  const [main, alpha] = args.split('/');
  const parts = main.includes(',') ? main.split(',') : main.trim().split(/\s+/);
  const list = parts.map((p) => p.trim()).filter(Boolean);
  if (alpha !== undefined) list.push(alpha.trim());
  return list.every(numeric) && (list.length === 3 || list.length === 4) ? list : null;
}

function hslRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => v * 255);
}

/** A colour function or hex read as { r, g, b, a } (r, g, b 0–255, a 0–1), or null when unreadable. */
export const parseColour = readOnce((text) => {
  const t = text.trim().toLowerCase();
  const hex = t.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) return hexRgba(hex[1]);
  if (NAMED[t]) return hexRgba(NAMED[t]);
  const fn = t.match(/^(rgba?|hsla?)\((.*)\)$/s);
  if (!fn) return null;
  const args = colourArgs(fn[2]);
  if (!args) return null;
  if (fn[1].startsWith('rgb')) {
    const [r, g, b] = args.slice(0, 3).map((a) => channel(a, 255));
    return { r, g, b, a: alphaOf(args[3]) };
  }
  const hue = parseFloat(args[0]) * (/turn$/.test(args[0]) ? 360 : /rad$/.test(args[0]) && !/grad$/.test(args[0]) ? 180 / Math.PI : /grad$/.test(args[0]) ? 0.9 : 1);
  const [r, g, b] = hslRgb(((hue % 360) + 360) % 360, parseFloat(args[1]) / 100, parseFloat(args[2]) / 100);
  return { r, g, b, a: alphaOf(args[3]) };
});

/** Offset of the `)` closing the parenthesis opened at `open`. */
function closingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return text.length - 1;
}

const COLOUR_FUNCTIONS = /(?<![-\w])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|device-cmyk)\(/gi;

/** The colours a value writes itself, as text: hexadecimal, functions, names. Strings, url() and custom property names are none; `transparent` and `currentcolor` neither. */
export const colourLiterals = readOnce((value) => {
  let v = value.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, ' ').replace(/(?<![-\w])url\([^)]*\)/gi, ' ');
  const found = [];
  for (;;) {
    COLOUR_FUNCTIONS.lastIndex = 0;
    const m = COLOUR_FUNCTIONS.exec(v);
    if (!m) break;
    const end = closingParen(v, m.index + m[0].length - 1);
    found.push(v.slice(m.index, end + 1));
    v = `${v.slice(0, m.index)} ${v.slice(end + 1)}`;
  }
  v = v.replace(/--[\w-]+/g, ' ');
  for (const [text] of v.matchAll(/#[0-9a-f]+(?![-\w])/gi)) if ([4, 5, 7, 9].includes(text.length)) found.push(text);
  for (const [text] of v.matchAll(/(?<![-\w#.])[a-z]+(?![-\w(])/gi)) if (Object.hasOwn(NAMED, text.toLowerCase()) || SYSTEM.has(text.toLowerCase())) found.push(text);
  return found.filter((text) => parseColour(text)?.a !== 0);
});

/** `color-mix(in srgb, A [p%], B [q%])`, its colours literal (premultiplied alpha), or null. */
function mixed(text) {
  const m = text.match(/^color-mix\(([\s\S]*)\)$/i);
  if (!m) return null;
  const [space, ...colours] = splitTop(m[1], ',');
  if (!/^in\s+srgb$/i.test(space ?? '') || colours.length !== 2) return null;
  const parts = colours.map((c) => {
    const pct = c.match(/\s([\d.]+)%$/);
    return { colour: readColour(pct ? c.slice(0, pct.index) : c), p: pct ? parseFloat(pct[1]) / 100 : undefined };
  });
  if (parts.some((p) => !p.colour)) return null;
  let [p1, p2] = parts.map((p) => p.p);
  if (p1 === undefined && p2 === undefined) [p1, p2] = [0.5, 0.5];
  p1 ??= 1 - p2;
  p2 ??= 1 - p1;
  if (p1 + p2 <= 0) return null;
  const scale = Math.min(p1 + p2, 1);
  [p1, p2] = [p1 / (p1 + p2), p2 / (p1 + p2)];
  const [a, b] = parts.map((p) => p.colour);
  const alpha = a.a * p1 + b.a * p2;
  if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const ch = (k) => (a[k] * a.a * p1 + b[k] * b.a * p2) / alpha;
  return { r: ch('r'), g: ch('g'), b: ch('b'), a: alpha * scale };
}

/** A colour whose variables are resolved, as { r, g, b, a }, or null when it is none, or cannot be read. */
export const readColour = readOnce((text) => {
  const t = text.trim();
  if (/^transparent$/i.test(t)) return { r: 0, g: 0, b: 0, a: 0 };
  return mixed(t) ?? parseColour(t);
});

/** A colour as #rrggbb, its alpha left out. */
export const hexOf = (c) => `#${['r', 'g', 'b'].map((k) => Math.round(c[k]).toString(16).padStart(2, '0')).join('')}`;

/** `over` laid on the opaque `under`. */
export const laid = (over, under) => ({ r: over.r * over.a + under.r * (1 - over.a), g: over.g * over.a + under.g * (1 - over.a), b: over.b * over.a + under.b * (1 - over.a), a: 1 });

const luminance = ({ r, g, b }) => {
  const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/** The WCAG contrast of two opaque colours. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
