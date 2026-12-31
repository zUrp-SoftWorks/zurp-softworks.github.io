// What one clicks on the home page, read from the page and its CSS (page-style.mjs): how far each link goes.
// Which ones there are, and where they lead, is check-page.mjs's. Pure checks, called by scripts/check-dist.mjs
// and tested by test/style.test.mjs.
//
// WHAT ONE CLICKS (areaProblems): a link laid over the box of a product covers its image, all of it and
// nothing else; the link of a label, of the plate, covers it whole; nothing lies over them but the pegs
// of the plate, which are not to be clicked, and what its sheet leaves of the plate under it, whole
// cells high as it is: the link ends with the sheet one sees, however high the text makes the plate.

import { splitTop } from './cascade.mjs';
import { descendants, nameOf, pathOf, treeOf } from './html.mjs';
import { STATES, lengthOf, reader, readingsFor } from './page-style.mjs';

/** The properties that make an element the one what is inside it is placed in, and their values that do. */
const HOLDING = [
  ['position', /^(relative|absolute|fixed|sticky)$/i],
  ...['transform', 'translate', 'rotate', 'scale', 'perspective', 'filter', 'backdrop-filter'].map((p) => [p, /^(?!none$)/i]),
  ['contain', /layout|paint|strict|content/i],
  ['container-type', /size/i],
  ['container', /\/.*size/i],
  ['will-change', /transform|translate|rotate|scale|perspective|filter|position|contain/i],
];

/** What, on the frame of a box, would make it larger than its image. */
const WIDENING = ['width', 'min-width', 'height', 'min-height', 'flex', 'flex-grow', 'flex-basis', 'align-self', 'padding', 'border'];
/** The heights of a plate its sheet is compared at, in px: whole cells, and between two. */
const PLATE_HEIGHTS = [300, 316, 331.5, 344, 370, 1000];
/** How far apart two edges may be, in px. */
const EDGE = 0.01;

/**
 * Where the link of a plate goes past the sheet one sees, or null. The sheet [data-sheet] is as high as
 * the whole cells its back holds; [data-past], over the link, is to go from the foot of the sheet to the
 * foot of the plate: what is left of the plate is not to be clicked.
 */
function pastSheet(plate, value) {
  const inside = descendants(plate);
  const [sheet, past] = ['data-sheet', 'data-past'].map((name) => inside.find((n) => name in n.attrs));
  const back = sheet?.parent;
  if (!back || back.parent !== plate) return 'no sheet [data-sheet] in its back';
  if (!past || past.parent !== back) return 'nothing [data-past] stops the click under its sheet';
  const row = value(back, 'grid-template-rows').match(/^repeat\(auto-fill,\s*([\d.]+)px\)$/)?.[1];
  if (!row || !/grid$/.test(value(back, 'display')) || value(back, 'position') !== 'absolute') return `the cells of its back cannot be read (${nameOf(back)})`;
  if (value(past, 'position') !== 'absolute' || !/^-1(\s*\/\s*auto)?$/.test(value(past, 'grid-row'))) return `${nameOf(past)} is not placed after the last cell (position: ${value(past, 'position') || 'none'}, grid-row: ${value(past, 'grid-row') || 'none'})`;
  if (value(sheet, 'grid-area').replace(/\s/g, '') !== '1/1/-1/-1') return `its sheet does not fill its cells (grid-area: ${value(sheet, 'grid-area') || 'none'})`;
  const side = (n, name, all, whole) => {
    const own = value(n, all === 'inset' ? name : `${all}-${name}`);
    const [top, right = top, bottom = top, left = right] = splitTop(value(n, all), ' ');
    return lengthOf(own || ({ top, right, bottom, left }[name] ?? ''), whole);
  };
  for (const height of PLATE_HEIGHTS) {
    const top = side(back, 'top', 'inset', height);
    const cells = lengthOf(value(back, 'height'), height);
    const last = top + Math.floor(cells / row) * row;
    const foot = last - side(sheet, 'bottom', 'margin', height);
    const [from, to] = [last + side(past, 'top', 'inset', height), top + cells - side(past, 'bottom', 'inset', height)];
    if (!(Math.abs(from - foot) <= EDGE && Math.abs(to - height) <= EDGE)) return `on a plate ${height} px high, its sheet ends at ${foot} px and ${nameOf(past)} stops the click from ${from} to ${to} px`;
    // The other edges of the sheet are the plate's, and those of what is past it too.
    const edges = [top + side(sheet, 'top', 'margin', height), ...['right', 'left'].flatMap((s) => [side(back, s, 'inset', height) + side(sheet, s, 'margin', height), side(back, s, 'inset', height) + side(past, s, 'inset', height)])];
    if (!edges.every((e) => Math.abs(e) <= EDGE)) return `the edges of its sheet, or of ${nameOf(past)}, are not the plate's (${edges.join(', ')} px apart)`;
  }
  return null;
}

/**
 * The problems of what one clicks (WHAT ONE CLICKS, above), at every width the CSS tells apart, at rest
 * and under the pointer. The areas: the box of each link [data-box-link], in its frame; each label
 * [data-label] and the plate [data-plate] that hold a link, by the `::after` stretched from it. Which
 * ones have a link, and where it leads, is check-page.mjs's (wayProblems).
 * @returns {string[]}
 */
