// The site's icons and the organisation's avatar, one drawing at every size: the three slanted
// stripes of the sign, yellow, orange, red, on the charcoal, without a letter — they read at 16 px.
//
// PUBLISHED FILES (static endpoints, src/pages/…; scripts/check-dist.mjs mirrors this list):
//   /favicon.ico            16 + 32 px   the file browsers and tools request on their own
//   /favicon-16.png, /favicon-32.png     the browser tab
//   /icon-192.png           192 px       Android, pinned tabs
//   /apple-touch-icon.png   180 px       iOS home screen (iOS also requests this path on its own)
//   /brand/avatar.png       480 px       the GitHub organisation's avatar, uploaded by hand
//                                        (readme-kit/README.md): never move or rename it
//
// Plain JavaScript, so that the site and the tests share it.

import sharp from 'sharp';
import { stripes, svg } from './drawing.mjs';
import { PALETTE } from './palette.mjs';

export const AVATAR_SIZE = 480;

/** The icon at `size` px, as an opaque PNG (four channels, as an ICO container expects). */
export const icon = (size) =>
  sharp(svg(size, size, `<rect width="${size}" height="${size}" fill="${PALETTE.charcoal}"/>${stripes({ x: size * 0.06, y: size * 0.16, width: size * 0.88, height: size * 0.68, slant: 0.34, gap: 0.05 })}`))
    .ensureAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();

/**
 * A Windows ICO holding one PNG image per entry (PNG-in-ICO, read by every current browser and by
 * Windows since Vista). The container is 6 + 16 × n header bytes followed by the PNGs as they are.
 * @param {Array<{ size: number, png: Buffer }>} images
 */
export function icoFromPngs(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e); // width (0 = 256)
    header.writeUInt8(size >= 256 ? 0 : size, e + 1); // height
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.png)]);
}

export const pngResponse = (data) => new Response(data, { headers: { 'Content-Type': 'image/png' } });
