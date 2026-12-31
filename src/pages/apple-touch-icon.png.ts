// /apple-touch-icon.png: the icon at 180 × 180 px, for the iOS home screen, which also requests this
// exact path on its own: it stays at the root (src/lib/site-icons.mjs).
import type { APIRoute } from 'astro';
import { icon, pngResponse } from '../lib/site-icons.mjs';

export const GET: APIRoute = async () => pngResponse(await icon(180));
