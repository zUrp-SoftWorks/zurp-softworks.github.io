// The images the site makes of a product's own poster: its box on a page (src/components/Box.astro) and its
// two stable addresses (src/lib/brand-posters.ts). A poster comes from the repository of a project, which
// chooses it: whatever its detail and its EXIF orientation, each of these images shows it upright, whole, in
// its proportions, under the weight scripts/check-dist.mjs allows. One too heavy at the settings of its place
// is made lighter, in the order of src/lib/poster-weight.mjs; one that holds keeps them. Its social card needs
// no weighing: its size and its quality are fixed, and the noisiest poster leaves it far under the ceiling
// (src/lib/social-card.mjs).
//
// Astro writes the images of a page after the pages, from the settings the page gave. They are weighed
// before, here, by the same service on the same transforms: the bytes weighed are the bytes written.
import { readFile } from 'node:fs/promises';
import type { ImageMetadata } from 'astro';
import { getImage, imageConfig } from 'astro:assets';
import { imageService, webpOf } from './brand-images';
import { MAX_IMAGE_BYTES, underCeiling } from './poster-weight.mjs';
import { sourcePath } from './source-path';

/** The quality of every image of a poster that holds under the ceiling. */
const QUALITY = 78;

type Encoding = { widths: number[]; quality: number };

/**
 * What <Image> is given to show `poster` at `widths`, none of them wider than the poster.
 *
 * Its height is always given: Astro reads the orientation of a JPEG only, turns every format upright all the
 * same, and would crop a PNG, a WebP or an AVIF to the proportions it had lying down.
 *
 * ⚠ While weighing, `getImage` is asked for its `options` only: reading its `src`, or giving it `widths`,
 * would make the build write in dist/ an image that is only weighed.
 * @param size of the poster upright
 */
export async function posterImage(poster: ImageMetadata, widths: number[], size: { width: number; height: number }) {
  const service = await imageService();
  const fsPath = sourcePath(poster);
  const source = new Uint8Array(await readFile(fsPath));
  const settings = ({ widths: asked, quality }: Encoding) => {
    const width = asked.at(-1)!;
    return { src: poster, width, height: Math.round(width / (size.width / size.height)), format: 'webp' as const, quality };
  };
  async function* weights(encoding: Encoding) {
    const { options } = await getImage(settings(encoding));
    const candidates = await service.getSrcSet!({ ...options, widths: [...encoding.widths] }, imageConfig, console as never);
    const weigh = async (transform: object) => (await service.transform(source, { ...transform, src: fsPath } as never, imageConfig, console as never)).data.length;
    // The image of `src`, the widest, first. Of the pictures tried, noises, checks and rings, none has a narrower
    // image heavier than it: under half the ceiling, it answers for those of `srcset`, and an ordinary poster
    // costs the build one encoding a box; over, each is weighed.
    const widest = await weigh(options);
    yield widest;
    if (widest <= MAX_IMAGE_BYTES / 2) return;
    yield* await Promise.all(candidates.map((c) => c.transform).filter((t) => t.width !== options.width).map(weigh));
  }
  const encoding = await underCeiling(widths.map((width) => Math.min(width, size.width)), QUALITY, weights, fsPath);
  return { ...settings(encoding), widths: encoding.widths };
}

/** `poster` as a WebP `width` px wide, narrower when it is too heavy at that width: its bytes. */
export async function posterWebp(poster: ImageMetadata, width: number): Promise<Uint8Array<ArrayBuffer>> {
  let bytes = new Uint8Array();
  async function* weights({ widths, quality }: Encoding) {
    bytes = await webpOf(poster, widths[0], quality);
    yield bytes.length;
  }
  await underCeiling([width], QUALITY, weights, sourcePath(poster));
  return bytes;
}
