import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import {
  build,
  defaultLanguage,
  languages,
  loadDictionaries,
  pagePath,
  renderPage,
} from './build.mjs';

const siteUrl = 'https://example.test/soul/';
let output;
let dictionaries;
let sitemap;
const pages = {};

const shape = (value) =>
  Array.isArray(value)
    ? value.every((item) => typeof item === 'string')
      ? `list(${value.length})`
      : value.map(shape)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, shape(value[key])]),
        )
      : typeof value;

const strings = (value, path = []) =>
  Array.isArray(value)
    ? value.flatMap((item, index) => strings(item, [...path, index]))
    : value && typeof value === 'object'
      ? Object.entries(value).flatMap(([key, item]) => strings(item, [...path, key]))
      : [[path.join('.'), value]];

const escapeHtml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const visibleText = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

before(async () => {
  output = await mkdtemp(join(tmpdir(), 'soul-site-'));
  await build({ output, siteUrl });
  dictionaries = await loadDictionaries();
  for (const lang of languages)
    pages[lang] = await readFile(join(output, pagePath(lang), 'index.html'), 'utf8');
  sitemap = await readFile(join(output, 'sitemap.xml'), 'utf8');
});

after(() => rm(output, { recursive: true, force: true }));

describe('translations', () => {
  test('every language has exactly the same texts, lists and list lengths', () => {
    const reference = shape(dictionaries[defaultLanguage]);
    for (const lang of languages) assert.deepEqual(shape(dictionaries[lang]), reference, lang);
  });

  test('no text is empty or left untranslated by accident', () => {
    for (const lang of languages)
      for (const [path, value] of strings(dictionaries[lang]))
        assert.ok(String(value).trim().length > 0, `${lang}: ${path} is empty`);

    const shared = new Set(['nav.github', 'install.tabMac', 'lang', 'ogLocale', 'name', 'short']);
    const sameInBoth = new Set(['pt:install.tabs']);
    const spanish = new Map(strings(dictionaries.es));
    for (const lang of languages.filter((item) => item !== 'es'))
      for (const [path, value] of strings(dictionaries[lang]))
        if (!shared.has(path) && !sameInBoth.has(`${lang}:${path}`) && String(value).length > 12)
          assert.notEqual(value, spanish.get(path), `${lang}: ${path} is still in Spanish`);
  });

  test('each language declares its own code', () => {
    for (const lang of languages) assert.equal(dictionaries[lang].lang, lang);
  });
});

