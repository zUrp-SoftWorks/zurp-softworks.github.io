// The header, in its two forms (src/components/SiteHeader.astro): the full one and the bar that comes in
// with the scroll on the home page, the bar alone on a product's page; the fade (src/lib/header-fade.mjs);
// the light of the two signs, FORK with it (src/lib/sign-light.mjs, src/components/SignLight.astro, and the @keyframes of
// SiteHeader.astro); where the focus goes when the bar turns inert (src/components/HeaderFade.astro); the
// guards that hold them (scripts/lib/check-page.mjs, frameProblems; check-bar.mjs, barProblems and themeProblems;
// check-contrast.mjs, contrastCheck). No measure of the drawing is tested, on purpose. Run with `npm test`, after the build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readMarkdown, siteContent } from '../src/lib/content.mjs';
import { FADE_SPAN, INERT_BELOW, fadeProgress } from '../src/lib/header-fade.mjs';
import { FALTERS, FALTER_MAX, FALTER_MIN, FORKS, falterDelay, falterOf, keepFaltering, signToFalter } from '../src/lib/sign-light.mjs';
import { cascadeOf, keyframesOf, matches, splitTop, widthsOf } from '../scripts/lib/cascade.mjs';
import { pageInLanguage } from '../scripts/lib/check-languages.mjs';
import { frameProblems } from '../scripts/lib/check-page.mjs';
import { barProblems, themeProblems } from '../scripts/lib/check-bar.mjs';
import { contrastCheck } from '../scripts/lib/check-contrast.mjs';
import { MAX_FLASHES, animationsOf, changesOf, flashesIn } from '../scripts/lib/check-motion.mjs';
import { descendants, nameOf, parseHtml, pathOf } from '../scripts/lib/html.mjs';
import { DIST, NOT_BUILT, ROOT, STOCK, builds, cssOf, homePage, matters, mutant, pageOf, scriptWith } from './support.mjs';

const skip = { skip: NOT_BUILT };
/** The problems of the frame of a page, read in `lang`. */
const frame = (html, home, lang = 'en') => {
  const page = pageInLanguage(html, lang);
  return frameProblems(page, 'p', { home, site: siteContent(ROOT, lang), pitch: readMarkdown('home/pitch.md', ROOT, lang).trim(), builds: builds(), engineHref: null, stock: STOCK }).join('\n');
};
/** A part of a page, its tag with it. */
const cut = (html, re) => html.match(re)[0];
const FULL = /<header\b[^>]*data-fascia="full"[\s\S]*?<\/header>/;
const MOTTO = /<p\b[^>]*data-motto[\s\S]*?<\/p>/;
const PITCH = /<p\b[^>]*data-pitch[\s\S]*?<\/p>/;
const HOME_BAR = /<div\b[^>]*data-fascia="bar"[^>]*>/;

test('1. the fade: none at the top of the page, whole when the bottom of the bar meets the full header\'s, in proportion of the scroll between; a switch at the same point when a reduced motion is asked for', () => {
  const [full, bar] = [380, 80];
  const at = (y, reduce) => fadeProgress(y, full, bar, reduce);
  assert.deepEqual([0, 300 - FADE_SPAN, 300 - FADE_SPAN / 2, 300, 5000].map((y) => at(y)), [0, 0, 0.5, 1, 1]);
  assert.deepEqual([0, 299, 300, 5000].map((y) => at(y, true)), [0, 0, 1, 1]);
  assert.equal(fadeProgress(-30, full, bar), 0, 'a page pulled down past its top');
  // A full header hardly higher than the bar: the fade starts at the top, invisible still.
  assert.deepEqual([fadeProgress(0, 120, 80), fadeProgress(20, 120, 80), fadeProgress(40, 120, 80)], [0, 0.5, 1]);
  assert.deepEqual([fadeProgress(0, 80, 80), fadeProgress(1, 80, 80)], [0, 1]);
});

test('19. where the page stops, the bar is there or it is not, never between, however high the window; a page that scrolls far enough ends its fade where it always did', () => {
  // The two versions: a computer's full header and bar, a telephone's; the scroll at which the two meet.
  for (const [full, bar, meet] of [[320, 100, 220], [225, 89, 136]]) {
    for (let last = 0; last <= 400; last += 0.5) {
      for (const reduce of [false, true]) {
        // A browser gives the length of the scroll rounded, and may stop just before it.
        const at = (y) => fadeProgress(y, full, bar, reduce, last);
        assert.ok([0, 1].includes(at(last)) && at(last) === at(Math.max(0, last - 0.9)), `${full}: ${at(last)} at the bottom of a page that scrolls ${last} px`);
        assert.equal(at(0), 0);
      }
    }
    for (let y = 0; y <= meet + 50; y++) assert.equal(fadeProgress(y, full, bar, false, meet + 1), fadeProgress(y, full, bar), `${full}, at ${y}`);
    assert.ok(fadeProgress(meet - 1, full, bar, false, 5000) < 1 && fadeProgress(meet, full, bar, false, 5000) === 1);
  }
  // The case of the audit: 30 % at the bottom of a page that scrolls 150 px.
  assert.deepEqual([fadeProgress(150, 320, 100), fadeProgress(150, 320, 100, false, 150)], [0.3, 1]);
  assert.equal(fadeProgress(100, 320, 100, false, 100), 0, 'it stops before the fade would start');
});

test('20. the script gives the fade the length of the scroll: on a page that stops at 150 px, the bar is whole there, and hears the pointer; on one that stops at 100, it does not come', skip, () => {
  const shownAt = (length, y) => {
    const fade = fadeOf(homePage(), length);
    fade.scroll(y);
    return fade.bar();
  };
  assert.deepEqual(shownAt(5000, 150), ['0.3', true]);
  assert.deepEqual(shownAt(150, 150), ['1', false]);
  assert.deepEqual(shownAt(100, 100), ['0', true]);
});

test('2. the two forms pass, in both languages: on the home page the full header and the inert bar, on a product\'s page the bar alone, its <header>; the script of the light of the signs is on every page, the one of the fade on the home page alone; the languages and the listing have theirs', skip, () => {
  for (const lang of ['en', 'fr']) {
    assert.equal(frame(homePage(), true, lang), '', lang);
    for (const slug of ['starminator', 'chimera']) assert.equal(frame(pageOf(slug), false, lang), '', `${slug}, ${lang}`);
  }
  const scripts = (html) => [...html.matchAll(/<script\b/g)].length;
  assert.deepEqual([scripts(homePage()), scripts(pageOf('starminator'))], [4, 3]);
});

