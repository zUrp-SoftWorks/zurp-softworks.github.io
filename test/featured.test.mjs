// The setting `featured` of content/site.yml, and the languages of the alt text of a poster, through the
// build and the guard of dist/: on one copy of the site, a build being what the suite has of dearest. Its
// simulator holds Basilisk, which has the latest release, Berserker, which has no poster, and Golem, which
// has a poster and no release. In the same builds, the slogan of the product put forward, on its plate, and
// the engine, a product of the catalog there: the foot of every page leads to its page, by one link. The
// setting that is the slug of no product: test/check-dist.test.mjs; what the setting means, value by value:
// test/home.test.mjs (tests 6 and 7).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homeLanguageProblems, memberLangProblems, productPageProblems } from '../scripts/lib/check-page.mjs';
import { descendants, elementsWith, parseHtml } from '../scripts/lib/html.mjs';
import { slotFieldsOf } from '../src/lib/languages.mjs';
import { ASTRO, ROOT, boxesOf, builds, engineLines, mutant, offered, optionsIn, stockSaid, withFeatured, withSite } from './support.mjs';

test('1. the slug of a product without a release puts it forward, and the guard expects it; an alt text of a poster written in a language nothing else is: offered on the home page and on the product\'s, which check-dist passes, and told missing where a page does not hold it; that of a poster the product lacks is not a language of the home page; one product released, one in stock; the engine, which has its page, one link to it in the foot, its name and its version in it; the slogan of the product put forward on its plate, before the button, written by language or once, its category there or not, its last sign never alone on a line; a language of its slogan offered, not that of another product\'s', { timeout: 300_000 }, async () => {
  await withSite(['basilisk', 'berserker', 'golem'], (root, run) => {
    // Its releases with it: one product in stock, which the foot of every page says.
    for (const name of ['basilisk', 'basilisk.json']) cpSync(join(ROOT, 'catalog-simulator', 'releases', name), join(root, 'catalog-simulator', 'releases', name), { recursive: true });
    const engine = join(root, 'catalog-simulator', 'repos', 'zurp-o-matic', '9_Assets');
    mkdirSync(engine, { recursive: true });
    writeFileSync(join(engine, 'zurp.yml'), 'name: zurp-o-matic\nsection: software\nstatus: wip\ntagline: The engine.\ncategory: Test\n');
    const yml = join(root, 'content', 'site.yml');
    writeFileSync(yml, withFeatured(readFileSync(yml, 'utf8'), 'golem'));
    const sheet = (repo) => join(root, 'catalog-simulator', 'repos', repo, '9_Assets', 'zurp.yml');
    const writeAlt = (repo, alt) => writeFileSync(sheet(repo), mutant(readFileSync(sheet(repo), 'utf8'), /^posterAlt: >-\n(?: {2}.*\n)+/m, `posterAlt: ${alt}\n`));
    const html = (page) => readFileSync(join(root, 'dist', page), 'utf8');
    const write = (repo, field, value) => writeFileSync(sheet(repo), `${readFileSync(sheet(repo), 'utf8').replace(new RegExp(`^${field}:.*\\n`, 'm'), '')}${value === null ? '' : `${field}: ${value}\n`}`);
    /** The texts of the plate, in the order of the page: the mark of each, `lang` and text, in each version. */
    const plate = () => descendants(parseHtml(html('index.html'))).filter((n) => Object.keys(n.attrs).some((a) => /^data-new-/.test(a)));
    const marks = () => plate().map((n) => Object.keys(n.attrs).find((a) => /^data-new-/.test(a)).slice('data-new-'.length));
    const slogan = () => plate().filter((n) => 'data-new-slogan' in n.attrs).flatMap((n) => [n, ...descendants(n)]).filter((n) => n.text).map((n) => [n.attrs.lang ?? null, n.text]);
    writeAlt('golem', '{ en: The golem., de: Der Golem. }');
    // The space before a question mark, an ordinary one in the sheet, does not break on the page.
    write('golem', 'slogan', '{ en: Still made of clay?, fr: Encore en argile ?, it: Ancora di argilla? }');
    write('berserker', 'slogan', '{ en: Forward to the stars, pt: Rumo às estrelas }');
    assert.doesNotMatch(run(ASTRO, 'build'), /`featured`/, 'nothing to warn of');
    assert.equal(elementsWith(html('index.html'), 'data-home', 'new')[0].attrs['data-product'], 'golem');
    run('scripts/check-dist.mjs');
    assert.deepEqual(marks(), ['name', 'tagline', 'category', 'slogan', 'link']);
    const written = [['en', 'Still made of clay?'], ['fr', 'Encore en argile ?'], ['it', 'Ancora di argilla?']];
    assert.deepEqual(slogan(), written);
    assert.ok(html('index.html').includes('>Encore en argile\u00a0?<'));
    const forward = { slug: 'golem', slogan: Object.fromEntries(written) };
    assert.match(memberLangProblems(mutant(html('index.html'), /lang="fr"([^>]*>Encore en argile)/, 'lang="es"$1'), forward, [], 'p').join('\n'), /« Encore en argile.* » \(slogan\) is marked lang="es", its sheet writes it in \["en","fr","it"\]/);
    for (const page of ['index.html', 'basilisk/index.html', 'golem/index.html', 'zurp-o-matic/index.html']) {
      assert.deepEqual(stockSaid(html(page)), ['1'], page);
      // One link, whatever the lines: all of them are in it.
      const [cell] = elementsWith(html(page), 'data-foot-field', 'shelves');
      assert.deepEqual(descendants(parseHtml(cell.inner)).filter((n) => n.tag === 'a').map((n) => n.attrs.href), ['/zurp-o-matic/'], page);
      assert.match(cell.inner, /<dd\b[^>]*>\s*<a\b(?:(?!<\/a>)[\s\S])*<\/a>\s*<\/dd>/, page);
      const { version } = builds()[0];
      assert.deepEqual(engineLines(html(page)), ['zurp-o-matic', ...(version ? [version] : [])], page);
    }

    const golem = { name: 'Golem', slug: 'golem', posterPath: '9_Assets/golem.png', posterAlt: { en: 'The golem.', de: 'Der Golem.' } };
    // Italian, of its slogan alone: on the home page, which shows it, not on its page; the Portuguese of Berserker's nowhere.
    for (const [page, langs] of [['index.html', ['en', 'fr', 'it', 'de']], ['golem/index.html', ['en', 'fr', 'de']]]) {
      assert.deepEqual(offered(html(page)), langs, page);
      for (const box of boxesOf(html(page), 'golem', 'de')) assert.deepEqual(box, ['own', 'Der Golem.'], page);
    }
    const without = (page) => html(page).replaceAll('Der Golem.', '').replaceAll('&quot;de&quot;', '&quot;en&quot;');
    assert.deepEqual(homeLanguageProblems(html('index.html'), [golem]), []);
    assert.match(homeLanguageProblems(without('index.html'), [golem]).join(), /^dist\/index\.html: holds no version in de/);
    const missing = (page) => productPageProblems(page, golem, optionsIn).filter((p) => p.includes('holds no version'));
    assert.deepEqual(missing(html('golem/index.html')), []);
    assert.match(missing(without('golem/index.html')).join(), /^dist\/golem\/index\.html: holds no version in de/);

    writeAlt('berserker', '{ en: The berserker., es: El berserker. }');
    write('golem', 'category', null);
    write('golem', 'slogan', 'Still made of clay ?');
    run(ASTRO, 'build');
    assert.deepEqual(marks(), ['name', 'tagline', 'slogan', 'link'], 'without a category');
    assert.deepEqual(slogan(), [['en', 'Still made of clay ?']], 'written once: English');
    assert.ok(html('index.html').includes('>Still made of clay\u00a0?<'));
    assert.deepEqual(offered(html('index.html')), ['en', 'fr', 'de'], 'no Spanish: its poster is not shown');
  });
  assert.deepEqual([slotFieldsOf({ posterPath: null }).includes('posterAlt'), slotFieldsOf({ posterPath: 'a.png' }).includes('posterAlt')], [false, true]);
});
