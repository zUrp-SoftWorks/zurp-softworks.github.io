// https://zurp-softworks.github.io/brand/site-card.jpg, the social card of the home page and of any
// page that passes none (src/layouts/Layout.astro's default): the sign and, from content/site.yml, the motto (src/lib/social-card.mjs, siteCard).
// One card for every language: the motto in English.
import type { APIRoute } from 'astro';
import sign from '../../assets/brand/zurp-softworks-sign.png';
import { sourcePath } from '../../lib/source-path';
import { siteContent } from '../../lib/content.mjs';
import { siteCard } from '../../lib/social-card.mjs';

export const GET: APIRoute = async () => new Response(new Uint8Array(await siteCard(sourcePath(sign), siteContent().header.subtitle)), { headers: { 'Content-Type': 'image/jpeg' } });
