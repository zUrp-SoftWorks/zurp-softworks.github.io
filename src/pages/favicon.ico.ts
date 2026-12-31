// /favicon.ico: the icon at 16 and 32 px, at the root where browsers and tools request it on their
// own (src/lib/site-icons.mjs).
import type { APIRoute } from 'astro';
import { icoFromPngs, icon } from '../lib/site-icons.mjs';

export const GET: APIRoute = async () => {
  const images = await Promise.all([16, 32].map(async (size) => ({ size, png: await icon(size) })));
  return new Response(icoFromPngs(images), { headers: { 'Content-Type': 'image/x-icon' } });
};
