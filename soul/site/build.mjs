import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const languages = ['es', 'en', 'pt'];
export const defaultLanguage = 'es';

export const links = {
  repo: 'https://github.com/nachodev10/soul-agent',
  download:
    'https://github.com/nachodev10/soul-agent/releases/latest/download/soul-agent-os-arm64.dmg',
};

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export const pagePath = (lang) => (lang === defaultLanguage ? '' : `${lang}/`);

export const pageUrl = (siteUrl, lang, cleanUrls = true) =>
  `${siteUrl}${pagePath(lang)}${cleanUrls || lang === defaultLanguage ? '' : 'index.html'}`;

const lookup = (dictionary, path) => {
  const value = path.split('.').reduce((node, key) => node?.[key], dictionary);
  if (value === undefined || value === null || typeof value === 'object')
    throw new Error(`Missing text "${path}" in ${dictionary.lang}.json`);
  return value;
};

const list = (dictionary, path) => {
  const value = path.split('.').reduce((node, key) => node?.[key], dictionary);
  if (!Array.isArray(value)) throw new Error(`"${path}" in ${dictionary.lang}.json is not a list`);
  return value;
};

export async function loadDictionaries(directory = join(here, 'i18n')) {
  const entries = await Promise.all(
    languages.map(async (lang) => [
      lang,
      JSON.parse(await readFile(join(directory, `${lang}.json`), 'utf8')),
    ]),
  );
  return Object.fromEntries(entries);
}

export function renderPage(template, dictionaries, lang, siteUrl, { cleanUrls = true } = {}) {
  const dictionary = dictionaries[lang];
  const base = lang === defaultLanguage ? '' : '../';
  const href = (target) => `${base}${pagePath(target)}index.html`;
  const absolute = (target) => pageUrl(siteUrl, target, cleanUrls);

  const special = {
    base,
    siteUrl,
    canonical: absolute(lang),
    rootAttr: lang === defaultLanguage ? ' data-root="true"' : '',
    repoUrl: links.repo,
    downloadUrl: links.download,
    requestUrl: `${links.repo}/issues/new?title=${encodeURIComponent(lookup(dictionary, 'install.requestTitle'))}`,
    alternates: [
      ...languages.map(
        (target) => `<link rel="alternate" hreflang="${target}" href="${absolute(target)}" />`,
      ),
      `<link rel="alternate" hreflang="x-default" href="${absolute(defaultLanguage)}" />`,
    ].join('\n    '),
    ogAlternates: languages
      .filter((target) => target !== lang)
      .map(
        (target) =>
          `<meta property="og:locale:alternate" content="${dictionaries[target].ogLocale}" />`,
      )
      .join('\n    '),
    switcher: `<nav class="langs glass" aria-label="${escapeHtml(lookup(dictionary, 'nav.languages'))}">${languages
      .map(
        (target) =>
          `<a href="${href(target)}" hreflang="${target}" lang="${target}" data-lang="${target}" title="${escapeHtml(dictionaries[target].name)}"${target === lang ? ' aria-current="true"' : ''}>${dictionaries[target].short}</a>`,
      )
      .join('')}</nav>`,
    redirect:
      lang === defaultLanguage
        ? `<script>${redirectScript(Object.fromEntries(languages.filter((target) => target !== defaultLanguage).map((target) => [target, href(target)])))}</script>`
        : '',
  };

  const html = template.replace(/\{\{(@?)([a-zA-Z0-9_.:]+)\}\}/g, (match, at, name) => {
    if (!at) return escapeHtml(lookup(dictionary, name));
    const [kind, path] = name.split(':');
    if (kind === 'join') return escapeHtml(list(dictionary, path).join('|'));
    if (kind === 'chips')
      return list(dictionary, path)
        .map((item) => `<span class="chip">${escapeHtml(item)}</span>`)
        .join('\n          ');
    if (!(kind in special)) throw new Error(`Unknown build value "${name}"`);
    return special[kind];
  });

  const leftover = html.match(/\{\{[^}]*\}\}/);
  if (leftover) throw new Error(`Unreplaced placeholder ${leftover[0]} in ${lang}`);
  return html;
}

function redirectScript(targets) {
  const codes = Object.keys(targets).join('|');
  return `(function(){try{var t=${JSON.stringify(targets)};var m=location.pathname.match(/\\/(${codes})(\\/|\\/index\\.html)?$/);if(m){location.replace((m[2]==='/'?'index.html':m[1]+'/index.html')+location.hash);return}var s=localStorage.getItem('soul.lang');var w=s||((navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''])).map(function(l){return String(l).slice(0,2).toLowerCase()}).filter(function(l){return l==='es'||t[l]})[0];if(w&&t[w])location.replace(t[w]+location.hash)}catch(e){}})();`;
}

export function renderSitemap(siteUrl, { cleanUrls = true } = {}) {
  const alternates = languages
    .map(
      (lang) =>
        `    <xhtml:link rel="alternate" hreflang="${lang}" href="${pageUrl(siteUrl, lang, cleanUrls)}" />`,
    )
    .join('\n');
  const urls = languages
    .map(
      (lang) =>
        `  <url>\n    <loc>${pageUrl(siteUrl, lang, cleanUrls)}</loc>\n${alternates}\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export async function build({
  output = join(here, 'dist'),
  siteUrl = process.env.SOUL_SITE_URL || 'https://nachodev10.github.io/soul-agent/',
  cleanUrls = process.env.SOUL_CLEAN_URLS !== '0',
} = {}) {
  if (!siteUrl.endsWith('/')) siteUrl += '/';
  const template = [
    await readFile(join(here, 'src/head.tpl'), 'utf8'),
    await readFile(join(here, 'src/body.tpl'), 'utf8'),
    '    <script src="{{@base}}main.js"></script>\n  </body>\n</html>\n',
  ].join('');
  const dictionaries = await loadDictionaries();

  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  for (const lang of languages) {
    const directory = join(output, pagePath(lang));
    await mkdir(directory, { recursive: true });
    await writeFile(
      join(directory, 'index.html'),
      renderPage(template, dictionaries, lang, siteUrl, { cleanUrls }),
    );
  }
  await cp(join(here, 'src/styles.css'), join(output, 'styles.css'));
  await cp(join(here, 'src/main.js'), join(output, 'main.js'));
  await cp(join(here, 'fonts'), join(output, 'fonts'), { recursive: true });
  for (const file of ['favicon.svg', 'apple-touch-icon.png'])
    await cp(join(here, file), join(output, file));
  await writeFile(join(output, 'sitemap.xml'), renderSitemap(siteUrl, { cleanUrls }));
  await writeFile(
    join(output, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: ${siteUrl}sitemap.xml\n`,
  );
  await writeFile(join(output, '.nojekyll'), '');
  return { output, files: await readdir(output, { recursive: true }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { output, files } = await build();
  console.log(`Sitio generado en ${output} (${files.length} archivos).`);
}