describe('generated pages', () => {
  test('one page per language, at the expected paths', () => {
    for (const lang of languages)
      assert.ok(existsSync(join(output, pagePath(lang), 'index.html')), lang);
    for (const file of [
      'styles.css',
      'main.js',
      'favicon.svg',
      'apple-touch-icon.png',
      'sitemap.xml',
      'robots.txt',
      '.nojekyll',
    ])
      assert.ok(existsSync(join(output, file)), file);
  });

  test('every text from a dictionary appears on its page', () => {
    for (const lang of languages) {
      const html = pages[lang];
      for (const [path, value] of strings(dictionaries[lang])) {
        if (['lang', 'ogLocale', 'name', 'short'].includes(path) || path === 'install.requestTitle')
          continue;
        const expected = path === 'statement.text' ? value : escapeHtml(String(value));
        assert.ok(html.includes(expected), `${lang}: "${path}" is missing from the page`);
      }
    }
  });

  test('no placeholder survives and the language attribute is right', () => {
    for (const lang of languages) {
      assert.doesNotMatch(pages[lang], /\{\{[^}]*\}\}/, lang);
      assert.match(pages[lang], new RegExp(`<html lang="${lang}"`), lang);
    }
  });

  test('a page shows no text from another language', () => {
    for (const lang of languages) {
      const text = visibleText(pages[lang]);
      for (const other of languages.filter((item) => item !== lang))
        for (const key of [
          'hero.lead',
          'how.lead',
          'install.macRequirements',
          'faq.items.0.a',
          'closing.text',
        ]) {
          const foreign = key.split('.').reduce((node, part) => node[part], dictionaries[other]);
          assert.ok(!text.includes(foreign), `${lang} page contains ${other} text for ${key}`);
        }
    }
  });

  test('search engines see every language and which one is the default', () => {
    for (const lang of languages) {
      for (const target of languages)
        assert.ok(
          pages[lang].includes(
            `<link rel="alternate" hreflang="${target}" href="${siteUrl}${pagePath(target)}" />`,
          ),
          `${lang} lacks hreflang ${target}`,
        );
      assert.ok(pages[lang].includes(`hreflang="x-default" href="${siteUrl}"`), lang);
      assert.ok(
        pages[lang].includes(`<link rel="canonical" href="${siteUrl}${pagePath(lang)}" />`),
        lang,
      );
      assert.ok(pages[lang].includes(`content="${dictionaries[lang].ogLocale}"`), lang);
    }
    for (const lang of languages)
      assert.ok(sitemap.includes(`<loc>${siteUrl}${pagePath(lang)}</loc>`), lang);
  });

  test('the selector links every language and marks the current one', () => {
    for (const lang of languages) {
      const selector = pages[lang].match(/<nav class="langs[\s\S]*?<\/nav>/)[0];
      for (const target of languages) assert.match(selector, new RegExp(`data-lang="${target}"`));
      assert.equal((selector.match(/aria-current="true"/g) || []).length, 1, lang);
      assert.match(selector, new RegExp(`data-lang="${lang}"[^>]*aria-current="true"`), lang);
    }
  });

  test('every local link and asset exists, from every page', () => {
    for (const lang of languages) {
      const html = pages[lang];
      const directory = join(output, pagePath(lang));
      const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
      for (const ref of refs) {
        if (/^(https?:|mailto:)/.test(ref)) continue;
        if (ref.startsWith('#')) {
          if (ref === '#') continue;
          assert.match(html, new RegExp(`id="${ref.slice(1)}"`), `${lang}: anchor ${ref}`);
          continue;
        }
        const file = resolve(directory, ref.split('#')[0]);
        assert.ok(file.startsWith(output) && existsSync(file), `${lang}: ${ref} does not exist`);
      }
    }
  });

  test('fonts referenced by the stylesheet exist', async () => {
    const css = await readFile(join(output, 'styles.css'), 'utf8');
    for (const [, font] of css.matchAll(/url\('([^']+)'\)/g))
      assert.ok(existsSync(join(output, font)), font);
  });

  test('only the default page redirects, and only to the other languages', () => {
    assert.match(pages[defaultLanguage], /data-root="true"/);
    assert.match(pages[defaultLanguage], /location\.replace/);
    for (const lang of languages.filter((item) => item !== defaultLanguage)) {
      assert.doesNotMatch(pages[lang], /location\.replace/, lang);
      assert.match(pages[defaultLanguage], new RegExp(`"${lang}":"${lang}/index.html"`));
    }
  });

  test('the server access request is titled in each language', () => {
    for (const lang of languages)
      assert.ok(
        pages[lang].includes(encodeURIComponent(dictionaries[lang].install.requestTitle)),
        lang,
      );
  });
});

describe('rendering', () => {
  test('text is escaped, so a translation cannot break the page', () => {
    const template = '<p>{{hero.lead}}</p>';
    const unsafe = structuredClone(dictionaries);
    unsafe.es.hero.lead = 'A <script>alert(1)</script> & "quotes"';
    const html = renderPage(template, unsafe, 'es', siteUrl);
    assert.equal(html, '<p>A &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;</p>');
  });

  test('a missing translation stops the build with the key that is missing', () => {
    const broken = structuredClone(dictionaries);
    delete broken.en.hero.lead;
    assert.throws(() => renderPage('{{hero.lead}}', broken, 'en', siteUrl), /hero\.lead.*en\.json/);
  });

  test('an unknown build value stops the build', () => {
    assert.throws(
      () => renderPage('{{@nope}}', dictionaries, 'es', siteUrl),
      /Unknown build value/,
    );
  });
});

describe('language redirect on the default page', () => {
  const run = ({ languages: preferred, saved = null, hash = '', pathname = '/' }) => {
    const script = pages[defaultLanguage].match(/<script>([\s\S]*?)<\/script>/)[1];
    let target = null;
    const context = {
      navigator: { languages: preferred, language: preferred[0] },
      localStorage: { getItem: (key) => (key === 'soul.lang' ? saved : null) },
      location: { hash, pathname, replace: (url) => (target = url) },
    };
    vm.runInNewContext(script, context);
    return target;
  };

  test('opens English or Portuguese browsers in their language', () => {
    assert.equal(run({ languages: ['en-US', 'en'] }), 'en/index.html');
    assert.equal(run({ languages: ['pt-BR'] }), 'pt/index.html');
    assert.equal(run({ languages: ['fr-FR', 'pt-PT'] }), 'pt/index.html');
  });

  test('stays in Spanish for Spanish or unsupported browsers', () => {
    assert.equal(run({ languages: ['es-CL', 'en'] }), null);
    assert.equal(run({ languages: ['fr-FR', 'de'] }), null);
  });

  test('a language the visitor chose wins over the browser language', () => {
    assert.equal(run({ languages: ['en-US'], saved: 'es' }), null);
    assert.equal(run({ languages: ['es-CL'], saved: 'pt' }), 'pt/index.html');
  });

  test('if a host serves this page at a language address, it sends the visitor to the right page', () => {
    assert.equal(run({ languages: ['es'], pathname: '/en/' }), 'index.html');
    assert.equal(run({ languages: ['es'], pathname: '/soul/pt/' }), 'index.html');
    assert.equal(run({ languages: ['es'], pathname: '/en' }), 'en/index.html');
    assert.equal(run({ languages: ['es'], pathname: '/pt/index.html' }), 'pt/index.html');
    assert.equal(run({ languages: ['es'], pathname: '/en/', saved: 'es' }), 'index.html');
    assert.equal(run({ languages: ['en'], pathname: '/soul/' }), 'en/index.html');
    assert.equal(run({ languages: ['es'], pathname: '/soul/' }), null);
    assert.equal(run({ languages: ['es'], pathname: '/gente/' }), null);
  });

  test('keeps the section the visitor was going to', () => {
    assert.equal(run({ languages: ['en'], hash: '#instalar' }), 'en/index.html#instalar');
  });

  test('a blocked storage never breaks the page', () => {
    const script = pages[defaultLanguage].match(/<script>([\s\S]*?)<\/script>/)[1];
    assert.doesNotThrow(() =>
      vm.runInNewContext(script, {
        navigator: { languages: ['en'] },
        localStorage: {
          getItem() {
            throw new Error('blocked');
          },
        },
        location: { hash: '', pathname: '/', replace() {} },
      }),
    );
  });
});

describe('page script', () => {
  test('parses without errors', async () => {
    assert.doesNotThrow(() => new vm.Script(readFileSync(join(output, 'main.js'), 'utf8')));
  });
});

describe('page structure', () => {
  test('each page is one well-formed document', () => {
    for (const lang of languages) {
      const html = pages[lang];
      for (const tag of ['<html', '<head>', '</head>', '<body>', '</body>', '</html>'])
        assert.equal(html.split(tag).length - 1, 1, `${lang}: ${tag} must appear once`);
      const order = ['<html', '<head>', '</head>', '<body>', '</body>', '</html>'].map((tag) =>
        html.indexOf(tag),
      );
      assert.deepEqual(
        [...order].sort((a, b) => a - b),
        order,
        `${lang}: tags out of order`,
      );
      assert.ok(html.startsWith('<!doctype html>'), lang);
    }
  });

  test('ids are unique on every page', () => {
    for (const lang of languages) {
      const ids = [...pages[lang].matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
      assert.equal(new Set(ids).size, ids.length, `${lang}: duplicated id`);
    }
  });
});

describe('hosts without short language addresses', () => {
  test('canonical, hreflang and sitemap point at the explicit page files', async () => {
    const out = await mkdtemp(join(tmpdir(), 'soul-site-files-'));
    try {
      await build({ output: out, siteUrl, cleanUrls: false });
      const english = await readFile(join(out, 'en/index.html'), 'utf8');
      assert.ok(english.includes(`<link rel="canonical" href="${siteUrl}en/index.html" />`));
      assert.ok(english.includes(`hreflang="pt" href="${siteUrl}pt/index.html"`));
      assert.ok(english.includes(`hreflang="es" href="${siteUrl}"`));
      assert.ok(english.includes(`hreflang="x-default" href="${siteUrl}"`));
      const map = await readFile(join(out, 'sitemap.xml'), 'utf8');
      assert.ok(map.includes(`<loc>${siteUrl}en/index.html</loc>`));
      assert.ok(!map.includes(`<loc>${siteUrl}en/</loc>`));
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });
});
