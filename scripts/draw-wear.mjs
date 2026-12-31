#!/usr/bin/env node
// The wear of the furniture: what time did to the painted sheet metal, the shelves, the labels and the
// wall of the shop, drawn by computation — a noise and strokes, from a fixed seed; no photograph —, in
// shades of the charter's ivory and charcoal (src/lib/palette.mjs). Each file is a transparent layer
// the CSS lays on a flat colour: src/styles/shop.css and the components of the shelf say where.
//
// The files are versioned (src/assets/furniture/), so that a build draws nothing. To change the wear:
// edit here, run `node scripts/draw-wear.mjs` from the repository root, commit the files with it.
//
// CALM OR ROUGH. A CALM layer (wall, metal, paper) may lie under a text: the guard of the contrast reads
// each of its pixels (scripts/lib/check-contrast.mjs). A ROUGH one shows bare metal, too bright under an
// ivory text: it lies where no text is.
// WEIGHT. The home page loads them all: 200 KB at most together (scripts/check-dist.mjs).

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { PALETTE, mix } from '../src/lib/palette.mjs';

const OUT = 'src/assets/furniture';
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const LIGHT = mix(PALETTE.ivory, PALETTE.smoked, 0.92);
const METAL = mix(PALETTE.ivory, PALETTE.smoked, 0.72);
const SOOT = mix(PALETTE.charcoal, '#000000', 0.25);
const RUST = mix(PALETTE.orange, '#000000', 0.42);
const [light, metal, soot, rust] = [LIGHT, METAL, SOOT, RUST].map(rgb);

let seed = 1986;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const clamp = (v, max) => Math.max(0, Math.min(max, v));

