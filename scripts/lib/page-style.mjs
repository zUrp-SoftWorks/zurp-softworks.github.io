// What the guards of the styles share to read a page with its CSS, element by element (cascade.mjs): the readings
// of a page, one for each set of rules that apply together; the colours of its elements, the variables resolved
// where they are used; the header of the home page at the two ends of its fade (src/lib/header-fade.mjs); a
// length of the CSS. It judges nothing: check-contrast.mjs, check-bar.mjs, check-shelves.mjs, check-clicks.mjs and
// check-parts.mjs do.

import { BAR_SHOWN, SHOWN_CLASS } from '../../src/lib/header-fade.mjs';
import { cascadeOf, colourLiterals, laid, readColour, readingsOf, splitTop } from './cascade.mjs';
import { descendants, nameOf, parseHtml, pathOf } from './html.mjs';
import { urlsIn } from './matter.mjs';

/** The states of a reader a text is read in. */
export const STATES = Object.freeze({ 'at rest': [], 'under the pointer': ['hover'], focused: ['focus', 'focus-visible', 'focus-within'] });
/** What makes a text, or a layer under it, something else than its colours; and their values that change nothing. */
export const UNREADABLE = ['opacity', 'filter', 'backdrop-filter', 'mix-blend-mode', 'background-blend-mode', 'mask', 'mask-image', '-webkit-mask', '-webkit-mask-image'];
export const PLAIN = /^(1|100%|none|normal)$/i;
const GRADIENT = /(?:repeating-)?(?:linear|radial|conic)-gradient\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi;
export const isBar = (n) => n.attrs['data-fascia'] === 'bar';
/** Whether the bar of a page comes in with the scroll: the page has the full header too. */
export const comesIn = (nodes) => nodes.some((n) => n.attrs['data-fascia'] === 'full');

/** A page as a tree, its bar as the script of the header leaves it once shown (src/components/HeaderFade.astro). */
export function withBarShown(html) {
  const root = parseHtml(html);
  const nodes = descendants(root);
  for (const bar of comesIn(nodes) ? nodes.filter(isBar) : []) {
    delete bar.attrs.inert;
    bar.attrs.class = `${bar.attrs.class ?? ''} ${SHOWN_CLASS}`;
    bar.attrs.style = `${bar.attrs.style ?? ''};${BAR_SHOWN}:1`;
  }
  return root;
}

/** The ground `from` (none: null) and each of `colours` laid on `under`, as one: the least and the most of each channel. */
function spread(from, colours, under) {
  const all = [...(from ? [from.lo, from.hi] : []), ...colours.flatMap((c) => (c.a === 1 ? [c] : [laid(c, under.lo), laid(c, under.hi)]))];
  const end = (of) => ({ ...Object.fromEntries(['r', 'g', 'b'].map((k) => [k, of(...all.map((c) => c[k]))])), a: 1 });
  return { lo: end(Math.min), hi: end(Math.max) };
}

/**
 * What a check reads of a page: for each set of rules that apply together, a view (readingsOf) and those of
 * `nodes` it is the reading of, in a container or not (`inside`, of a cascade). A check that reads the
 * width itself, not by the cascade alone, asks for `every` view; one that reads what its nodes hold with
 * them (`whole`) reads those that hold a container as what is inside of it too.
 * @returns {Array<[{ width: number, room: number }, any[]]>}
 */
export function readingsFor(css, nodes, { inside }, { every = false, whole = false } = {}) {
  const [within, without] = [nodes.filter((n) => inside(n) || (whole && descendants(n).some(inside))), nodes.filter((n) => !inside(n))];
  return readingsOf(css)
    .flatMap((reading) => (every ? reading.views : [reading.views[0]]).map((view) => [view, reading.inside ? within : without]))
    .filter(([, read]) => read.length);
}

/** `read(el, view, states)`, each answer kept: for the time of one reader, whose page does not change. */
export function kept(read) {
  const known = new Map();
  return (el, view, states) => {
    const at = `${view.width} ${view.room} ${states.join(' ')}`;
    if (!known.has(at)) known.set(at, new Map());
    const answers = known.get(at);
    if (!answers.has(el)) answers.set(el, read(el, view, states));
    return answers.get(el);
  };
}

