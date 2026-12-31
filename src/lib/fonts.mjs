// The licences of the fonts the site serves (src/styles/fonts.css), each at a stable address: the SIL Open
// Font License asks that every copy of a font come with its copyright notice and the licence, and the
// files of the fonts carry the notice alone. The texts are those of the npm packages the files come from.
//
// Read from the repository root (the working directory of the build and of the tests), as content/ is.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The npm package of each family served. */
export const FONT_PACKAGES = Object.freeze({
  'Barlow Condensed': '@fontsource/barlow-condensed',
  Archivo: '@fontsource-variable/archivo',
  'IBM Plex Mono': '@fontsource/ibm-plex-mono',
});

/** The name of a family in the addresses of the site. */
export const fontSlug = (family) => family.toLowerCase().replaceAll(' ', '-');

/** Where the licence of a family is served, from the root of the site. */
export const fontLicencePath = (family) => `fonts/${fontSlug(family)}-OFL.txt`;

/** The licence of a family, its copyright notice first, as its package writes it. */
export const fontLicence = (family, root = '.') => readFileSync(join(root, 'node_modules', FONT_PACKAGES[family], 'LICENSE'), 'utf8');
