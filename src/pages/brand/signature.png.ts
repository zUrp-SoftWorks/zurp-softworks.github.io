// https://zurp-softworks.github.io/brand/signature.png, the signature of the product READMEs' footer,
// drawn from content/site.yml at each build (src/lib/signature-image.mjs). Linked by the footer block
// pasted once in each repository (content/readme-kit/product-footer.md): never move or rename it.
import type { APIRoute } from 'astro';
import { siteContent } from '../../lib/content.mjs';
import { signaturePng, signatureTexts } from '../../lib/signature-image.mjs';

export const GET: APIRoute = async () =>
  new Response(await signaturePng(signatureTexts(siteContent())), { headers: { 'Content-Type': 'image/png' } });
