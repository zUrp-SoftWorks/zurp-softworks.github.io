// /favicon-32.png: the icon of the browser tab, 32 × 32 px (src/lib/site-icons.mjs).
import type { APIRoute } from 'astro';
import { icon, pngResponse } from '../lib/site-icons.mjs';

export const GET: APIRoute = async () => pngResponse(await icon(32));
