// The signature of the product READMEs' footer as an image, drawn at each build from content/site.yml
// (`signature`, filled with `name` and `affiliation`, and `header.subtitle`). The footer block of a
// README (content/readme-kit/product-footer.md) is pasted once and never again: it holds only URLs
// whose content the site keeps up to date, this one among them:
//
//   https://zurp-softworks.github.io/brand/signature.png
//
// ⚠ A README links this URL FOREVER: never move or rename it (src/lib/brand-images.ts).
//
// A PNG, not an SVG: GitHub shows an SVG through <img>, which loads no web font. Opaque, its own
// ground carrying the contrast: it reads the same on GitHub's light and dark themes. A shelf label:
// 800 × 118 px, about 400 px displayed, at double density.

import sharp from 'sharp';
import { stripes, svg, textLine } from './drawing.mjs';
import { PALETTE } from './palette.mjs';

/** Published path, relative to the site root. */
export const SIGNATURE_PATH = 'brand/signature.png';
export const SIGNATURE_WIDTH = 800;
export const SIGNATURE_HEIGHT = 118;

/** The two texts of the signature image, from content/site.yml (`siteContent`: `signature` comes back filled). */
export const signatureTexts = (site) => ({ signature: site.signature, subtitle: site.header.subtitle });

/**
 * @param {{ signature: string, subtitle: string }} texts  signatureTexts(siteContent())
 * @returns {Promise<Buffer>} an opaque PNG, SIGNATURE_WIDTH × SIGNATURE_HEIGHT
 */
export async function signaturePng({ signature, subtitle }) {
  if (!signature || !subtitle) throw new Error('signature image: content/site.yml has no `signature` or no `header.subtitle`');
  const [W, H] = [SIGNATURE_WIDTH, SIGNATURE_HEIGHT];
  const x = 140;
  const maxWidth = W - x - 32;
  const motto = await textLine(subtitle.toUpperCase(), { font: 'title', size: 40, colour: PALETTE.charcoal, maxWidth });
  const sign = await textLine(signature, { font: 'mono', size: 22, colour: PALETTE.charcoal, maxWidth });
  const gap = 16;
  const top = Math.round((H - motto.height - gap - sign.height) / 2);
  const label = svg(W, H, `<rect width="${W}" height="${H}" fill="${PALETTE.smoked}"/><rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="${PALETTE.ivory}"/>${stripes({ x: 26, y: 26, width: 96, height: H - 52 })}`);
  // Two passes: sharp lays the texts after every other operation of a pipeline, a flatten included.
  const composed = await sharp(label)
    .composite([
      { input: motto.input, left: x, top },
      { input: sign.input, left: x, top: top + motto.height + gap },
    ])
    .png()
    .toBuffer();
  return sharp(composed).flatten({ background: PALETTE.ivory }).png({ compressionLevel: 9 }).toBuffer();
}
