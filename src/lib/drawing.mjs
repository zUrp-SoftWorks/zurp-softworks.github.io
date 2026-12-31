// What the images the site draws share: the two fonts of the charter they are set in — Barlow
// Condensed ExtraBold Italic for the titles, IBM Plex Mono for the references, from the files of
// src/assets/fonts/ (SIL OFL, each licence beside its font), never one of the machine that builds —,
// the three slanted stripes of the sign, a shelf.
//
// Texts are set by sharp (Pango) and baked into pixels: the same on every screen, drawn without
// network, the same texts giving the same bytes. On a machine without a fontconfig setup sharp prints
// « Fontconfig error: Cannot load default config file »: harmless, the font comes from the file.
//
// Read from the repository root (the working directory of the build and of the tests), as content/ is.

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { PALETTE, mix } from './palette.mjs';

// `family` is read by Pango: the name of the family, a comma, then the style. Without the comma, Pango takes
// the words it knows off the end of the name: « Condensed » is then a width, the family « Barlow », which no
// file has, and a machine with fonts of its own (the runner of the CI, of the deployment) gives one of them
// in its place. A machine without any shows nothing of it: test/images.test.mjs, test 12, draws on both.
export const FONTS = Object.freeze({
  title: { family: 'Barlow Condensed, ExtraBold Italic', file: 'src/assets/fonts/BarlowCondensed-ExtraBoldItalic.ttf' },
  mono: { family: 'IBM Plex Mono, Medium', file: 'src/assets/fonts/IBMPlexMono-Medium.ttf' },
});

const escapeMarkup = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A line of text as a transparent PNG, `size` px high (72 dpi: 1 pt = 1 px); one wider than
 * `maxWidth` is shrunk to fit it, never cut.
 * @param {string} text
 * @param {{ font: keyof typeof FONTS, size: number, colour: string, maxWidth: number, spacing?: number }} options
 *   `spacing`: the space added between the letters, in px
 * @returns {Promise<{ input: Buffer, width: number, height: number }>}
 */
export async function textLine(text, { font, size, colour, maxWidth, spacing = 0 }) {
  const { family, file } = FONTS[font];
  const fontfile = resolve(file);
  if (!existsSync(fontfile)) throw new Error(`drawing: font not found at ${fontfile} — run from the repository root`);
  const markup = `<span foreground="${colour}"${spacing ? ` letter_spacing="${Math.round(spacing * 1024)}"` : ''}>${escapeMarkup(text)}</span>`;
  const { data, info } = await sharp({ text: { text: markup, font: `${family} ${size}`, fontfile, dpi: 72, rgba: true } }).png().toBuffer({ resolveWithObject: true });
  if (info.width <= maxWidth) return { input: data, width: info.width, height: info.height };
  const fitted = await sharp(data).resize({ width: Math.floor(maxWidth) }).png().toBuffer({ resolveWithObject: true });
  return { input: fitted.data, width: fitted.info.width, height: fitted.info.height };
}

/**
 * The three slanted stripes of the sign, yellow, orange, red, as SVG polygons in a box.
 * @param {{ x: number, y: number, width: number, height: number, slant?: number, gap?: number }} box
 *   `slant`: how far the top leans to the right, `gap`: between two stripes, both a share of the width
 */
export function stripes({ x, y, width, height, slant = 0.4, gap = 0.06 }) {
  const lean = width * slant;
  const space = width * gap;
  const w = (width - lean - 2 * space) / 3;
  return [PALETTE.yellow, PALETTE.orange, PALETTE.red]
    .map((fill, i) => {
      const left = x + i * (w + space);
      return `<polygon points="${left + lean},${y} ${left + lean + w},${y} ${left + w},${y + height} ${left},${y + height}" fill="${fill}"/>`;
    })
    .join('');
}

/** The pattern of the perforated panel, to put in the <defs> of an SVG: `url(#peg)`. */
export const PEGBOARD = `<pattern id="peg" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="${mix(PALETTE.smoked, PALETTE.charcoal, 0.6)}"/><circle cx="16" cy="16" r="3" fill="${mix(PALETTE.charcoal, '#000000', 0.7)}"/></pattern>`;

/** A shelf seen from the front, from `y` to the bottom of an image `width` × `height`. */
export const shelf = ({ y, width, height }) =>
  `<rect x="0" y="${y}" width="${width}" height="${height - y}" fill="${PALETTE.smoked}"/><rect x="0" y="${y}" width="${width}" height="5" fill="${mix(PALETTE.ivory, PALETTE.smoked, 0.35)}"/>`;

/** An SVG document of `width` × `height` px as a buffer sharp reads. */
export const svg = (width, height, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`);