/** A periodic noise, 0 to 1, of `cx` × `cy` cells on `w` × `h` pixels. */
function noise(w, h, cx, cy) {
  const n = 64;
  const lattice = Float32Array.from({ length: n * n }, random);
  const out = new Float32Array(w * h);
  const ease = (t) => t * t * (3 - 2 * t);
  const at = (a, b) => lattice[((b % cy) % n) * n + ((a % cx) % n)];
  for (let y = 0; y < h; y++) {
    const v = (y / h) * cy;
    const y0 = Math.floor(v);
    const fy = ease(v - y0);
    for (let x = 0; x < w; x++) {
      const u = (x / w) * cx;
      const x0 = Math.floor(u);
      const fx = ease(u - x0);
      const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
      const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
      out[y * w + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return out;
}

/** `octaves` noises, each twice as fine and half as strong, the coarsest of `cells` cells across. */
function cloud(w, h, cells, octaves = 4) {
  const out = new Float32Array(w * h);
  let strength = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const layer = noise(w, h, Math.max(1, Math.round(cells * 2 ** o)), Math.max(1, Math.round((cells * 2 ** o * h) / w)));
    for (let i = 0; i < out.length; i++) out[i] += strength * layer[i];
    total += strength;
    strength /= 2;
  }
  return out.map((v) => v / total);
}

/** `count` thin scratches, bright or dark, as an SVG. */
function scratches(w, h, count, { length: [short, long], angle: [from, to], opacity: [faint, strong], bright = 0.6 }) {
  const strokes = Array.from({ length: count }, () => {
    const [x, y] = [random() * w, random() * h];
    const l = short + (long - short) * random() ** 2.2;
    const a = from + (to - from) * random();
    const [dx, dy] = [Math.cos(a) * l, Math.sin(a) * l];
    const bend = (random() - 0.5) * l * 0.12;
    const colour = random() < bright ? LIGHT : SOOT;
    return `<path d="M${x} ${y}q${dx / 2} ${dy / 2 + bend} ${dx} ${dy}" stroke="${colour}" stroke-width="${0.4 + 0.7 * random()}" stroke-opacity="${faint + (strong - faint) * random() ** 2}" fill="none" stroke-linecap="round"/>`;
  });
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${strokes.join('')}</svg>`);
}

/** Writes a layer: `pixel(x, y, i)` gives its [colour, alpha 0–255], `over` an SVG laid on it. */
async function write(name, w, h, quality, pixel, over) {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const [colour, alpha] = pixel(x, y, i);
      data.set([...colour, clamp(Math.round(alpha), 255)], i * 4);
    }
  }
  let image = sharp(data, { raw: { width: w, height: h, channels: 4 } });
  if (over) image = sharp(await image.png().toBuffer()).composite([{ input: over }]);
  const file = join(OUT, `${name}.webp`);
  await image.webp({ quality, alphaQuality: quality, effort: 6 }).toFile(file);
  console.log(`${file}: ${statSync(file).size} bytes`);
}

/** Paint worn to the bare metal near `edges` ([position, axis, reach]), stained elsewhere: ROUGH. */
function chipped(w, h, edges, { amount = 1, stains = 0.4 } = {}) {
  const [grit, patches, dirt, fine] = [cloud(w, h, w / 12), cloud(w, h, w / 220, 3), cloud(w, h, w / 140), cloud(w, h, w / 7, 2)];
  return (x, y, i) => {
    const near = Math.max(0, ...edges.map(([at, axis, reach]) => 1 - Math.abs((axis === 'y' ? y : x) - at) / reach));
    const worn = near * 0.5 * amount * (0.25 + 1.3 * patches[i]) + (grit[i] - 0.5) * 0.6 + (fine[i] - 0.5) * 0.55;
    if (worn > 0.44) return [metal.map((c) => clamp(c * (0.82 + 0.36 * fine[i]), 255)), Math.min(1, (worn - 0.44) * 14) * 170];
    if (worn > 0.405) return [soot, 70];
    return [soot, Math.min(80, Math.max(0, dirt[i] - 0.47) * stains * 480)];
  };
}

mkdirSync(OUT, { recursive: true });

// CALM: the wall of the shop, a tile; the painted sheet, a tile; the paper of a label.
{
  const n = 384;
  const a = cloud(n, n, 4, 5);
  await write('wall', n, n, 70, (x, y, i) => {
    const v = (a[i] - 0.5) * 1.7;
    return v > 0 ? [light, v * 24] : [soot, -v * 150];
  });
}
{
  const n = 320;
  const [a, b] = [cloud(n, n, 5, 4), cloud(n, n, 90, 2)];
  await write('metal', n, n, 40, (x, y, i) => {
    const v = (a[i] - 0.5) * 1.6 + (b[i] - 0.5) * 0.7;
    return v > 0 ? [light, Math.min(24, v * 34)] : [soot, Math.min(90, -v * 120)];
  }, scratches(n, n, 26, { length: [8, 110], angle: [-0.6, 0.6], opacity: [0.04, 0.12] }));
}
{
  const [w, h] = [300, 190];
  const [a, b] = [cloud(w, h, 5), cloud(w, h, 90, 2)];
  await write('paper', w, h, 55, (x, y, i) => {
    const edge = Math.max(0, 1 - Math.min(x, y, w - 1 - x, h - 1 - y) / 16);
    return [rust, Math.min(34, Math.max(0, (a[i] - 0.47) * 90) + (b[i] - 0.5) * 34 + edge * edge * 50 * (0.5 + a[i]))];
  });
}

// ROUGH: the edges of a canopy, of a plate; its lip; the edge of a shelf; an upright; the perforated
// panel; the top of a shelf, where the boxes slid.
await write('canopy', 1184, 100, 50, chipped(1184, 100, [[0, 'y', 6], [0, 'x', 7], [1183, 'x', 7]], { amount: 0.98 }));
await write('plate', 480, 260, 50, chipped(480, 260, [[0, 'y', 5], [259, 'y', 5], [0, 'x', 5], [479, 'x', 5]], { amount: 1, stains: 0.3 }));
{
  const [w, h] = [1184, 13];
  const [a, b] = [cloud(w, h, 150, 3), cloud(w, h, 8, 2)];
  await write('lip', w, h, 55, (x, y, i) => {
    const edge = Math.max(1 - y / 4, 1 - (h - 1 - y) / 4, 0);
    const v = edge * 0.24 + (a[i] - 0.5) * 0.75 + (b[i] - 0.5) * 0.75;
    return v > 0.38 ? [soot, Math.min(205, (v - 0.38) * 2600)] : [soot, Math.max(0, (b[i] - 0.5) * 90)];
  });
}
await write('rail', 1124, 46, 50, chipped(1124, 46, [[1, 'y', 5], [40, 'y', 3]], { amount: 1.02 }), scratches(1124, 46, 80, { length: [10, 190], angle: [-0.12, 0.12], opacity: [0.1, 0.45] }));
await write('post', 18, 900, 50, chipped(18, 900, [[4, 'x', 3]], { amount: 0.8 }));
{
  const [w, h] = [1056, 584];
  const [a, b] = [cloud(w, h, 4, 5), cloud(w, h, 9)];
  await write('panel', w, h, 45, (x, y, i) => {
    const v = (a[i] - 0.5) * 2.6 + (b[i] - 0.5) * 0.8;
    const dust = Math.max(0, (y / h - 0.72) / 0.28) ** 2 * (0.4 + b[i]) * 17;
    return v < 0 ? [soot, Math.min(66, -v * 92)] : [light, Math.min(24, v * 28) + dust];
  }, scratches(w, h, 110, { length: [8, 170], angle: [-1.2, 1.2], opacity: [0.05, 0.3], bright: 0.7 }));
}
{
  const [w, h] = [1124, 84];
  const a = cloud(w, h, 10);
  await write('deck', w, h, 50, (x, y, i) => {
    const v = (a[i] - 0.5) * 2.4;
    return v < 0 ? [soot, Math.min(66, -v * 92)] : [light, Math.min(36, v * 44)];
  }, scratches(w, h, 120, { length: [8, 90], angle: [-1.5, 0.4], opacity: [0.08, 0.4], bright: 0.75 }));
}
