// /<slug>/box.webp: the box the site draws for a product without a poster
// (src/lib/provisional-box.mjs); none for a product that has its own.
import type { APIRoute } from 'astro';
import { getCatalog, type CatalogProduct } from '../../data/catalog';
import { siteContent } from '../../lib/content.mjs';
import { provisionalBoxWebp } from '../../lib/provisional-box.mjs';

export async function getStaticPaths() {
  return (await getCatalog()).filter((p) => p.poster === null).map((p) => ({ params: { slug: p.slug }, props: { product: p } }));
}

export const GET: APIRoute<{ product: CatalogProduct }> = async ({ props }) =>
  new Response(new Uint8Array(await provisionalBoxWebp(props.product.name, siteContent().name)), { headers: { 'Content-Type': 'image/webp' } });
