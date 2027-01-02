// The guard of the icons of the products, which the organisation README shows in its list of projects
// (src/lib/product-icon.mjs, content/readme-kit/projects-table.md): each one served is that of the repository,
// whole, in its proportions, on its transparent ground when it has one, and only a product that has an icon is
// served one. Which products have one is the catalog's: the engine leaves out an icon that cannot be shown, and keeps
// the bytes of the others beside the snapshot.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

import { ICON_FOLDER, ICON_SIDE, servedIconPath } from '../../src/lib/product-icon.mjs';
import { SNAPSHOT_DIR } from '../../zurp-o-matic/catalog/loader.mjs';
import { PICTURE_SIDE, pictureDistance } from './check-page.mjs';

/**
 * How far a served icon may be from its original (pictureDistance): under a poster's bound, an icon being served
 * without loss — what is left is the rounding of its size, 0.003 at most on noises, photographs and drawings.
 */
export const SAME_ICON = 0.01;

/**
 * The pixels of `image`, upright, at `width` × `height` then at PICTURE_SIDE × PICTURE_SIDE, over black and over
 * white: a dark drawing shows on one, a light one on the other, and what is transparent differs.
 */
async function pixels(image, { width, height }) {
  const sized = await sharp(image).autoOrient().resize(width, height, { fit: 'fill' }).toColourspace('srgb').png().toBuffer();
  return Promise.all(['#000', '#fff'].map(async (background) => {
    const flat = await sharp(sized).flatten({ background }).png().toBuffer();
    return new Uint8Array(await sharp(flat).resize(PICTURE_SIDE, PICTURE_SIDE, { fit: 'fill' }).toColourspace('srgb').raw().toBuffer());
  }));
}

/** The files of the folder of the icons that are the icon of no product, among `paths`, those of dist/. */
export function strayIcons(paths, products) {
  const own = new Set(products.filter((p) => p.iconFile !== null).map((p) => servedIconPath(p.slug)));
  return paths.filter((path) => path.startsWith(`${ICON_FOLDER}/`) && !own.has(path)).map((path) => `dist/${path} is served: it is the icon of no product`);
}

/**
 * The problems of the icon of `product`, served in `distDir`, against the file of its repository, `source`.
 * @param {{ slug: string }} product a product of the built catalog that has an icon
 * @param {string} distDir
 * @param {string} source
 */
export async function iconProblems(product, distDir, source) {
  const path = servedIconPath(product.slug);
  // The check of the stable addresses says it.
  if (!existsSync(join(distDir, path))) return [];
  if (!existsSync(source)) return [`dist/${path}: the icon of ${product.slug} is not beside the snapshot, ${source}: rebuild the site`];
  const file = join(distDir, path);
  const own = (await sharp(source).metadata()).autoOrient;
  const { width, height, format } = await sharp(file).metadata();
  const scale = Math.min(1, ICON_SIDE / Math.max(own.width, own.height));
  // A pixel, for the rounding.
  if (format !== 'webp' || Math.abs(width - own.width * scale) > 1 || Math.abs(height - own.height * scale) > 1) {
    return [`dist/${path} is a ${format} of ${width} × ${height}, the icon of ${product.slug} is ${own.width} × ${own.height}, to hold whole in ${ICON_SIDE} × ${ICON_SIDE}: cropped, stretched, or of another size`];
  }
  const [want, got] = [await pixels(source, { width, height }), await pixels(file, { width, height })];
  const far = Math.max(...want.map((side, i) => pictureDistance(side, got[i])));
  return far > SAME_ICON ? [`dist/${path} is not the icon of ${product.slug} (${far.toFixed(3)} apart, at most ${SAME_ICON})`] : [];
}

/** The problems of the icons served, those of every product of `products` that has one; `root`, the site's. */
export const iconsProblems = async (products, distDir, root) => (await Promise.all(products.filter((p) => p.iconFile !== null).map((p) => iconProblems(p, distDir, join(root, SNAPSHOT_DIR, 'icons', p.iconFile))))).flat();