/** The colours of a page's elements: what a cascade says (`pointed`: cascadeOf), its variables resolved where they are used. */
export function reader(css, matters, { pointed = null } = {}) {
  const cascade = cascadeOf(css, { pointed });
  /** The value of a custom property on `el`: the nearest that sets it, itself resolved there. */
  const variable = (el, name, view, states, depth) => {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
      const d = cascade(n, [name], view, states);
      if (d) return resolved(n, d.value, view, states, depth + 1);
    }
    return null;
  };
  const resolved = (el, value, view, states, depth = 0) => {
    if (depth > 12) return value;
    return value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (all, name, fallback) => variable(el, name, view, states, depth) ?? fallback ?? all);
  };
  /** The colour a text is written in: inherited from the nearest element that sets it. */
  const textColour = kept((n, view, states) => {
    if (!n || n.tag === '#root') return { text: 'the browser\'s', colour: null };
    const d = cascade(n, ['color'], view, states);
    if (d && !/^(inherit|unset|currentcolor)$/i.test(d.value)) return { text: d.value, colour: readColour(resolved(n, d.value, view, states)) };
    return textColour(n.parent, view, states);
  });
  /** What the background of `n` — of its `pseudo` — lays on `under`: the ground then, or null with why it cannot be read. */
  const painted = (n, under, view, states, pseudo = null) => {
    const name = `${nameOf(n)}${pseudo ? `::${pseudo}` : ''}`;
    const [colour, image] = ['background-color', 'background-image'].map((property) => cascade(n, ['background', property], view, states, pseudo));
    const [flatText, imageText] = [colour, image].map((d) => (d ? resolved(n, d.value, view, states) : ''));
    let ground = under;
    const flat = colourLiterals(flatText.replace(GRADIENT, ' ')).map(readColour)[0];
    if (flat === null) return { why: `a background that cannot be read (${name})` };
    // An opaque pseudo-element may cover a part of its element only: what is under it counts still.
    if (flat) ground = under ? spread(flat.a === 1 && !pseudo ? null : under, [flat], under) : flat.a === 1 ? { lo: flat, hi: flat } : null;
    if (!ground) return { ground };
    for (const layer of splitTop(imageText, ',').reverse()) {
      for (const url of urlsIn(layer)) {
        const matter = matters.get(url);
        if (!matter) return { why: `an image under it (${name})` };
        ground = matter(ground);
      }
      if (!/gradient\(/i.test(layer)) continue;
      const stops = colourLiterals(layer.replace(/(?:repeating-)?(?:linear|radial|conic)-gradient\(/gi, ' (')).map(readColour);
      if (stops.some((c) => !c)) return { why: `a background that cannot be read (${name})` };
      ground = spread(ground, stops, ground);
    }
    return { ground };
  };
  /** Whether `n`, or something in it, shows more than its text: an image, a background. */
  const shows = (n, view, states) =>
    [n, ...descendants(n)].some(
      (x) =>
        /^(img|svg|picture|video|canvas|iframe|object)$/.test(x.tag) ||
        [null, 'before', 'after'].some((pseudo) => ['background-color', 'background-image'].some((p) => !/^(none|transparent|)$/i.test(cascade(x, ['background', p], view, states, pseudo)?.value ?? ''))),
    );
  /**
   * The ground of `n`: the darkest and the lightest colour it may show, channel by channel, `{ lo, hi }`
   * — the nearest opaque background, and all that is laid on it up to `n`: gradients, images,
   * pseudo-elements. `why`, when it cannot be read.
   */
  const grounds = kept((n, view, states) => {
    if (!n || n.tag === '#root') return { why: 'no opaque background under it' };
    const d = cascade(n, ['background', 'background-color'], view, states);
    const flat = d ? colourLiterals(resolved(n, d.value, view, states).replace(GRADIENT, ' ')).map(readColour)[0] : undefined;
    let ground = null;
    if (flat?.a !== 1) {
      const under = grounds(n.parent, view, states);
      if (under.why) return under;
      ground = under.ground;
      // Beside the text's own line of elements, inside its ground: one the CSS takes out of the flow may
      // lie anywhere, under the text too.
      const loose = n.parent.children.find((s) => s !== n && !isBar(s) && /^(absolute|fixed)$/i.test(cascade(s, ['position'], view, states)?.value ?? '') && shows(s, view, states));
      if (loose) return { why: `an element laid beside it by its position, which may lie under it (${nameOf(loose)})` };
    }
    for (const pseudo of [null, 'before', 'after']) {
      if (pseudo) {
        const content = cascade(n, ['content'], view, states, pseudo)?.value;
        if (!content || /^(none|normal)$/i.test(content)) continue;
        const altered = UNREADABLE.map((p) => cascade(n, [p], view, states, pseudo)).find((x) => x && !PLAIN.test(x.value));
        if (altered && cascade(n, ['background', 'background-color', 'background-image'], view, states, pseudo)) return { why: `${altered.property}: ${altered.value} on ${nameOf(n)}::${pseudo}` };
      }
      const laidOn = painted(n, ground, view, states, pseudo);
      if (laidOn.why) return laidOn;
      ground = laidOn.ground;
    }
    return { ground };
  });
  /** Whether the opacity `d` of `n` is the fade of the header, at the end where all of it shows: the bar's, or that of what the full header holds, given by the progress alone. */
  const fadedIn = (n, d, view, states) => {
    if (d.property !== 'opacity' || !d.value.includes(`var(${BAR_SHOWN}`)) return false;
    if (!isBar(n) && !pathOf(n).slice(0, -1).some((p) => p.attrs['data-fascia'] === 'full')) return false;
    const value = resolved(n, d.value, view, states);
    const less = value.match(/^calc\(\s*1\s*-\s*([\d.]+)\s*\)$/);
    return (less ? 1 - Number(less[1]) : Number(value)) === 1;
  };
  return { cascade, resolved, textColour, grounds, fadedIn };
}

/** A length of the CSS, its variables resolved, in px — a number, a `calc()` of sums and products, a percentage of `whole` —; NaN when it is none. */
export function lengthOf(text, whole) {
  const sum = text.replace(/calc\(/gi, '(').replace(/([\d.]+)%/g, (all, n) => `(${n}*${whole / 100})`).replace(/([\d.]+)px/gi, '$1');
  let at = 0;
  const next = (re) => {
    const m = sum.slice(at).match(re);
    if (m) at += m[0].length;
    return m;
  };
  const factor = () => {
    const sign = next(/^\s*-/) ? -1 : 1;
    if (!next(/^\s*\(/)) return sign * Number(next(/^\s*(\d+\.?\d*|\.\d+)/)?.[1] ?? NaN);
    const inside = terms();
    return next(/^\s*\)/) ? sign * inside : NaN;
  };
  const product = () => {
    let v = factor();
    for (let op = next(/^\s*([*/])/); op; op = next(/^\s*([*/])/)) v = op[1] === '*' ? v * factor() : v / factor();
    return v;
  };
  const terms = () => {
    let v = product();
    for (let op = next(/^\s*([+-])/); op; op = next(/^\s*([+-])/)) v = op[1] === '+' ? v + product() : v - product();
    return v;
  };
  const v = terms();
  return sum.slice(at).trim() ? NaN : v;
}
