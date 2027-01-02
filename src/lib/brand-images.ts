// The brand images at stable URLs, for the GitHub READMEs: the convention and the renderer.
//
// WHY. Astro serves optimised images under /_astro/<name>.<hash>.webp: the address changes every
// time the image does. The READMEs of the GitHub organisation and of the product repositories
// link brand images BY URL, so they need addresses that never depend on the content.
//
// THE CONVENTION (what the READMEs link to — keep it stable, a README link is never updated):
//
//   https://zurp-softworks.github.io/brand/posters/<slug>.webp      the box (poster) of one product,
//                                                                     600 px wide, narrower only when
//                                                                     it is too heavy even at a lower
//                                                                     quality, its proportions
//                                                                     kept, <slug> = the
//                                                                     product's `slug` in the catalog
//                                                                     (src/data/catalog.ts)
//   https://zurp-softworks.github.io/brand/shelf/<slug>.webp        the same image: the thumbnail of the
//                                                                     org README, which links it there,
//                                                                     for a product without an icon
//   https://zurp-softworks.github.io/brand/icons/<slug>.webp        the icon of a product whose sheet
//                                                                     names one: the thumbnail of the org
//                                                                     README in place of the box, whole in
//                                                                     300 × 300 px, its ground kept
//   https://zurp-softworks.github.io/brand/social/<slug>.jpg        GitHub "Social preview" card of
//                                                                     one product's repository,
//                                                                     1280 × 640 px JPEG (GitHub's
//                                                                     recommended size, < 1 MB)
//
// One more stable URL lives with the site icons, from the same drawing (src/lib/site-icons.mjs):
//   https://zurp-softworks.github.io/brand/avatar.png               the GitHub organisation avatar
//                                                                     480 × 480 px PNG
// And one, not an image, with the status badge of the product READMEs (src/lib/status-badge.mjs):
//   https://zurp-softworks.github.io/brand/status/<slug>.json       shields.io endpoint JSON, the
//                                                                     product's status (ticket #53)
// And two, SVG badges drawn by the site, with the licence badges of the product READMEs
// (src/lib/license-badge.mjs, ticket #75):
//   https://zurp-softworks.github.io/brand/badges/<slug>/software.svg   the software licence badge
//   https://zurp-softworks.github.io/brand/badges/<slug>/hardware.svg   the hardware licence badge
//                                                                     (an empty SVG when the
//                                                                     repository declares none)
// And two with the footer block of the product READMEs (content/readme-kit/product-footer.md, ticket #115):
//   https://zurp-softworks.github.io/brand/zurp-plate.webp          the zUrp SoftWorks plate (the one
//                                                                     heading every page), 800 px wide
//                                                                     WebP (~400 px displayed, 2×), its
//                                                                     proportions kept; also the image of the org
//                                                                     README's header
//   https://zurp-softworks.github.io/brand/signature.png            the signature, drawn from
//                                                                     content/site.yml (`signature`,
//                                                                     `header.subtitle`), 800 px wide
//                                                                     opaque PNG (src/lib/signature-image.mjs)
// And one for the site itself, not linked by a README: the social card of the home page, and of any
// page passing none (src/layouts/Layout.astro's default):
//   https://zurp-softworks.github.io/brand/site-card.jpg            the whole sign and, under it, the
//                                                                     motto (content/site.yml,
//                                                                     `header.subtitle`), 1200 × 630 px JPEG
//
// Plate, posters and icons are WebP; the social cards are JPEG (GitHub's upload form takes PNG, JPG or
// GIF). The plate and the cards are well under the 614 400-byte ceiling of scripts/check-dist.mjs,
// whatever a card shows. A poster is any picture a project chooses, and a detailed one would be over it:
// it is weighed, and made lighter until it holds (src/lib/poster-images.ts).
//
// HOW. Static endpoints write them at build time, from the SAME sources as the site, so they
// follow the next poster change on their own (nothing is copied by hand):
//   src/pages/brand/posters/[slug].webp.ts      ← each catalog product's `poster` (src/data/catalog.ts:
//                                                 the product repository's sheet)
//   src/pages/brand/shelf/[slug].webp.ts        ← the same `poster`, by the same code
//                                                 (src/lib/brand-posters.ts)
//   src/pages/brand/icons/[slug].webp.ts        ← each product's `icon` (src/data/catalog.ts;
//                                                 its size: src/lib/product-icon.mjs)
//   src/pages/brand/social/[slug].jpg.ts        ← each product's `poster`, `name`, `slogan`
//                                                 (composition: src/lib/social-card.mjs)
//   src/pages/brand/zurp-plate.webp.ts          ← src/assets/brand/zurp-softworks-sign.png
//   src/pages/brand/site-card.jpg.ts            ← src/assets/brand/zurp-softworks-sign.png and
//                                                 content/site.yml (src/lib/social-card.mjs)
//   src/pages/brand/signature.png.ts            ← content/site.yml (src/lib/signature-image.mjs)
// The README kit (its templates, content/readme-kit/, rendered by zurp-o-matic/readme-kit.mjs) links the
// README URLs; it writes the paths above — change both together, or never (zurp-o-matic/kit-urls.mjs
// fails when a URL the kit cites is not a file of dist/).
// The pixels go through Astro's own configured image service (sharp), the one the pages use.
// scripts/check-dist.mjs fails the build when one of these files is missing from dist/, with the
// slugs of the full catalog built (zurp-o-matic/catalog/built.mjs): a broken README link turns CI red.
// A poster read from a product repository is a local file too (.zurp-catalog/posters/<slug>.<ext>,
// imported by the content layer's image()): it has the same `fsPath`, and the same rule holds. An icon is a file
// (.zurp-catalog/icons/<slug>.<ext>), never an import (src/content.config.ts).

