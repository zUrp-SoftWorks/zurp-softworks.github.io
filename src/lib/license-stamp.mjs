// The two licences of a product, as its repository declares them: identified (software: GitHub's
// detection of LICENSE; hardware: the first line of LICENSE-HARDWARE).
//
// THE RULES (the human's, 2026-10-06):
//   - the software licence is `LICENSE` at the root of the product's repository, as GitHub detects it
//     (`license` of the catalog: { spdx_id, name }, zurp-o-matic/catalog/source.mjs): its SPDX id
//     (`GPL-3.0`), its full name as the title; a LICENSE GitHub does not recognise
//     (`spdx_id: "NOASSERTION"`, name « Other ») → the generic label of content/licences.yml
//     (`software.unrecognised`), no name invented;
//   - the hardware licence is `LICENSE-HARDWARE` at the root of the same repository, which the engine
//     delivers as its text (`repoFiles` of zurp-o-matic.yml) and the site's interpretation makes the
//     product's `hardwareLicense` ({ title }, its first non-empty line: hardwareLicenseOf, through
//     src/lib/interpretation.mjs), looked up in the
//     titles of content/licences.yml (`hardware.titles`), case and spaces aside: a known title → its
//     short label, its full name as the title; an unknown one → the generic label
//     (`hardware.unrecognised`), the line as written as the title;
//   - no file → no licence of that kind: null here, never an error, and nothing shown for it — but on
//     the shelf label of the product, whose software licence then says NONE (the human's,
//     2026-12-27: `label.noLicence` of content/site.yml, placed by src/lib/sheet-page.mjs, shelfLabel);
//   - the site neither invents nor corrects a licence: a hardware licence in LICENSE (berserker's
//     CERN-OHL-S-2.0 today) is the SOFTWARE licence, because that is where the repository declares it.
//     Nothing here sorts licence ids into kinds.
//
// Plain JavaScript, so that the pages (src/lib/sheet-page.mjs), the licence badges
// (src/lib/license-badge.mjs), the post-build guard (scripts/check-dist.mjs) and the tests read the
// same licences in the same catalog.

import { licenseTitleKey } from './vocabulary.mjs';

/** The file of a member repository's root that declares its hardware licence (`repoFiles` of zurp-o-matic.yml). */
export const HARDWARE_LICENSE_FILE = 'LICENSE-HARDWARE';

/**
 * The hardware licence a LICENSE-HARDWARE file declares: its first non-empty line, trimmed (a byte
 * order mark dropped), as { title }; null for a file absent (null) or without any text (equivalent
 * to no licence).
 * @param {string | null | undefined} text the file's text, as the engine delivers it
 * @returns {{ title: string } | null}
 */
export function hardwareLicenseOf(text) {
  if (typeof text !== 'string') return null;
  const title = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).map((l) => l.trim()).find((l) => l !== '');
  return title ? { title } : null;
}

/** GitHub's `spdx_id` for a LICENSE file it found but could not identify. */
export const UNRECOGNISED = 'NOASSERTION';

/**
 * The software licence of a product (`license` of the catalog), or null when there is none.
 * @param {{ spdx_id?: string | null, name?: string | null } | null | undefined} license
 * @param {{ software: { unrecognised: string } }} texts content/licences.yml (licenseContent)
 * @returns {{ label: string, title: string | null } | null}
 */
export function softwareLicense(license, texts) {
  if (!license) return null;
  const spdx = typeof license.spdx_id === 'string' ? license.spdx_id.trim() : '';
  if (spdx && spdx !== UNRECOGNISED) {
    const name = typeof license.name === 'string' && license.name.trim() ? license.name.trim() : null;
    return { label: spdx, title: name };
  }
  return { label: texts.software.unrecognised, title: null };
}

/**
 * The hardware licence of a product (`hardwareLicense` of the catalog), or null when there is none.
 * @param {{ title?: string | null } | null | undefined} hardware
 * @param {{ hardware: { unrecognised: string, titles: Array<{ title: string, label: string, name: string }> } }} texts
 * @returns {{ label: string, title: string | null } | null}
 */
export function hardwareLicense(hardware, texts) {
  const title = typeof hardware?.title === 'string' ? hardware.title.trim() : '';
  if (!title) return null;
  const key = licenseTitleKey(title);
  const known = texts.hardware.titles.find((t) => licenseTitleKey(t.title) === key);
  return known ? { label: known.label, title: known.name } : { label: texts.hardware.unrecognised, title };
}

/**
 * The licence of `kind` of a product, or null.
 * @param {{ license?: any, hardwareLicense?: any }} product
 * @param {'software' | 'hardware'} kind
 * @param {any} texts content/licences.yml (licenseContent)
 */
export function productLicense(product, kind, texts) {
  if (kind === 'software') return softwareLicense(product.license, texts);
  if (kind === 'hardware') return hardwareLicense(product.hardwareLicense, texts);
  throw new Error(`licence: unknown kind ${JSON.stringify(kind)}`);
}
