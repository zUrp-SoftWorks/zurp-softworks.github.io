// The box the site draws for a product without a poster: a plain software box, its spine on the left,
// the three stripes of the sign, and the product's name, the one thing it says of the product; the
// site's name under it. A drawing: SVG, and the fonts of src/lib/drawing.mjs.
//
// Served at <slug>/box.webp (src/pages/[slug]/box.webp.ts), shown on the shelves of the home page and
// on the product's page, and laid on its social card (src/lib/social-card.mjs): one drawing. Its
// ground is transparent: it stands on the shelf it is put on.
//
// Plain JavaScript, so that the site, scripts/check-dist.mjs and the tests share it.

import sharp from 'sharp';
import { stripes, svg, textLine } from './drawing.mjs';
import { PALETTE, mix } from './palette.mjs';

export const BOX_SIZE = Object.freeze({ width: 720, height: 900 });
const SPINE = 84;

/** Published path, relative to the site root. */
export const provisionalBoxPath = (slug) => `${slug}/box.webp`;

/**
 * The words of `name` on lines: a word per line up to three, the last line taking the rest, so that a
 * long name stays as large as it can.
 */
function linesOf(name) {
  const words = name.trim().split(/\s+/);
  return words.length <= 3 ? words : [words[0], words[1], words.slice(2).join(' ')];
}

/**
 * @param {string} name the product's name
 * @param {string} publisher the site's name
 * @returns {Promise<Buffer>} a PNG with a transparent ground, BOX_SIZE
 */
export async function provisionalBox(name, publisher) {
  const { width: W, height: H } = BOX_SIZE;
  const front = W - SPINE;
  const lines = await Promise.all(linesOf(name.toUpperCase()).map((line) => textLine(line, { font: 'title', size: 150, colour: PALETTE.ivory, maxWidth: front - 96 })));
  const signature = await textLine(publisher, { font: 'mono', size: 30, colour: PALETTE.ivory, maxWidth: front - 96 });
  const spine = await sharp((await textLine(name.toUpperCase(), { font: 'title', size: 54, colour: PALETTE.ivory, maxWidth: H - 260 })).input).rotate(90).png().toBuffer({ resolveWithObject: true });

  const face = PALETTE.smoked;
  const drawing = svg(
    W,
    H,
    `<rect x="0" y="14" width="${SPINE}" height="${H - 14}" fill="${mix(PALETTE.charcoal, '#000000', 0.75)}"/>
    <rect x="${SPINE}" y="0" width="${front}" height="${H}" fill="${face}"/>
    <clipPath id="front"><rect x="${SPINE}" y="0" width="${front}" height="${H}"/></clipPath>
    <g clip-path="url(#front)">${stripes({ x: SPINE + front * 0.1, y: H * 0.52, width: front * 1.05, height: H * 0.36, slant: 0.45, gap: 0.03 })}</g>
    <rect x="${SPINE}" y="${H * 0.88}" width="${front}" height="${H * 0.12}" fill="${PALETTE.charcoal}"/>
    <rect x="${SPINE + 1.5}" y="1.5" width="${front - 3}" height="${H - 3}" fill="none" stroke="${mix(PALETTE.ivory, face, 0.3)}" stroke-width="3"/>
    ${stripes({ x: 18, y: 50, width: 52, height: 40 })}`,
  );
  let y = 72;
  const placed = lines.map((line) => {
    const at = { input: line.input, left: SPINE + 48, top: y };
    y += line.height + 18;
    return at;
  });
  return sharp(drawing)
    .composite([
      ...placed,
      { input: signature.input, left: SPINE + 48, top: Math.round(H * 0.94 - signature.height / 2) },
      { input: spine.data, left: Math.round((SPINE - spine.info.width) / 2), top: 130 },
    ])
    .png()
    .toBuffer();
}

/** The box as it is served: a WebP. */
export const provisionalBoxWebp = async (name, publisher) => sharp(await provisionalBox(name, publisher)).webp({ quality: 86 }).toBuffer();
