// Where a box stands in its image. An image with a transparent ground may leave a margin under the box:
// set down by the edge of the file, the box would float over the shelf. Its FOOT is that margin, as a
// share of the height of the image as it is seen, its EXIF orientation applied: 0 for an image without
// one — an opaque poster, the box the site draws. What shows a box lowers it by its foot, whole, in its proportions, nothing cut off the image:
// the pages (src/components/Box.astro), the card of a product (src/lib/social-card.mjs). The guard of
// dist/ measures it again on the file (scripts/lib/check-shelves.mjs, standingProblems).
//
// Plain JavaScript, so that the site, scripts/check-dist.mjs and the tests share it.

import sharp from 'sharp';

/** From this opacity, of 255, a pixel is the box; under it, the soft edge of its cut-out, or a shadow. */
export const SOLID = 128;

/**
 * @param {string | Buffer} image the file of a box, or its bytes
 * @returns {Promise<number>} its foot, 0 (it stands on the edge of its image) to 1
 */
export async function footOf(image) {
  const { data, info } = await sharp(image).autoOrient().ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  const last = data.findLastIndex((alpha) => alpha >= SOLID);
  return last < 0 ? 0 : (info.height - 1 - Math.floor(last / info.width)) / info.height;
}