export function areaProblems(html, css, where) {
  const { cascade, resolved } = reader(css, new Map());
  const nodes = descendants(treeOf(html));
  const order = new Map(nodes.map((n, i) => [n, i]));
  const isArea = (n) => 'data-label' in n.attrs || 'data-plate' in n.attrs;
  const areas = [
    ...nodes.filter((n) => 'data-box-link' in n.attrs).map((link) => ({ link, pseudo: null, area: link.parent, name: `the box of ${link.parent.children.find((n) => 'data-box' in n.attrs)?.attrs['data-slug']}` })),
    ...nodes.filter((n) => n.tag === 'a' && 'href' in n.attrs && pathOf(n).some(isArea)).map((link) => {
      const area = pathOf(link).findLast(isArea);
      return { link, pseudo: 'after', area, name: 'data-plate' in area.attrs ? 'the plate' : `the label of ${area.attrs['data-label']}` };
    }),
  ];
  const found = new Set();
  for (const [view, own] of readingsFor(css, [...new Set(areas.map(({ area }) => area))], cascade, { whole: true })) {
    for (const states of [STATES['at rest'], STATES['under the pointer']]) {
      const value = (n, property, pseudo = null) => {
        const d = cascade(n, [property], view, states, pseudo);
        return d ? resolved(n, d.value, view, states) : '';
      };
      const holds = (n) => HOLDING.some(([property, re]) => value(n, property) !== '' && re.test(value(n, property)));
      const untouched = (path) => /^none$/i.test(path.map((n) => value(n, 'pointer-events')).findLast(Boolean) ?? '');
      /** The level of an element among those of `from`: the first z-index on the way down to it. */
      const level = (from, path, last = '') => Number([...path.slice(path.indexOf(from) + 1).map((n) => value(n, 'z-index')), last].find((z) => z !== '' && !/^auto$/i.test(z)) ?? 0);
      for (const { link, pseudo, area, name } of areas.filter((a) => own.includes(a.area))) {
        const say = (text) => found.add(`${where}: the link of ${name} does not cover it: ${text}`);
        const own = (property) => value(link, property, pseudo);
        const path = pathOf(link);
        if (pseudo && !/^(""|'')$/.test(own('content'))) {
          say(`nothing is stretched from it (::${pseudo})`);
          continue;
        }
        const zero = /^0(px|%)?$/;
        if (!/^absolute$/i.test(own('position')) || !zero.test(own('inset')) || ['top', 'right', 'bottom', 'left', 'margin', 'width', 'height', 'max-width', 'max-height'].some((p) => own(p) !== '' && !zero.test(own(p)))) say(`position: ${own('position') || 'none'}, inset: ${own('inset') || 'none'}, expected absolute, 0`);
        const holder = (pseudo ? path : path.slice(0, -1)).findLast(holds);
        if (holder !== area) say(`it is laid in ${holder ? nameOf(holder) : 'the page'}, expected ${nameOf(area)}`);
        if (untouched(path) || /^none$/i.test(own('pointer-events')) || [...path.map((n) => value(n, 'display')), own('display')].some((d) => /^none$/i.test(d)) || /^(hidden|collapse)$/i.test(own('visibility')) || own('clip-path') !== '') say('it is hidden, clipped, or lets the click through');
        if (pseudo) {
          const moved = HOLDING.slice(1, 5).map(([p]) => p).find((p) => own(p) !== '' && !/^none$/i.test(own(p)));
          if (moved) say(`it is moved by ${moved}: ${own(moved)}`);
        } else {
          const [box, ...others] = area.children.filter((n) => n !== link);
          if (!box || others.length || !('data-box' in box.attrs)) say(`its frame ${nameOf(area)} holds something else than one box`);
          else if (['translate', 'transform'].some((p) => value(box, p) !== own(p))) say(`it is lowered by ${own('translate') || 'nothing'}, the box by ${value(box, 'translate') || 'nothing'}`);
          const wider = WIDENING.find((p) => !/^(|auto|none|0(px)?|0 1 auto|0 0 auto|flex-end)$/i.test(value(area, p)));
          if (wider) say(`its frame has ${wider}: ${value(area, wider)}, which may make it larger than the box`);
        }
        const beyond = 'data-plate' in area.attrs ? pastSheet(area, value) : null;
        if (beyond) found.add(`${where}: the link of ${name} goes past its sheet, on the panel: ${beyond}`);
        // What lies over the link: higher, or as high, placed, and after it. The pegs, what is past the
        // sheet, and they alone.
        for (const n of descendants(area).filter((x) => !path.includes(x) && !pathOf(x).includes(link))) {
          const to = pathOf(n);
          const common = to.findLast((x) => path.includes(x));
          const [its, ours] = [level(common, to), level(common, path, own('z-index'))];
          const branch = to.slice(to.indexOf(common) + 1);
          const over = !untouched(to) && (its > ours || (its === ours && branch.some(holds) && order.get(n) > order.get(link)) || ours < 0);
          if (over && !('data-peg' in n.attrs || 'data-past' in n.attrs)) say(`${nameOf(n)} lies over it`);
          if (!over && 'data-past' in n.attrs) found.add(`${where}: the link of ${name} goes past its sheet, on the panel: it covers ${nameOf(n)}`);
          if (!over && 'data-peg' in n.attrs) found.add(`${where}: the link of ${name} covers a peg (${nameOf(n)}): a peg is not to be clicked`);
        }
      }
    }
  }
  return [...found];
}
