// https://zurp-softworks.github.io/brand/avatar.png, the GitHub organisation's avatar, 480 × 480 px
// (src/lib/site-icons.mjs). The human downloads it and uploads it in the organisation's Settings →
// Profile picture (readme-kit/README.md): never move or rename it.
import type { APIRoute } from 'astro';
import { AVATAR_SIZE, icon, pngResponse } from '../../lib/site-icons.mjs';

export const GET: APIRoute = async () => pngResponse(await icon(AVATAR_SIZE));
