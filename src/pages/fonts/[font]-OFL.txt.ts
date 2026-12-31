// /fonts/<font>-OFL.txt: the licence of each font the site serves (src/lib/fonts.mjs).
import type { APIRoute } from 'astro';
import { FONT_PACKAGES, fontLicence, fontSlug } from '../../lib/fonts.mjs';

export const getStaticPaths = () => Object.keys(FONT_PACKAGES).map((family) => ({ params: { font: fontSlug(family) }, props: { family } }));

export const GET: APIRoute<{ family: string }> = ({ props }) => new Response(fontLicence(props.family), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
