// https://zurp-softworks.github.io/brand/zurp-plate.webp, the illuminated sign that heads every page,
// 800 px wide (about 400 px displayed, at double density), its proportions kept, nothing cropped nor
// retouched. Opaque: the same on GitHub's light and dark themes. Linked by the footer block of the
// product READMEs and by the organisation README's header (content/readme-kit/): never move or rename
// it. Convention: src/lib/brand-images.ts.
import type { APIRoute } from 'astro';
import sign from '../../assets/brand/zurp-softworks-sign.png';
import { BRAND_PLATE_WIDTH, brandWebp } from '../../lib/brand-images';

export const GET: APIRoute = () => brandWebp(sign, BRAND_PLATE_WIDTH, 80);
