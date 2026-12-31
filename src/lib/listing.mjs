// The listing for the curious: three lines of BASIC, then the address of the organisation on GitHub. Who
// reads the source of a page finds them in a comment at its top, who opens the console of the browser in one
// ordinary message — never anything that looks like an error. Nothing of it is shown, nor read by a screen
// reader. `GOTO 10` starts all over again: it is the pitch, in code. src/layouts/Layout.astro places both on
// every page.
//
// What it prints is content/'s, in English whatever the reader's language is (it is a BASIC of 1986), in
// capitals: the motto (site.yml, `header.subtitle`) and the pitch (home/pitch.md); the address is `org.url`.
// The capitals are made here, by the build: a page read in French holds no English sentence as written.

import { readMarkdown, siteContent } from './content.mjs';

/**
 * A text of content/ between the quotes of a PRINT, on one line. This BASIC has no way to write a quote in a
 * string: an apostrophe takes its place. Two hyphens in a row could close the comment: a blank parts them.
 */
const printed = (text) => text.replace(/(?:\s|&nbsp;)+/g, ' ').trim().toUpperCase().replace(/"/g, "'").replace(/-(?=-)/g, '- ');

/** The listing and the address, as text. A `>` in an address is written as addresses write it: it closes no comment. */
export const listingOf = ({ motto, pitch, url }) => [`10 PRINT "${printed(motto)}"`, `20 PRINT "${printed(pitch)}"`, '30 GOTO 10', '', url.trim().replace(/>/g, '%3E')].join('\n');

/** The listing of the site, from content/ under `root`. */
export function siteListing(root) {
  const { header, org } = siteContent(root);
  return listingOf({ motto: header.subtitle, pitch: readMarkdown('home/pitch.md', root), url: org.url });
}

/** The comment of a page that holds `listing`. */
export const listingComment = (listing) => `<!--\n\n${listing}\n\n-->`;

/** The inline script that says `listing` in the console, once. No `<` in it: no text can close its element. */
export const listingScript = (listing) => `console.log(${JSON.stringify(listing).replace(/</g, '\\u003c')});`;
