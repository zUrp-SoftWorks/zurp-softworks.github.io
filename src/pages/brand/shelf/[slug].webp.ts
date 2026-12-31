// https://zurp-softworks.github.io/brand/shelf/<slug>.webp, the box of a product as the shelves of the home
// page show it, at README size: the image brand/posters/<slug>.webp serves too (src/lib/brand-posters.ts).
// The thumbnail of the list of products of the organisation README (content/readme-kit/projects-table.md):
// every product with a poster has this address, a product without one has none. Linked by URL from a GitHub
// README: never move or rename. Convention: src/lib/brand-images.ts.
export { GET, getStaticPaths } from '../../../lib/brand-posters';