test('3. the guard of the header bites: the large sign on a product\'s page, a third sign, motto or button of the languages, French before English, a bar that is not inert, or is missing, a second <header>; in each form and each language, no motto or no pitch, another, the other language\'s, the pitch over the motto; the motto or the pitch said again under the header, of the home page or of a product\'s, but in what a member writes; a link that is not the sign\'s, a menu', skip, () => {
  const home = homePage();
  const page = pageOf('starminator');
  const full = cut(home, FULL);
  const sign = cut(home, /<img\b[^>]*data-sign="small"[^>]*>/);
  const langs = cut(home, /<nav\b[^>]*data-langs[\s\S]*?<\/nav>/);
  const motto = cut(home, MOTTO);
  const pitch = cut(home, PITCH);
  const bar = home.slice(home.search(HOME_BAR), home.indexOf('<main'));
  const says = (html, isHome, re, lang) => assert.match(frame(html, isHome, lang), re);
  // A product's page.
  says(mutant(page, '<body>', () => `<body>${full}`), false, /its header \[data-fascia\] is \[\["full","header"\],\["bar","header"\]\], expected \[\["bar","header"\]\]/);
  says(mutant(page, 'data-sign="small"', 'data-sign="home"'), false, /the bar: the sign \[data-sign\] is \[\["home","zUrp SoftWorks"\]\], expected one, small/);
  says(mutant(page, '<main', () => `${cut(home, /<img\b[^>]*data-sign="home"[^>]*>/)}<main`), false, /2 sign\(s\) \[data-sign\], expected 1/);
  says(mutant(page, 'data-fascia="bar"', 'data-fascia="bar" inert'), false, /the bar is inert: nobody can use/);
  // The home page.
  says(mutant(home, '<main', () => `${sign}<main`), true, /3 sign\(s\) \[data-sign\], expected 2/);
  says(mutant(home, '<main', () => `${motto}<main`), true, /3 motto\(s\) \[data-motto\], expected 2/);
  says(mutant(home, '<main', () => `${pitch}<main`), true, /3 pitch\(s\) \[data-pitch\], expected 2/);
  says(mutant(home, '<main', () => `${langs}<main`), true, /3 button of the languages\(s\) \[data-langs\], expected 2/);
  says(mutant(home, HOME_BAR, (x) => x.replace(/ inert(="[^"]*")?/, '')), true, /the bar is not inert as the page is served/);
  says(mutant(home, bar, () => mutant(bar, '<a class="sign" href="/"', '<a class="sign" href="/x/"')), true, /the bar: the small sign is not a link to the home page/);
  says(mutant(home, full, ''), true, /its header \[data-fascia\] is \[\["bar","div"\]\], expected \[\["full","header"\],\["bar","div"\]\]/);
  says(mutant(home, '<main', '<header></header><main'), true, /2 <header> of the page, expected one/);
  // Written by hand.
  const WORDS = { en: ['Our pain. Your gain.', 'Rewritten from scratch. Again.'], fr: ['Notre labeur. Votre bonheur.', 'On a tout refait. Encore.'] };
  const forms = [['full header', full, home, true], ['bar', bar, home, true], ['bar', cut(page, /<header\b[^>]*data-fascia="bar"[\s\S]*?<\/header>/), page, false]];
  for (const [what, form, at, isHome] of forms) {
    const wrong = (from, to, re, lang) => says(mutant(at, form, () => mutant(form, from, to)), isHome, new RegExp(`the ${what}: ${re}`), lang);
    wrong(/(<button\b[^>]*data-lang-choice="en"[\s\S]*?<\/button>)(\s*)(<button\b[^>]*data-lang-choice="fr"[\s\S]*?<\/button>)/, '$3$2$1', 'its languages are offered in the order \\["fr","en"\\]');
    // A menu, or one link of it.
    for (const more of ['<a href="/#catalog">CATALOG</a>', '<nav><ul><li><a href="/#catalog">CATALOG</a></li></ul></nav>']) wrong(langs, () => `${more}${langs}`, `its links lead to \\["/","/#catalog"\\], expected \\["/"\\]: no menu`);
    for (const [lang, [line, small]] of Object.entries(WORDS)) {
      const [other, otherSmall] = WORDS[lang === 'en' ? 'fr' : 'en'];
      const want = `, expected \\[\\["motto","${line}"\\],\\["pitch","${small}"\\]\\]`;
      wrong(motto, '', `it says \\[\\["pitch","${small}"\\]\\]${want}`, lang);
      wrong(pitch, '', `it says \\[\\["motto","${line}"\\]\\]${want}`, lang);
      wrong(new RegExp(`(${MOTTO.source})(\\s*)(${PITCH.source})`), '$3$2$1', `it says \\[\\["pitch","${small}"\\],\\["motto","${line}"\\]\\]${want}`, lang);
      for (const text of ['Another one.', other]) wrong(line, text, `it says \\[\\["motto","${text}"\\],\\["pitch","${small}"\\]\\]${want}`, lang);
      // The pitch is in a box for each sentence.
      const [first] = small.split(/(?<=\.) /);
      for (const text of ['Another one.', otherSmall.split(/(?<=\.) /)[0]]) wrong(`>${first}<`, `>${text}<`, `it says \\[\\["motto","${line}"\\],\\["pitch","${small.replace(first, text)}"\\]\\]${want}`, lang);
    }
  }
  // Said again: in capitals, broken by a tag; in the page, in its foot. The tagline of a product, its slogan and its manual are its member's.
  for (const [html, isHome, tagline] of [[home, true, 'data-new-tagline'], [home, true, 'data-new-slogan'], [page, false, 'data-tagline']]) {
    const [main] = html.match(/<main\b[^>]*>/);
    for (const [lang, lines] of Object.entries(WORDS)) {
      for (const [what, line] of [['motto', lines[0]], ['pitch', lines[1]]]) {
        for (const text of [line, line.toUpperCase(), line.replace('. ', '.</b> ').replace(/^/, '<b>')]) for (const [from, to] of [[main, `${main}<p>${text}</p>`], ['</footer>', `<p>${text}</p></footer>`]]) says(mutant(html, from, to), isHome, new RegExp(`it says the ${what} ".*" again, out of its header`), lang);
        assert.equal(frame(mutant(html, main, `${main}<p ${tagline}>${line}</p>`), isHome, lang), '');
      }
    }
  }
  const manual = /<div\b[^>]*data-manual-text[^>]*>/;
  for (const [lang, lines] of Object.entries(WORDS)) assert.equal(frame(mutant(pageOf('basilisk'), manual, (x) => `${x}<p>${lines.join(' ')}</p>`), false, lang), '');
});

test('4. the bar is on top of the screen and above everything, on an opaque ground; hidden as the home page is served, shown from the start on a product\'s page; each lost fails', skip, () => {
  const home = homePage();
  const page = pageOf('starminator');
  assert.deepEqual([...barProblems(home, cssOf(home), 'p'), ...barProblems(page, cssOf(page), 'p')], []);
  const says = (html, rule, re) => assert.match(barProblems(html, `${cssOf(html)}${rule}`, 'p').join('\n'), re);
  const BAR = 'body [data-fascia="bar"][class]';
  says(home, `${BAR}{position:absolute}`, /the bar is position: absolute, expected fixed/);
  says(page, `${BAR}{position:static}`, /the bar is position: static, expected sticky/);
  says(page, `${BAR}{top:-40px}`, /not at the top of the screen/);
  says(page, `@media (width < 640px){${BAR}{position:static}}`, /the bar is position: static/);
  says(home, `${BAR}{visibility:visible}`, /the bar is not hidden as the page is served/);
  says(home, `${BAR}[class][class]{visibility:hidden}`, /the bar never shows/);
  says(page, `${BAR}{opacity:var(--bar-shown,0)}`, /the bar fades \(opacity: 0\) on a page without the script/);
  says(home, `${BAR}{background-color:color-mix(in srgb,var(--abs) 90%,transparent)}`, /the ground of the bar is not opaque/);
  says(home, '.canopy{z-index:30}', /the bar \(z-index: 20\) is not above <div\.canopy\.canopy-yellow>/);
});

test('23. the colour given to the browser is the ground of the header, in its two forms, a plain #rrggbb; a header that changes alone, in one form or at one width, a tag that does, none, two, or one not every browser reads fails', skip, () => {
  const home = homePage();
  const page = pageOf('starminator');
  assert.deepEqual([...themeProblems(home, cssOf(home), 'p'), ...themeProblems(page, cssOf(page), 'p')], []);
  const says = (html, rule, re) => assert.match(themeProblems(html, `${cssOf(html)}${rule}`, 'p').join('\n'), re);
  // What the header is painted with, changed for all, then for one of its forms.
  says(home, ':root{--abs:var(--charcoal)}', /theme-color is #181716, the ground of the full header is #22211f\n.*the ground of the bar is #22211f/);
  says(page, ':root{--abs:var(--charcoal)}', /theme-color is #181716, the ground of the bar is #22211f/);
  says(home, 'body [data-fascia="full"][class]{background-color:var(--smoked)}', /^p: theme-color is #181716, the ground of the full header is #383632$/);
  says(home, 'body [data-fascia="bar"][class]{background-color:var(--smoked)}', /^p: theme-color is #181716, the ground of the bar is #383632$/);
  says(page, '@media (width < 640px){body [data-fascia="bar"][class]{background-color:var(--smoked)}}', /the ground of the bar is #383632/);
  says(page, 'body [data-fascia="bar"][class]{background-image:url(/x.png)}', /the ground of the bar cannot be read, .*an image under it/);
  const TAG = /<meta name="theme-color" content="([^"]*)"[^>]*>/;
  const given = (to) => mutant(page, TAG, to);
  says(given((tag) => tag.replace('#181716', '#22211f')), '', /theme-color is #22211f, the ground of the bar is #181716/);
  says(given((tag) => tag.replace('#181716', '#1a1716')), '', /theme-color is #1a1716/);
  assert.deepEqual(themeProblems(given((tag) => tag.replace('#181716', '#191815')), cssOf(page), 'p'), [], '1 per channel');
  for (const text of ['var(--abs)', 'color-mix(in srgb, #22211f 70%, black)', '#111', '']) says(given((tag) => tag.replace('#181716', text)), '', /theme-color is ".*", expected #rrggbb/);
  says(given(''), '', /0 <meta name="theme-color">, expected one/);
  says(given((tag) => `${tag}${tag}`), '', /2 <meta name="theme-color">, expected one/);
});

test('5. the contrast of the header is read at the two ends of its fade: the full header at rest, the bar once shown; a colour too dark in either fails, and so does an opacity that is not the fade, or a filter, on them or on any other text', skip, async () => {
  const under = await matters();
  const html = homePage();
  const css = cssOf(html);
  const check = (rule) => contrastCheck(html, `${css}${rule}`, 'p', under).problems;
  assert.deepEqual(check(''), []);
  const bites = (rule, re) => assert.match(check(rule).join('\n'), re);
  const [FULL_FORM, BAR] = ['body [data-fascia="full"][class]', 'body [data-fascia="bar"][class]'];
  for (const form of [FULL_FORM, BAR]) {
    bites(`${form} [data-motto]{color:var(--metal-lit)}`, /« Our pain\. Your gain\. » .*at rest: #[0-9a-f]{6} on #[0-9a-f]{6}.*, [1-3]\.\d+:1/);
    bites(`${form} [data-pitch]{color:var(--metal-lit)}`, /« Rewritten from scratch\. » .*at rest: #[0-9a-f]{6} on #[0-9a-f]{6}.*, [1-3]\.\d+:1/);
    bites(`${form} [data-motto]{opacity:.8}`, /opacity: \.8 on <p\.motto[^>]*>: its contrast cannot be read/);
    bites(`${form}{filter:brightness(.5)}`, /filter: brightness\(\.5\) on <(header\.full|div\.bar)/);
  }
  bites(`${BAR}{opacity:.9}`, /opacity: \.9 on <div\.bar/);
  bites(`${BAR}{opacity:calc(var(--bar-shown,0) * .9)}`, /opacity: calc\(var\(--bar-shown,0\) \* \.9\) on <div\.bar/);
  // All that the full header holds fades, the parts drawn by another component too.
  for (const part of ['div\\.words', 'nav\\.lang-choices']) bites(`${FULL_FORM}{--bar-shown:.4}`, new RegExp(`opacity: calc\\(1 - var\\(--bar-shown, ?0\\)\\) on <${part}`));
  // The fade is the header's: on another text, the same opacity fails, whatever its value is.
  for (const value of ['calc(1 - var(--bar-shown,0))', 'var(--bar-shown,1)']) bites(`main{opacity:${value}}`, /opacity: .*--bar-shown.* on <main>: its contrast cannot be read/);
  // The bar alone may be laid over the texts of the page.
  // On a product's page, whose name stands on the wall.
  const page = mutant(pageOf('starminator'), '<main', '<div class="over"></div><main');
  assert.match(contrastCheck(page, `${cssOf(page)}.over{position:fixed;top:0;background:var(--abs)}`, 'p', under).problems.join('\n'), /an element laid beside it by its position, which may lie under it \(<div\.over>\)/);
});

test('12. the pitch in the bar: shown on a computer, under the motto; on a telephone not displayed, so not read by a screen reader; the motto is there at every width, and both are in the full header', skip, () => {
  /** The widths, of those the CSS tells apart, where a text of a form is not displayed. */
  const lost = (html, css, form, mark) => {
    const cascade = cascadeOf(css);
    const text = descendants(parseHtml(html)).find((n) => mark in n.attrs && pathOf(n).some((p) => p.attrs['data-fascia'] === form));
    return widthsOf(css).filter((width) => pathOf(text).some((n) => cascade(n, ['display'], width)?.value === 'none'));
  };
  for (const html of [homePage(), pageOf('starminator')]) {
    const css = cssOf(html);
    const telephone = widthsOf(css).filter((width) => width < 860);
    assert.ok(telephone.includes(859) && widthsOf(css).includes(860));
    assert.deepEqual(lost(html, css, 'bar', 'data-pitch'), telephone);
    assert.deepEqual(lost(html, css, 'bar', 'data-motto'), []);
  }
  for (const mark of ['data-motto', 'data-pitch']) assert.deepEqual(lost(homePage(), cssOf(homePage()), 'full', mark), []);
});

/** What moves of a sign, `dark` where its light is low, and at rest: the glass over it, the light around it. */
const LIGHT = { after: { dark: 1, rest: 0 }, before: { dark: -1, rest: 1 } };
/** What gives the animations of a page — `nodes`, its elements — at a width, each with the element and the pseudo-element it plays on. */
const animated = (html, css, nodes = descendants(parseHtml(html))) => {
  const cascade = cascadeOf(css);
  const names = keyframesOf(css).map((k) => k.name);
  return (width) => nodes.flatMap((node) => [null, 'before', 'after'].flatMap((pseudo) => animationsOf(cascade(node, ['animation'], width, [], pseudo)?.value ?? '', names).map((a) => ({ ...a, node, pseudo }))));
};
/** The two signs, by their image: the large one of the home page, the small one of the bar. */
const [LARGE_SIGN, SMALL_SIGN] = ['home', 'small'];
/** The name of a sign, `node` the link its effects play on: its image's `data-sign`; null for another element. */
const signOf = (node) => (node.tag === 'a' ? (node.children[0]?.attrs['data-sign'] ?? null) : null);
const faltering = (html, sign = LARGE_SIGN, mark = FALTERS) => mutant(html, new RegExp(`<a class="sign(?="[^>]*>\\s*<img\\b[^>]*data-sign="${sign}")`), (x) => `${x} ${mark}`);
/** The page for a reader who asked for reduced motion. */
const stilled = (css) => css.replace(/\(prefers-reduced-motion:\s*no-preference\)/g, 'print');
/** The animations as « sign, pseudo-element, @keyframes »: an element that is not a sign by its own name. */
const played = (animations) => animations.map((a) => `${signOf(a.node) ?? nameOf(a.node)} ${a.pseudo} ${a.name}`);
const opacitiesOf = (frames) => frames.flatMap((f) => f.declarations.filter((d) => d.property === 'opacity').map((d) => Number(d.value)));

test('6. the light of the large sign, without a script: low, two hiccups, then whole, in 2 s at most; a falter lasts under half a second; three flashes at most in any second, the glass never darker than 75%; still, and whole, for a reader who asked for reduced motion; nothing else moves, on the home page nor on a product\'s', skip, () => {
  const home = homePage();
  const css = cssOf(home);
  const frames = new Map(keyframesOf(css).map((k) => [k.name, k.frames]));
  const still = stilled(css);
  const [lit, dipping, calm] = [animated(home, css), animated(faltering(home), css), animated(faltering(home), still)];
  const products = ['starminator', 'chimera'].map((slug) => [slug, animated(pageOf(slug), cssOf(pageOf(slug)))]);
  const large = descendants(parseHtml(home)).find((n) => signOf(n) === LARGE_SIGN);
  const opacities = [css, still].map((sheet) => cascadeOf(sheet));
  for (const width of widthsOf(css)) {
    const lights = lit(width);
    assert.deepEqual(lights.map((a) => [signOf(a.node), a.pseudo]), [[LARGE_SIGN, 'before'], [LARGE_SIGN, 'after']], `at ${width} px`);
    const falters = dipping(width);
    assert.ok([...lights, ...falters].every((a) => a.times === 1), 'each plays once: nothing runs between two falters');
    for (const { dark, rest, pseudo } of Object.entries(LIGHT).map(([key, value]) => ({ ...value, pseudo: key }))) {
      const [light, ...none] = lights.filter((a) => a.pseudo === pseudo);
      const [first, falter, ...more] = falters.filter((a) => a.pseudo === pseudo);
      assert.deepEqual([none, more], [[], []]);
      // The first stays in the list: taken out then put back, it would play again after each falter.
      assert.equal(first.name, light.name);
      assert.ok(light.duration <= 2 && falter.duration < 0.5, `${light.duration} s, ${falter.duration} s`);
      const [lighting, dips] = [light, falter].map((a) => changesOf(frames.get(a.name), a.duration));
      // Lit, dark, lit, dark, lit; and, from the light, dark, lit, dark, lit.
      assert.deepEqual(lighting.map((c) => Math.sign(c.by) * dark), [-1, 1, -1, 1, -1]);
      assert.deepEqual(dips.map((c) => Math.sign(c.by) * dark), [1, -1, 1, -1]);
      for (const changes of [lighting, dips]) assert.ok(flashesIn(changes) <= MAX_FLASHES);
      // Each ends, and a falter begins, at what the sign is at rest.
      const opacity = (name, i) => Number(frames.get(name).at(i).declarations.find((d) => d.property === 'opacity').value);
      assert.deepEqual([opacity(light.name, -1), opacity(falter.name, 0), opacity(falter.name, -1)], [rest, rest, rest]);
      assert.ok(Math.abs(opacity(light.name, 0) - rest) > 0.5, 'a low light first');
      // At rest, and still.
      for (const cascade of opacities) assert.equal(Number(cascade(large, ['opacity'], width, [], pseudo)?.value ?? 1), rest);
    }
    // The glass and the light around it turn at the same moments: together, no flash more.
    for (const set of [lights, falters.filter((a) => !lights.some((l) => l.name === a.name))]) {
      const [halo, glass] = set.map((a) => changesOf(frames.get(a.name), a.duration).map((c) => [c.from, c.to]));
      assert.deepEqual(halo, glass);
    }
    const glass = falters.filter((a) => a.pseudo === 'after').flatMap((a) => frames.get(a.name)).flatMap((f) => f.declarations.map((d) => Number(d.value)));
    assert.ok(Math.max(...glass) <= 0.75, `the glass at ${Math.max(...glass)}`);
    assert.equal(Math.max(...opacitiesOf(frames.get('glass-falters'))), 0.6, 'the falter of the large sign, as deep as it was');
    assert.deepEqual(calm(width), [], 'a reduced motion');
    for (const [slug, moves] of products) assert.deepEqual(moves(width), [], slug);
  }
});

test('7. the light of the small sign: whole from the start, on every page; a falter dips twice in under half a second, the glass 35 to 50% dark at the most, less than the large one\'s; it plays once, on the small sign alone; none for a reader who asked for reduced motion', skip, () => {
  for (const [where, html, lights] of [['home', homePage(), ['home before halo-lights', 'home after glass-lights']], ...['starminator', 'chimera'].map((slug) => [slug, pageOf(slug), []])]) {
    const css = cssOf(html);
    const frames = new Map(keyframesOf(css).map((k) => [k.name, k.frames]));
    const [rest, dipping, calm] = [animated(html, css), animated(faltering(html, SMALL_SIGN), css), animated(faltering(html, SMALL_SIGN), stilled(css))];
    const small = descendants(parseHtml(html)).find((n) => n.attrs['data-sign'] === 'small').parent;
    assert.equal(small.tag, 'a');
    for (const width of widthsOf(css)) {
      const at = `${where}, ${width} px`;
      assert.deepEqual(played(rest(width)), lights, `${at}: at rest, it does not light up`);
      const [others, own] = [false, true].map((is) => dipping(width).filter((a) => (signOf(a.node) === SMALL_SIGN) === is));
      assert.deepEqual(played(others), lights, `${at}: nothing else moves, the large sign does not light up again`);
      assert.deepEqual(own.map((a) => [a.pseudo, a.times]), [['before', 1], ['after', 1]], at);
      const [halo, glass] = own.map((a) => changesOf(frames.get(a.name), a.duration));
      assert.deepEqual(halo.map((c) => [c.from, c.to]), glass.map((c) => [c.from, c.to]), 'the two turn at the same moments');
      for (const { name, duration, pseudo } of own) {
        const { dark, rest: whole } = LIGHT[pseudo];
        const [changes, opacities] = [changesOf(frames.get(name), duration), opacitiesOf(frames.get(name))];
        assert.ok(duration < 0.5, `${at}: ${duration} s`);
        assert.deepEqual(changes.map((c) => Math.sign(c.by) * dark), [1, -1, 1, -1]);
        assert.ok(flashesIn(changes) <= MAX_FLASHES);
        assert.deepEqual([opacities[0], opacities.at(-1)], [whole, whole]);
        for (const sheet of [css, stilled(css)]) assert.equal(Number(cascadeOf(sheet)(small, ['opacity'], width, [], pseudo)?.value ?? 1), whole, `${at}: at rest`);
      }
      const darkest = Math.max(...opacitiesOf(frames.get(own[1].name)));
      assert.ok(darkest >= 0.35 && darkest <= 0.5, `${at}: the glass at ${darkest}`);
      assert.deepEqual(calm(width), [], `${at}: a reduced motion`);
    }
  }
});

test('13. FORK, on the large sign alone: the glass nearly black but for two windows, the light around it nearly out, for 0.8 to 1.2 s, in 2 s at most; it plays once, three flashes at most in any second, and ends at what the sign is at rest; nothing else moves; none for a reader who asked for reduced motion', skip, () => {
  const home = homePage();
  const css = cssOf(home);
  const frames = new Map(keyframesOf(css).map((k) => [k.name, k.frames]));
  const [forking, small, calm] = [animated(faltering(home, LARGE_SIGN, FORKS), css), animated(faltering(home, SMALL_SIGN, FORKS), css), animated(faltering(home, LARGE_SIGN, FORKS), stilled(css))];
  const glassOf = (html) => descendants(parseHtml(html)).find((n) => signOf(n) === LARGE_SIGN);
  const cascade = cascadeOf(css);
  for (const width of widthsOf(css)) {
    const at = `at ${width} px`;
    const moves = forking(width);
    assert.deepEqual(played(moves), ['home before halo-lights', 'home before halo-forks', 'home after glass-lights', 'home after glass-forks'], at);
    assert.deepEqual(played(small(width)), ['home before halo-lights', 'home after glass-lights'], `${at}: the small sign has no FORK`);
    assert.deepEqual(calm(width), [], `${at}: a reduced motion`);
    // The windows: two in one of the grounds of the glass, while FORK plays; none otherwise.
    const windows = (html) => Math.max(...splitTop(cascade(glassOf(html), ['background'], width, [], 'after').value, ',').map((ground) => (ground.match(/transparent/g) ?? []).length / 2));
    assert.deepEqual([windows(faltering(home, LARGE_SIGN, FORKS)), windows(faltering(home)), windows(home)], [2, 0, 0], at);
    const forks = moves.filter((a) => a.name.endsWith('-forks'));
    for (const { name, duration, times, pseudo } of forks) {
      const { dark, rest } = LIGHT[pseudo];
      const [changes, opacities] = [changesOf(frames.get(name), duration), opacitiesOf(frames.get(name))];
      assert.equal(times, 1);
      assert.ok(duration <= 2, `${duration} s`);
      assert.ok(flashesIn(changes) <= MAX_FLASHES);
      assert.deepEqual([opacities[0], opacities.at(-1)], [rest, rest], `${name} begins and ends at rest`);
      const lowest = dark > 0 ? Math.max(...opacities) : Math.min(...opacities);
      assert.ok(Math.abs(lowest - rest) >= 0.9, `${name}: ${lowest}`);
      // The four letters alone: from the end of the change that goes to the lowest light to the start of the next.
      const held = frames.get(name).filter((f) => f.declarations.some((d) => d.property === 'opacity' && Number(d.value) === lowest)).map((f) => f.at * duration);
      const alone = held.at(-1) - held[0];
      assert.ok(alone >= 0.8 && alone <= 1.2, `${name}: ${alone} s`);
      assert.ok(changes.every((c) => c.to <= held[0] + 1e-9 || c.from >= held.at(-1) - 1e-9), `${name}: nothing changes while they are alone`);
    }
    const [halo, glass] = forks.map((a) => changesOf(frames.get(a.name), a.duration).map((c) => [c.from, c.to]));
    assert.equal(forks[0].duration, forks[1].duration, 'the first over ends both');
    assert.deepEqual(halo, glass, 'the two turn at the same moments');
  }
});

test('8. a falter comes 40 to 60 s after the last, at random; one sign plays it, the small one when the bar is shown, else the large one when a part of it is on the screen, else none; none on a hidden tab, nor for a reader who asks for reduced motion', () => {
  assert.deepEqual([FALTER_MIN, FALTER_MAX], [40_000, 60_000]);
  assert.deepEqual([0, 0.25, 1].map(falterDelay), [40_000, 45_000, 60_000]);
  const seen = { hidden: false, reduced: false, bar: false, large: { top: 28, bottom: 290 }, height: 800 };
  const which = (change) => signToFalter({ ...seen, ...change });
  const edges = (top) => ({ large: { top, bottom: top + 262 } });
  // The top of the page, the bar shown over what is left of the large sign, the bottom of the page, a product's page.
  assert.deepEqual([which({}), which({ bar: true }), which({ bar: true, ...edges(-5000) }), which({ bar: true, large: null })], ['home', 'small', 'small', 'small']);
  assert.deepEqual([which(edges(-262)), which(edges(800)), which({ large: null })], [null, null, null], 'above the screen, under it, no large sign');
  assert.deepEqual([which(edges(-261)), which(edges(799))], ['home', 'home'], 'a part of it seen');
  for (const bar of [false, true]) assert.deepEqual([which({ bar, hidden: true }), which({ bar, reduced: true })], [null, null]);
});

test('14. one falter of the large sign in five is FORK, drawn at random; none of the small one\'s, for which nothing is drawn', () => {
  assert.notEqual(FORKS, FALTERS);
  const marks = (sign, draws) => draws.map((drawn) => falterOf(sign, () => drawn));
  assert.deepEqual(marks('home', [0, 0.1, 0.1999, 0.2, 0.5, 0.9999]), [FORKS, FORKS, FORKS, FALTERS, FALTERS, FALTERS]);
  const even = Array.from({ length: 1000 }, (_, i) => i / 1000);
  assert.equal(marks('home', even).filter((mark) => mark === FORKS).length, 200);
  assert.deepEqual(new Set(marks('small', even)), new Set([FALTERS]));
  assert.equal(falterOf('small', () => assert.fail('drawn for the small sign')), FALTERS);
});

test('9. between two falters, one timer waits; the wait is drawn anew each time, and which sign falters is asked when the time comes: none, that one is skipped, the next waits; which falter the large one plays is drawn then too', () => {
  const waiting = [];
  // A wait, FORK or not for the large sign, a wait... : nothing but the wait when no sign falters, or the small one.
  const drawn = [0, 0.1, 0.5, 0.9, 0.75, 1, 0.25];
  const falters = [];
  let sign = 'home';
  keepFaltering((name, mark) => falters.push(`${name} ${mark}`), () => sign, { wait: (then, ms) => waiting.push({ then, ms }), random: () => drawn.shift() });
  const waits = [];
  const pass = () => {
    assert.equal(waiting.length, 1, 'one timer waits');
    const { then, ms } = waiting.pop();
    waits.push(ms);
    then();
  };
  assert.deepEqual(falters, [], 'none as the page loads');
  pass();
  assert.deepEqual(falters, [`home ${FORKS}`]);
  pass();
  assert.deepEqual(falters, [`home ${FORKS}`, `home ${FALTERS}`]);
  // The reader asks for reduced motion during the visit, then no more, and has scrolled.
  sign = null;
  pass();
  assert.equal(falters.length, 2);
  sign = 'small';
  pass();
  assert.deepEqual(falters.slice(2), [`small ${FALTERS}`]);
  assert.equal(waiting.length, 1);
  assert.deepEqual([...waits, waiting[0].ms], [40_000, 50_000, 55_000, 60_000, 45_000]);
  assert.deepEqual(drawn, [], 'every number drawn is used');
});

/**
 * The script of the light, as a page serves it, played on that page without a browser: `nodes`, its
 * elements, which the script marks; `env`, what the reader does, and `drawn`, what chance draws; `pass`, the time of a falter come, and
 * the end of its animations when `over` is said.
 */
function lightOf(html) {
  const nodes = descendants(parseHtml(html));
  const env = { hidden: false, reduced: false, top: 28, drawn: 0.5 };
  const [timers, listeners] = [[], []];
  const element = (node) =>
    node && {
      closest: (selector) => element(pathOf(node).findLast((n) => matches(selector, n))) ?? null,
      hasAttribute: (name) => name in node.attrs,
      getBoundingClientRect: () => ({ top: env.top, bottom: env.top + 262 }),
      addEventListener: (type, then) => listeners.push({ node, type, then }),
      classList: {
        add: (name) => (node.attrs.class += ` ${name}`),
        remove: (...names) => (node.attrs.class = node.attrs.class.split(' ').filter((c) => !names.includes(c)).join(' ')),
      },
    };
  const page = { querySelector: (selector) => element(nodes.find((n) => matches(selector, n))) ?? null, get hidden() { return env.hidden; } };
  const view = { innerHeight: 800, matchMedia: () => ({ get matches() { return env.reduced; } }) };
  const chance = Object.assign(Object.create(Math), { random: () => env.drawn });
  new Function('document', 'window', 'setTimeout', 'Math', scriptWith(html, FALTERS))(page, view, (then, ms) => timers.push({ then, ms }), chance);
  return {
    nodes,
    env,
    pass() {
      assert.equal(timers.length, 1, 'one timer waits, for the two signs');
      const { then, ms } = timers.pop();
      assert.ok(ms >= FALTER_MIN && ms <= FALTER_MAX, `${ms} ms`);
      then();
    },
    over: (type) => listeners.filter((l) => l.type === type && [FALTERS, FORKS].some((mark) => l.node.attrs.class.split(' ').includes(mark))).forEach((l) => l.then()),
  };
}

test('10. the script as it is served: on the home page the large sign falters until the bar stops being inert, half-way through its fade, then the small one, down to the bottom of the page; on a product\'s page, the small one; none on a hidden tab nor when a reduced motion is asked for during the visit; when chance says FORK, the large sign plays it, and the small one its falter as ever; once a falter is over, nothing is left of it, and the large sign does not light up again', skip, () => {
  const LIGHTS = ['home before halo-lights', 'home after glass-lights'];
  const LARGE = ['home before halo-lights', 'home before halo-falters', 'home after glass-lights', 'home after glass-falters'];
  const FORK = ['home before halo-lights', 'home before halo-forks', 'home after glass-lights', 'home after glass-forks'];
  const SMALL = ['small before small-halo-falters', 'small after small-glass-falters'];
  for (const [html, isHome] of [[homePage(), true], [pageOf('starminator'), false]]) {
    const css = cssOf(html);
    const { nodes, env, pass, over } = lightOf(html);
    const moving = () => played(animated(null, css, nodes)(1280));
    const rest = isHome ? LIGHTS : [];
    const small = [...rest, ...SMALL];
    const bar = nodes.find((n) => n.attrs['data-fascia'] === 'bar');
    /** The page scrolled at `y`, its full header 380 px high, its bar 80: the fade is from 200 to 300. */
    const scroll = (y) => {
      env.top = 28 - y;
      if (!isHome) return;
      if (fadeProgress(y, 380, 80) < INERT_BELOW) bar.attrs.inert = '';
      else delete bar.attrs.inert;
    };
    assert.deepEqual(moving(), rest, 'as the page loads');
    for (const [y, want] of [[0, LARGE], [249, LARGE], [250, small], [300, small], [5000, small], [0, LARGE]]) {
      for (const end of ['animationend', 'animationcancel']) {
        for (const [drawn, large] of [[0.2, want], [0.19, want === LARGE ? FORK : want]]) {
          env.drawn = drawn;
          scroll(y);
          pass();
          assert.deepEqual(moving(), isHome ? large : SMALL, `at ${y} px, ${drawn} drawn`);
          over(end);
          assert.deepEqual(moving(), rest, `at ${y} px, ${drawn} drawn, after it (${end})`);
        }
      }
      // Whatever chance says: 0.19, FORK, is still drawn.
      for (const asked of ['hidden', 'reduced']) {
        env[asked] = true;
        pass();
        assert.deepEqual(moving(), rest, `at ${y} px, ${asked}`);
        env[asked] = false;
      }
    }
  }
});

/**
 * The script of the fade, as the home page serves it, played on that page without a browser. `scroll` puts
 * the page at `y` px, of the `length` it scrolls, `focus` the focus on an element of the bar; `held` says what has it, and in which form;
 * `bar` how much of the bar is shown, and whether it is inert.
 */
function fadeOf(html, length = 5000) {
  const nodes = descendants(parseHtml(html));
  const listeners = [];
  const view = { scrollY: 0, innerHeight: 900, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: (type, then) => listeners.push({ type, then }) };
  const page = { activeElement: null, documentElement: { scrollHeight: 900 + length } };
  const said = new Map();
  const made = new Map();
  const element = (node) => {
    if (!node) return null;
    if (!made.has(node)) {
      made.set(node, {
        node,
        offsetHeight: node.attrs['data-fascia'] === 'full' ? 320 : 100,
        style: { setProperty: (name, value) => said.set(node, value) },
        classList: { toggle() {} },
        getAttribute: (name) => node.attrs[name] ?? null,
        contains: (other) => pathOf(other.node).includes(node),
        querySelector: (selector) => element(descendants(node).find((n) => matches(selector, n))),
        // What an inert form holds has no focus; an element that is neither a link nor a button has one only when it is given a tabindex.
        focus() {
          const inert = pathOf(node).some((n) => 'inert' in n.attrs);
          if (!inert && (['a', 'button'].includes(node.tag) || 'tabindex' in node.attrs)) page.activeElement = this;
        },
        toggleAttribute(name, on) {
          if (on) node.attrs[name] = '';
          else delete node.attrs[name];
          if (on && page.activeElement && this.contains(page.activeElement)) page.activeElement = null;
        },
      });
    }
    return made.get(node);
  };
  page.querySelector = (selector) => element(nodes.find((n) => matches(selector, n)));
  new Function('document', 'window', 'requestAnimationFrame', scriptWith(html, 'preventScroll'))(page, view, (then) => then());
  return {
    scroll(y) {
      view.scrollY = y;
      for (const l of listeners.filter((x) => x.type === 'scroll')) l.then();
    },
    focus: (wanted) => element(nodes.find((n) => pathOf(n).some((p) => p.attrs['data-fascia'] === 'bar') && wanted(n))).focus(),
    bar() {
      const node = nodes.find((n) => n.attrs['data-fascia'] === 'bar');
      return [said.get(node), 'inert' in node.attrs];
    },
    held() {
      const node = page.activeElement?.node;
      return node ? [node.tag, node.attrs['data-lang-choice'] ?? null, pathOf(node).find((p) => 'data-fascia' in p.attrs)?.attrs['data-fascia']] : null;
    },
  };
}

test('11. the focus is not lost when the bar turns inert again: a language hands it to the same language of the full header, the small sign to the large one, a link as it is; it stays where it is until then', skip, () => {
  const html = homePage();
  for (const [wanted, from, to] of [
    [(n) => n.tag === 'a', ['a', null, 'bar'], ['a', null, 'full']],
    [(n) => n.attrs['data-lang-choice'] === 'en', ['button', 'en', 'bar'], ['button', 'en', 'full']],
    [(n) => n.attrs['data-lang-choice'] === 'fr', ['button', 'fr', 'bar'], ['button', 'fr', 'full']],
  ]) {
    const { scroll, focus, held } = fadeOf(html);
    focus(wanted);
    assert.equal(held(), null, 'the bar is inert at the top of the page');
    scroll(900);
    focus(wanted);
    assert.deepEqual(held(), from);
    // The fade is from 120 to 220: half-way at 170.
    scroll(170);
    assert.deepEqual(held(), from);
    scroll(169);
    assert.deepEqual(held(), to);
    scroll(0);
    assert.deepEqual(held(), to);
  }
});

test('21. the large sign is a link to the home page, all its image, without a script: in the one <h1>, one stop of the keyboard, both read as the name of the site; nothing the header draws takes the click from it', skip, () => {
  const html = homePage();
  const css = cssOf(html);
  for (const page of [html, faltering(html), faltering(html, LARGE_SIGN, FORKS)]) {
    const nodes = descendants(parseHtml(page));
    const [image] = nodes.filter((n) => n.attrs['data-sign'] === LARGE_SIGN);
    const link = image.parent;
    assert.deepEqual([link.tag, link.attrs.href, link.attrs.target, link.children.length, image.attrs.alt], ['a', '/', undefined, 1, 'zUrp SoftWorks']);
    assert.deepEqual(nodes.filter((n) => n.tag === 'h1'), [link.parent]);
    assert.deepEqual([link.parent.children.length, Object.keys(link.parent.attrs).filter((name) => /^(tabindex|title|role|aria-)/.test(name))], [1, []]);
    const cascade = cascadeOf(css);
    for (const width of widthsOf(css)) {
      const value = (node, property, pseudo) => cascade(node, [property], width, [], pseudo)?.value ?? null;
      const at = `at ${width} px`;
      // The link is a box, as large as its image; the glass over it lets the click through, the light is behind it.
      assert.deepEqual([value(link, 'display'), value(image, 'display'), value(link, 'width'), value(image, 'width')], ['block', 'block', '100%', '100%'], at);
      assert.deepEqual([value(link, 'pointer-events', 'after'), value(link, 'z-index', 'before')], ['none', '-1'], at);
      // The pointer is the browser's own for a link.
      for (const n of [...pathOf(image)]) assert.deepEqual([value(n, 'pointer-events'), value(n, 'cursor')], [null, null], `${at}: ${nameOf(n)}`);
    }
  }
});

test('22. the guard of the header bites on the large sign: no link, one that leads elsewhere, one too many, one that is not in the <h1>; a stop of the keyboard lost, or one more; a title read as something else than the name of the site', skip, () => {
  const home = homePage();
  const sign = cut(home, /<a class="sign"[^>]*>\s*<img\b[^>]*data-sign="home"[^>]*>\s*<\/a>/);
  const image = cut(sign, /<img\b[^>]*>/);
  const NOT_LED = 'the large sign is not a link to the home page, in the <h1>';
  const says = (from, to, ...wants) => {
    for (const lang of ['en', 'fr']) {
      const said = frame(mutant(home, from, to), true, lang);
      for (const want of wants) assert.ok(said.includes(`the full header: ${want}`), `${want}, expected in: ${said}`);
    }
  };
  const stops = (tags) => `the keyboard stops on ${JSON.stringify(tags)} in its <h1>, expected the link of the sign alone`;
  // Lost.
  says(sign, () => image, 'its links lead to [], expected ["/"]: no menu', NOT_LED, stops([]));
  says(sign, () => sign.replace(' href="/"', ''), 'its links lead to [], expected ["/"]: no menu', NOT_LED);
  // Elsewhere.
  for (const href of ['/#catalog', '/starminator/', 'https://github.com/zUrp-SoftWorks']) says(sign, () => sign.replace('href="/"', `href="${href}"`), `its links lead to ["${href}"], expected ["/"]: no menu`, NOT_LED);
  // One too many: beside it, in the <h1>, among the texts.
  says(sign, () => `${sign}<a href="/">x</a>`, 'its links lead to ["/","/"], expected ["/"]: no menu', stops(['a', 'a']));
  says('<div class="words"', '<a href="/#catalog">CATALOG</a><div class="words"', 'its links lead to ["/","/#catalog"], expected ["/"]: no menu');
  // The link beside its image, or out of the title.
  says(sign, () => `${image}<a href="/"></a>`, NOT_LED);
  says(/<h1\b[^>]*>([\s\S]*?)<\/h1>/, '<h1></h1>$1', NOT_LED);
  // The keyboard.
  says(sign, () => sign.replace('<a ', '<a tabindex="-1" '), stops([]));
  says(sign, () => sign.replace('<img', '<img tabindex="0"'), stops(['a', 'img']));
  // What a screen reader reads.
  says(sign, () => sign.replace('<a ', '<a aria-label="zUrp SoftWorks — home" '), 'its <h1> is not read as the name of the sign alone: ["zUrp SoftWorks — home"]');
  says('<h1', '<h1 aria-label="Home"', 'its <h1> is not read as the name of the sign alone: ["Home"]');
  says(sign, () => sign.replace('</a>', '<span>Home</span></a>'), 'its <h1> is not read as the name of the sign alone: ["Home"]');
  says(sign, () => sign.replace('<a ', '<a aria-hidden="true" '), 'its <h1> is not read as the name of the sign alone, it is hidden from a screen reader');
});
