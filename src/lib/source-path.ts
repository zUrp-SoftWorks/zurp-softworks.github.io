// The original file of an image the site imports, for what reads its pixels itself: the images drawn at the
// build (src/pages/brand/), the foot of a box (src/lib/box-foot.mjs).
//
// ⚠ Touch nothing else on an imported image (not even `image.src`): on a static build, reading a property of
// an image import marks the ORIGINAL file as used, and Astro then copies it to dist/_astro as is (the sign's
// is ~2 MB, far over the weight ceiling). `fsPath` is the one property that does not.
import type { ImageMetadata } from 'astro';

/** The path of the original of an image import evaluated on the server (a page, a static endpoint). */
export function sourcePath(image: ImageMetadata): string {
  const fsPath = (image as ImageMetadata & { fsPath?: string }).fsPath;
  if (!fsPath) {
    throw new Error('brand image: no fsPath on the imported image — Astro internals changed?');
  }
  return fsPath;
}
