// /icon-192.png: the icon at 192 × 192 px, for Android and pinned tabs (src/lib/site-icons.mjs).
import type { APIRoute } from 'astro';
import { icon, pngResponse } from '../lib/site-icons.mjs';

export const GET: APIRoute = async () => pngResponse(await icon(192));
