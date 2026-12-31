// The cards shared images are shown with, drawn at the build:
//   - the card of a product, 1280 × 640 px (GitHub's « Social preview »), served at
//     brand/social/<slug>.jpg: its box standing whole on a shelf, by its visible foot
//     (src/lib/box-foot.mjs), the panel behind a transparent ground, in its own proportions, square or
//     high — its poster, else the box the site draws (src/lib/provisional-box.mjs) —, and beside it its
//     name, its slogan when the sheet writes one (nothing in its place otherwise) and the site's name;
//   - the card of the site, 1200 × 630 px, served at brand/site-card.jpg: the whole sign on the panel
//     and, under it, the motto on one line, the two together halfway between the top and the shelf.
// Colours: src/lib/palette.mjs; fonts, stripes, panel and shelf: src/lib/drawing.mjs.

import sharp from 'sharp';
import { footOf } from './box-foot.mjs';
import { PEGBOARD, shelf, stripes, svg, textLine } from './drawing.mjs';
import { PALETTE } from './palette.mjs';

export const SOCIAL_CARD = Object.freeze({ width: 1280, height: 640 });
export const SITE_CARD = Object.freeze({ width: 1200, height: 630 });
/** The box of a product fits in this area, standing on the shelf. */
export const BOX_AREA = Object.freeze({ left: 40, top: 32, width: 540, height: 528 });
const SHELF_Y = BOX_AREA.top + BOX_AREA.height;
const SIGN_WIDTH = 1040;
/** The motto under the sign: its size, the space between the two, in px. */
const MOTTO = Object.freeze({ size: 72, gap: 38 });

const jpeg = (image, layers) => sharp(image).composite(layers).flatten({ background: PALETTE.charcoal }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();

/**
 * @param {string | Buffer} box the file of the product's poster, or the bytes of its box
 * @param {{ name: string, slogan?: string | null, publisher: string }} texts
 * @returns {Promise<Buffer>} a JPEG, SOCIAL_CARD
 */
export async function socialCard(box, { name, slogan, publisher }) {
  const { width: W, height: H } = SOCIAL_CARD;
  // `inside`: the whole box, its proportions kept — never the crop of a bare resize(width, height); upright, as
  // its EXIF orientation says.
  const { data, info } = await sharp(box).autoOrient().resize({ width: BOX_AREA.width, height: BOX_AREA.height, fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  const x = BOX_AREA.left + BOX_AREA.width + 48;
  const maxWidth = W - x - 48;
  const title = await textLine(name.toUpperCase(), { font: 'title', size: 124, colour: PALETTE.ivory, maxWidth });
  const line = slogan ? await textLine(slogan, { font: 'title', size: 44, colour: PALETTE.yellow, maxWidth }) : null;
  const signature = await textLine(publisher, { font: 'mono', size: 28, colour: PALETTE.ivory, maxWidth });
  const band = 64;
  const total = band + 40 + title.height + (line ? 32 + line.height : 0);
  const top = Math.round((SHELF_Y - total) / 2);
  const titleY = top + band + 40;
  return jpeg(
    svg(W, H, `<defs>${PEGBOARD}</defs><rect width="${W}" height="${H}" fill="url(#peg)"/><rect x="${x - 24}" y="0" width="${W - x + 24}" height="${H}" fill="${PALETTE.charcoal}"/>${stripes({ x, y: top, width: 150, height: band })}${shelf({ y: SHELF_Y, width: W, height: H })}`),
    [
      { input: data, left: BOX_AREA.left + Math.round((BOX_AREA.width - info.width) / 2), top: SHELF_Y - info.height + Math.round((await footOf(box)) * info.height) },
      { input: title.input, left: x, top: titleY },
      ...(line ? [{ input: line.input, left: x, top: titleY + title.height + 32 }] : []),
      { input: signature.input, left: x, top: Math.round((SHELF_Y + 5 + H - signature.height) / 2) },
    ],
  );
}

/**
 * @param {string} sign the file of the sign
 * @param {string} motto `header.subtitle` of content/site.yml; one wider than the sign is shrunk, never cut
 * @returns {Promise<Buffer>} a JPEG, SITE_CARD: the sign whole, its proportions kept, and the motto
 */
export async function siteCard(sign, motto) {
  if (!motto) throw new Error('site card: content/site.yml has no `header.subtitle`');
  const { width: W, height: H } = SITE_CARD;
  const { data, info } = await sharp(sign).resize({ width: SIGN_WIDTH }).png().toBuffer({ resolveWithObject: true });
  const line = await textLine(motto.toUpperCase(), { font: 'title', size: MOTTO.size, colour: PALETTE.ivory, maxWidth: SIGN_WIDTH });
  const shelfY = H - 80;
  const top = Math.round((shelfY - info.height - MOTTO.gap - line.height) / 2);
  return jpeg(
    svg(W, H, `<defs>${PEGBOARD}</defs><rect width="${W}" height="${H}" fill="url(#peg)"/>${shelf({ y: shelfY, width: W, height: H })}${stripes({ x: (W - 110) / 2, y: shelfY + 20, width: 110, height: 44 })}`),
    [
      { input: data, left: Math.round((W - info.width) / 2), top },
      { input: line.input, left: Math.round((W - line.width) / 2), top: top + info.height + MOTTO.gap },
    ],
  );
}
