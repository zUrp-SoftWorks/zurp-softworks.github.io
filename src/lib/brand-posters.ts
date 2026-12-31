// The box of a product at README size, 600 px wide — less for a poster too heavy at that width
// (src/lib/poster-images.ts) —, its own proportions, from the product's `poster`: what two routes serve, the
// same image at two stable addresses, brand/posters/<slug>.webp and brand/shelf/<slug>.webp
// (src/pages/brand/, which say who links each). A product published without a poster has neither.
// Convention: src/lib/brand-images.ts.
import type { APIRoute } from 'astro';
import { getCatalog, type CatalogProduct } from '../data/catalog';
import { webpResponse } from './brand-images';
import { posterWebp } from './poster-images';

/** A README column. */
const WIDTH = 600;

export async function getStaticPaths() {
  return (await getCatalog()).filter((p) => p.poster !== null).map((p) => ({ params: { slug: p.slug }, props: { product: p } }));
}

export const GET: APIRoute<{ product: CatalogProduct }> = async ({ props }) => webpResponse(await posterWebp(props.product.poster!, WIDTH));
