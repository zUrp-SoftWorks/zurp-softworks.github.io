// The icon of a product as the site serves it: the image of 9_Assets/ its sheet names by `icon`, optional. The
// list of products of the organisation README (content/readme-kit/projects-table.md) shows it in place of the
// thumbnail of the poster, and nothing else does.
//
// The engine reads and judges it, as it does the poster (zurp-o-matic/catalog/read.mjs): a product whose icon is
// missing or cannot be shown has none, which the catalog's report says. The address and the size are the site's,
// below: the route that serves the icon (src/pages/brand/icons/[slug].webp.ts) and the guard that compares it with
// the repository's (scripts/lib/check-icons.mjs) share them.

import sharp from 'sharp';

/** Where the icons are served, relative to the site: the README kit links them there, it never changes. */
export const ICON_FOLDER = 'brand/icons';
/** The address of the icon of the product `slug` — not its `iconPath`, where its repository keeps it. */
export const servedIconPath = (slug) => `${ICON_FOLDER}/${slug}.webp`;
/** px: the square a served icon holds in. The list shows it 100 px wide: three times that, for a dense screen. */
export const ICON_SIDE = 300;

/** `image`, a file or its bytes, as the list shows it: upright, whole, in its proportions, its ground kept, never enlarged; a WebP. */
export const iconWebp = (image) => sharp(image).autoOrient().resize(ICON_SIDE, ICON_SIDE, { fit: 'inside', withoutEnlargement: true }).webp({ lossless: true }).toBuffer();