import { readFile } from 'node:fs/promises';
import type { ImageMetadata, LocalImageService } from 'astro';
import { getConfiguredImageService, imageConfig } from 'astro:assets';
import { sourcePath } from './source-path';

/** The paths a page names, relative to the site root. */
export const brandSocialPath = (slug: string) => `brand/social/${slug}.jpg`;
export const SITE_CARD_PATH = 'brand/site-card.jpg';

/** The READMEs' plate (the 2126 × 654 plate, 3.25:1): ~400 px displayed, at double density. */
export const BRAND_PLATE_WIDTH = 800;

/** The configured image service, which must encode here: the one that writes the images of the pages. */
export async function imageService(): Promise<LocalImageService> {
  const service = await getConfiguredImageService();
  if (!('transform' in service) || typeof service.transform !== 'function') {
    throw new Error('brand image: the configured image service cannot transform local images');
  }
  return service;
}

/**
 * Re-encodes an imported image as a WebP of the given width: upright, whole, in its proportions, never
 * enlarged. Reads the original file (src/lib/source-path.ts, which says what not to read of `image`). No
 * fallback: if it is ever missing, the build fails rather than publishing a wrong or empty file.
 */
export async function webpOf(image: ImageMetadata, width: number, quality: number): Promise<Uint8Array<ArrayBuffer>> {
  const fsPath = sourcePath(image);
  const service = await imageService();
  const source = await readFile(fsPath);
  const { data } = await service.transform(
    new Uint8Array(source),
    { src: fsPath, width, format: 'webp', quality },
    imageConfig,
  );
  return data as Uint8Array<ArrayBuffer>;
}

/** A WebP as an endpoint's Response. */
export const webpResponse = (bytes: Uint8Array<ArrayBuffer>) => new Response(bytes, { headers: { 'Content-Type': 'image/webp' } });

/** An imported image (src/assets/…) as a WebP of the given width, as an endpoint's Response. */
export const brandWebp = async (image: ImageMetadata, width: number, quality: number) => webpResponse(await webpOf(image, width, quality));
