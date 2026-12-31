// https://zurp-softworks.github.io/brand/social/<slug>.jpg, the card of a product, 1280 × 640 px: its
// page's og:image, and the « Social preview » of its repository, uploaded by hand (readme-kit/README.md):
// never move or rename. Composition: src/lib/social-card.mjs; a product without a poster has the box
// the site draws for it (src/lib/provisional-box.mjs). A slogan the sheet writes by language: an image
// cannot change with its reader, it is drawn in English, else in the first language written.
import type { APIRoute } from 'astro';
import { getCatalog, type CatalogProduct } from '../../../data/catalog';
import { sourcePath } from '../../../lib/source-path';
import { siteContent } from '../../../lib/content.mjs';
import { fixedOf } from '../../../lib/languages.mjs';
import { provisionalBox } from '../../../lib/provisional-box.mjs';
import { socialCard } from '../../../lib/social-card.mjs';

export async function getStaticPaths() {
  return (await getCatalog()).map((p) => ({ params: { slug: p.slug }, props: { product: p } }));
}

export const GET: APIRoute<{ product: CatalogProduct }> = async ({ props }) => {
  const { poster, name, slogan } = props.product;
  const publisher = siteContent().name;
  const box = poster ? sourcePath(poster) : await provisionalBox(name, publisher);
  const card = await socialCard(box, { name, slogan: fixedOf(slogan) as string | null | undefined, publisher });
  return new Response(new Uint8Array(card), { headers: { 'Content-Type': 'image/jpeg' } });
};
