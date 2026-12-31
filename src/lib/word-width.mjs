// The width of a word, or of a line, in the font of the titles, read in the file of the font
// (src/assets/fonts/): the advance of each letter, as a browser adds them up. No text is drawn: the
// page a build makes depends on the file alone, not on what draws the images (Pango, through sharp) nor on
// the fonts of the machine.
//
// Read from the repository root, as src/lib/drawing.mjs reads the fonts.

import { readFileSync } from 'node:fs';
import { FONTS } from './drawing.mjs';

/** The advance of a character in the TrueType file `font`, as a share of the size of the letters; null: it has none. */
function advances(font) {
  const u16 = (at) => font.readUInt16BE(at);
  const tables = Object.fromEntries(Array.from({ length: u16(4) }, (_, i) => 12 + 16 * i).map((at) => [font.toString('latin1', at, at + 4), font.readUInt32BE(at + 8)]));
  const unit = u16(tables.head + 18);
  const metrics = u16(tables.hhea + 34);
  // The table of the characters, format 4: segments of codes, each with what leads to its glyphs.
  const map = Array.from({ length: u16(tables.cmap + 2) }, (_, i) => tables.cmap + font.readUInt32BE(tables.cmap + 8 + 8 * i)).find((at) => u16(at) === 4);
  if (map === undefined) throw new Error('word-width: the font of the titles has no table of characters of format 4');
  const double = u16(map + 6);
  const [ends, starts, deltas, ranges] = [14, 16 + double, 16 + 2 * double, 16 + 3 * double].map((at) => map + at);
  const glyphOf = (code) => {
    for (let s = 0; s < double; s += 2) {
      if (code > u16(ends + s)) continue;
      if (code < u16(starts + s)) return 0;
      const range = u16(ranges + s);
      const glyph = range === 0 ? code : u16(ranges + s + range + 2 * (code - u16(starts + s)));
      return glyph === 0 ? 0 : (glyph + u16(deltas + s)) % 65536;
    }
    return 0;
  };
  return (character) => {
    const code = character.codePointAt(0);
    const glyph = code > 0xffff ? 0 : glyphOf(code);
    return glyph === 0 ? null : u16(tables.hmtx + 4 * Math.min(glyph, metrics - 1)) / unit;
  };
}

let titles;

/**
 * The width of `text` on one line, set in capitals in the font of the titles, as a share of the size of
 * the letters: the advances alone, without the kerning. A character the font does not have, which a
 * browser takes in another, counts for the size of a letter.
 * @param {string} text
 * @returns {number}
 */
export function lineWidth(text) {
  titles ??= advances(readFileSync(FONTS.title.file));
  return [...text.toUpperCase()].reduce((sum, c) => sum + (titles(c) ?? 1), 0);
}

/**
 * The width of the widest word of `text`, set in capitals in the font of the titles, as a share of the
 * size of the letters: what a title set to the width of what carries it is sized by, so that no word is
 * cut (the plate of the home page, src/pages/index.astro; the title of a product's, src/pages/[slug]/index.astro).
 * @param {string} text
 * @returns {number}
 */
export function widestWord(text) {
  // And a little more, for the rounding of a browser.
  return 1.02 * Math.max(...text.trim().split(/\s+/).map(lineWidth));
}
