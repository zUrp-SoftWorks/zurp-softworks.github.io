// /favicon-16.png: the icon of the browser tab, 16 × 16 px (src/lib/site-icons.mjs).
import type { APIRoute } from 'astro';
import { icon, pngResponse } from '../lib/site-icons.mjs';

export const GET: APIRoute = async () => pngResponse(await icon(16));
