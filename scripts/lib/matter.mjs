// The matter the CSS lays under the pages: the images its url() name (src/assets/furniture/, the wear of
// the furniture), read as pixels, so that the guard of the contrast (check-contrast.mjs) knows what a text
// stands on. Every pixel of a file counts, wherever the text is: what the guard says of a text does not
// depend on a size, a position or a screen. And whether an image is opaque (opaque), which the guard of the
// pictures asks (check-page.mjs).

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * Whether every pixel of an image is opaque: what `isOpaque` of sharp's stats() says, which measures much
 * else of the whole image to say it, and takes ten times longer.
 * @param {string | Buffer} image the file of an image, or its bytes
 */
export async function opaque(image) {
  const { hasAlpha, depth } = await sharp(image).metadata();
  if (!hasAlpha) return true;
  if (depth !== 'uchar') return (await sharp(image).stats()).isOpaque;
  return (await sharp(image).extractChannel('alpha').raw().toBuffer()).every((alpha) => alpha === 255);
}

/** The address a `url(…)` writes: its quotes off. */
export const urlsIn = (css) => [...new Set([...css.matchAll(/(?<![-\w])url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi)].map((m) => m[1] ?? m[2] ?? m[3]))];

const CHANNELS = ['r', 'g', 'b'];

/**
 * What an image does to the ground it is laid on, from its raw RGBA pixels: a function of a ground — the
 * darkest and the lightest it may be, channel by channel, `{ lo, hi }` — that gives the ground with the
 * image on it. The ground bare counts too: an image may not cover it.
 * @param {Uint8Array} pixels
 */
export function matter(pixels) {
  // Per channel and opacity, the least and the most the image has: laying a colour is monotone in both.
  const ends = CHANNELS.map(() => Array.from({ length: 256 }, () => null));
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    for (let k = 0; k < 3; k++) {
      const at = ends[k][alpha];
      const v = pixels[i + k];
      if (!at) ends[k][alpha] = [v, v];
      else if (v < at[0]) at[0] = v;
      else if (v > at[1]) at[1] = v;
    }
  }
  return ({ lo, hi }) => {
    const out = { lo: { a: 1 }, hi: { a: 1 } };
    CHANNELS.forEach((c, k) => {
      let [least, most] = [lo[c], hi[c]];
      ends[k].forEach((at, alpha) => {
        if (!at) return;
        const a = alpha / 255;
        least = Math.min(least, at[0] * a + lo[c] * (1 - a));
        most = Math.max(most, at[1] * a + hi[c] * (1 - a));
      });
      out.lo[c] = least;
      out.hi[c] = most;
    });
    return out;
  };
}

/** The matter of an image file, or of its bytes. */
export const matterOf = async (image) => matter(await sharp(image).ensureAlpha().toColourspace('srgb').raw().toBuffer());

/**
 * The images the url() of `css` name, each its bytes, or the file of `dist` it leads to, null when there is
 * none. What a @font-face names is a font, not an image (check-fonts.mjs); an address on another site is
 * refused by itself (thirdPartyProblems), and one that begins with # is a part of the page.
 */
const namedBy = (css, dist) =>
  urlsIn(css.replace(/@font-face\s*\{[^{}]*\}/gi, '')).flatMap((url) => {
    const data = url.match(/^data:image\/[\w.+-]+;base64,(.*)$/s);
    if (data) return [{ url, bytes: Buffer.from(data[1], 'base64') }];
    if (/^[a-z]+:|^\/\/|^#/i.test(url)) return [];
    const file = join(dist, decodeURIComponent(new URL(url, 'https://site/_astro/').pathname));
    return [{ url, file: existsSync(file) && statSync(file).isFile() ? file : null }];
  });

/**
 * The images the url() of `css` name, each its bytes; one that is not a file of `dist` (nor written in
 * the CSS itself) is left out: missingImagesOf names it.
 * @param {string} css the stylesheets of dist/_astro/
 * @param {string} dist
 * @returns {Map<string, Buffer>}
 */
export const imagesOf = (css, dist) => new Map(namedBy(css, dist).filter(({ bytes, file }) => bytes || file).map(({ url, bytes, file }) => [url, bytes ?? readFileSync(file)]));

/** The images the url() of `css` name that are not a file of `dist`, wherever they are laid. @returns {string[]} */
export const missingImagesOf = (css, dist) => namedBy(css, dist).filter(({ file }) => file === null).map(({ url }) => url);

/** The matters of `css`, by the address it writes: what contrastCheck and focusCheck read. @returns {Promise<Map<string, ReturnType<typeof matter>>>} */
export async function mattersOf(css, dist) {
  return new Map(await Promise.all([...imagesOf(css, dist)].map(async ([url, bytes]) => [url, await matterOf(bytes)])));
}
