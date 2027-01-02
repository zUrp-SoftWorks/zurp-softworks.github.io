// https://zurp-softworks.github.io/brand/icons/<slug>.webp, the icon of a product that has one
// (src/lib/product-icon.mjs): what the list of products of the organisation README
// (content/readme-kit/projects-table.md) shows in place of its poster. No page of the site shows it. Linked by
// URL from a GitHub README: never move or rename. Convention: src/lib/brand-images.ts.
import { join } from 'node:path';
import type { APIRoute } from 'astro';
import { getCatalog, type CatalogProduct } from '../../../data/catalog';
import { webpResponse } from '../../../lib/brand-images';
import { iconWebp } from '../../../lib/product-icon.mjs';
import { SNAPSHOT_DIR } from '../../../../zurp-o-matic/catalog/loader.mjs';

export async function getStaticPaths() {
  return (await getCatalog()).filter((p) => p.icon !== null).map((p) => ({ params: { slug: p.slug }, props: { product: p } }));
}

// The build's working directory is the site's root, as for the artifacts (src/data/catalog.ts).
export const GET: APIRoute<{ product: CatalogProduct }> = async ({ props }) => webpResponse(new Uint8Array(await iconWebp(join(process.cwd(), SNAPSHOT_DIR, props.product.icon!))));
