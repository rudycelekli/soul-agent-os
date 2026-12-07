import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { join, dirname, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyBusinessProfileHooks } from './features/business-profile/hooks.mjs';
import { applyI18n } from './features/i18n/hooks.mjs';
import { applyPatches } from './patches.mjs';

const soul = dirname(fileURLToPath(import.meta.url));
const root = dirname(soul);
const brand = JSON.parse(readFileSync(join(soul, 'brand.json'), 'utf8'));
const changed = new Set();
const misses = [];

const read = (path) => readFileSync(join(root, path), 'utf8');
const write = (path, text) => {
  if (read(path) === text) return;
  writeFileSync(join(root, path), text);
  changed.add(path);
};
const edit = (path, pairs) => {
  if (!existsSync(join(root, path))) return misses.push(`${path} (file missing)`);
  let text = read(path);
  for (const [from, to, done = to] of pairs) {
    if (text.includes(done)) continue;
    const next = text.replace(from, to);
    if (next === text) misses.push(`${path}: ${String(from).slice(0, 70)}`);
    text = next;
  }
  write(path, text);
};
const copy = (from, to) => {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  const source = readFileSync(join(soul, from));
  if (existsSync(join(root, to)) && readFileSync(join(root, to)).equals(source)) return;
  copyFileSync(join(soul, from), join(root, to));
  changed.add(to);
};
const walk = (dir, out = []) => {
  if (!existsSync(join(root, dir))) return out;
  for (const name of readdirSync(join(root, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
};

const wordmarkJsx = `<span className="soul-wordmark">${brand.wordmark}<em>${brand.wordmarkSuffix}</em></span>`;
const wordmarkHtml = `<span class="soul-wordmark">${brand.wordmark}<em>${brand.wordmarkSuffix}</em></span>`;

copy('theme.css', 'src/web/soul-theme.css');
for (const font of readdirSync(join(soul, 'fonts')))
  copy(join('fonts', font), join('public/soul/fonts', font));
copy('assets/favicon.svg', 'public/favicon.svg');
copy('assets/favicon.ico', 'public/favicon.ico');
copy('assets/apple-touch-icon.png', 'public/apple-touch-icon.png');
copy('assets/logo.png', 'public/nod-logo.png');
copy('assets/mark-light.svg', 'public/soul/mark-light.svg');
copy('assets/mark-dark.svg', 'public/soul/mark-dark.svg');

const features = [
  { from: 'features/i18n/i18n.ts', to: 'src/web/lib/i18n.ts' },
  { from: 'features/i18n/i18n-es.ts', to: 'src/web/lib/i18n-es.ts' },
  { from: 'features/i18n/language-toggle.tsx', to: 'src/web/components/language-toggle.tsx' },
  { from: 'features/i18n/i18n.test.ts', to: 'tests/i18n.test.ts' },
  { from: 'features/business-profile/shared.ts', to: 'src/shared/business-profile.ts' },
  {
    from: 'features/business-profile/shared.test.ts',
    to: 'tests/business-profile-shared.test.ts',
  },
  { from: 'features/business-profile/dashboard-shared.ts', to: 'src/shared/business-dashboard.ts' },
  {
    from: 'features/business-profile/automations-shared.ts',
    to: 'src/shared/business-automations.ts',
  },
  {
    from: 'features/business-profile/automations-shared.test.ts',
    to: 'tests/business-automations.test.ts',
  },
  {
    from: 'features/business-profile/dashboard-shared.test.ts',
    to: 'tests/business-dashboard-shared.test.ts',
  },
  { from: 'features/business-profile/dashboard-server.ts', to: 'src/server/business-dashboard.ts' },
  {
    from: 'features/business-profile/dashboard-server.test.ts',
    to: 'tests/business-dashboard.test.ts',
  },
  { from: 'features/business-profile/server.ts', to: 'src/server/business-profile.ts' },
  { from: 'features/business-profile/server.test.ts', to: 'tests/business-profile.test.ts' },
  { from: 'features/business-profile/page.tsx', to: 'src/web/pages/business.tsx' },
  { from: 'features/business-profile/page.css', to: 'src/web/pages/business.css' },
  { from: 'features/business-profile/hub.tsx', to: 'src/web/pages/business-hub.tsx' },
  { from: 'features/business-profile/hub.css', to: 'src/web/pages/business-hub.css' },
  { from: 'features/business-profile/gallery.tsx', to: 'src/web/pages/business-gallery.tsx' },
  { from: 'features/business-profile/gallery.css', to: 'src/web/pages/business-gallery.css' },
  { from: 'features/business-profile/people-shared.ts', to: 'src/shared/business-people.ts' },
  { from: 'features/business-profile/people-server.ts', to: 'src/server/business-people.ts' },
  { from: 'features/business-profile/governance.ts', to: 'src/shared/business-governance.ts' },
  { from: 'features/business-profile/team-server.ts', to: 'src/server/business-team.ts' },
  {
    from: 'features/business-profile/team-channels.test.ts',
    to: 'tests/business-team-channels.test.ts',
  },
  {
    from: 'features/business-profile/governance.test.ts',
    to: 'tests/business-governance.test.ts',
  },
  { from: 'features/business-profile/team.tsx', to: 'src/web/pages/business-team.tsx' },
  { from: 'features/business-profile/team.css', to: 'src/web/pages/business-team.css' },
  { from: 'features/business-profile/agent.ts', to: 'src/server/business-profile-agent.ts' },
  { from: 'features/business-profile/mcp-port.ts', to: 'src/ports/business-mcp.ts' },
  { from: 'features/business-profile/mcp-provider.ts', to: 'src/providers/business-mcp.ts' },
  { from: 'features/business-profile/mcp-server.ts', to: 'src/server/business-mcp.ts' },
  { from: 'features/business-profile/mcp-server.test.ts', to: 'tests/business-mcp.test.ts' },
  {
    from: 'features/business-profile/dashboard-agent.ts',
    to: 'src/server/business-dashboard-agent.ts',
  },
  {
    from: 'features/business-profile/SKILL.md',
    to: 'src/runtime/skills/business-profile/SKILL.md',
  },
];
for (const { from, to } of features) copy(from, to);

const entry = read('src/web/main.tsx');
if (!entry.includes("import './soul-theme.css';")) {
  const imports = [...entry.matchAll(/^import '\.\/[^']+\.css';\n/gm)];
  if (!imports.length) misses.push('src/web/main.tsx: no CSS imports found');
  else {
    const last = imports.at(-1);
    const at = last.index + last[0].length;
    write(
      'src/web/main.tsx',
      `${entry.slice(0, at)}import './soul-theme.css';\n${entry.slice(at)}`,
    );
  }
}

edit('index.html', [
  ['<title>Nod</title>', `<title>${brand.name}</title>`],
  [/<span>Nod<\/span>/, wordmarkHtml],
  [/content="#fafafa"/, `content="${brand.themeColorLight}"`],
]);
edit('public/theme-init.js', [
  ["'#1e1b21'", `'${brand.themeColorDark}'`],
  ["'#fdfcfe'", `'${brand.themeColorLight}'`],
]);
edit('src/web/components/sidebar.tsx', [['<span>Nod</span>', wordmarkJsx, 'soul-wordmark']]);
edit('src/web/pages/onboarding/steps/welcome.tsx', [
  [
    '<span aria-hidden="true">Nod</span>',
    `<span aria-hidden="true">${wordmarkJsx}</span>`,
    'soul-wordmark',
  ],
  [
    'This is a preview version of Nod, developed by n8n',
    `This is a preview version of ${brand.name}`,
  ],
]);
edit('desktop/main/main.mjs', [
  [
    'updates = createDesktopUpdater({',
    'updates = nodBuild?.appUpdates === false ? undefined : createDesktopUpdater({',
    'nodBuild?.appUpdates === false',
  ],
]);
edit('desktop/ui/feedback.tsx', [["'The Nod team at n8n'", "'Our software provider, n8n'"]]);
edit('desktop/package.json', [
  ['"productName": "Nod"', `"productName": "${brand.name}"`],
  [/"description": "[^"]*"/, `"description": "${brand.tagline}"`],
]);

const textTargets = [
  ...walk('src'),
  ...walk('tests'),
  ...walk('desktop/main'),
  ...walk('desktop/preload'),
  ...walk('desktop/ui'),
  ...walk('public').filter((path) => extname(path) === '.html' || extname(path) === '.js'),
  'index.html',
].filter((path) =>
  ['.ts', '.tsx', '.mjs', '.js', '.md', '.mdx', '.html', '.json'].includes(extname(path)),
);

const protectedTokens = [
  [/io\.n8n\.Nod/g],
  [/X-Nod-/g],
  [/previousName = 'Nod'/g],
  [/`Nod \$\{(?:candidate\.)?version\}`/g, 'desktop/main/updates.mjs'],
];
for (const path of textTargets) {
  const text = read(path);
  const kept = [];
  let next = text;
  for (const [token, only] of protectedTokens)
    if (!only || only === path)
      next = next.replace(token, (match) => `\u0000${kept.push(match) - 1}\u0000`);
  next = next.replace(/\bNod\b/g, brand.shortName);
  next = next.replace(/\u0000(\d+)\u0000/g, (_, index) => kept[Number(index)]);
  if (next !== text) write(path, next);
}

const desktopSources = [
  ...walk('desktop/main'),
  ...walk('desktop/preload'),
  ...walk('desktop/ui'),
  ...walk('desktop/runtime'),
]
  .filter((path) => ['.mjs', '.js', '.tsx', '.ts'].includes(extname(path)))
  .map(read)
  .join('\n');
for (const path of walk('desktop/test')) {
  if (extname(path) !== '.mjs') continue;
  const text = read(path);
  const next = text.replace(
    /(['"`/])((?:(?!\1)[^\\\n]|\\.)*?\bNod\b(?:(?!\1)[^\\\n]|\\.)*?)\1/g,
    (match, quote, body) => {
      const branded = body.replace(/\bNod\b/g, brand.shortName);
      const pieces = branded
        .split(/\$\{[^}]*\}|\\[^\s]|[\^$()[\]{}*+?|]/)
        .filter(
          (piece) =>
            piece.includes(brand.shortName) && piece.trim().length > brand.shortName.length + 2,
        );
      return pieces.length && pieces.every((piece) => desktopSources.includes(piece))
        ? `${quote}${branded}${quote}`
        : match;
    },
  );
  if (next !== text) write(path, next);
}
{
  const path = 'desktop/test/settings.test.mjs';
  if (existsSync(join(root, path)))
    write(
      path,
      read(path).replace(/\/Nod (\d[\d.]*) is ready\//g, `/${brand.shortName} $1 is ready/`),
    );
}
edit('src/web/components/attachment-frame.tsx', [[/#87003c/g, '#1a1b1f']]);
edit('src/server/computer-use.ts', [
  [
    '[/^(dev\\.nod\\.desktop(\\..+)?|',
    '[/^(os\\.soulagent\\.desktop(\\..+)?|dev\\.nod\\.desktop(\\..+)?|',
    'os\\.soulagent\\.desktop',
  ],
]);
edit('tests/sandbox.test.ts', [
  [
    "    'io.n8n.Nod',\n",
    "    'io.n8n.Nod',\n    'os.soulagent.desktop',\n    'os.soulagent.desktop.helper.renderer',\n",
    "'os.soulagent.desktop'",
  ],
]);

const standaloneCss = readFileSync(join(soul, 'standalone.css'), 'utf8')
  .replace(/\s*\n\s*/g, ' ')
  .trim();
for (const path of [
  'public/connected.html',
  'public/connection-loading.html',
  'src/shared/sign-in-page.ts',
])
  edit(path, [['</style>', `${standaloneCss}\n</style>`, '/* soul-standalone */']]);

for (const name of readdirSync(join(root, '.github/workflows'))) {
  if (name.startsWith('soul-')) continue;
  rmSync(join(root, '.github/workflows', name));
  changed.add(`.github/workflows/${name}`);
}
copy('README.md', 'README.md');
copy('MODIFICATIONS.md', 'MODIFICATIONS.md');
applyBusinessProfileHooks(edit);
const i18nMisses = applyI18n({ read, write, exists: (path) => existsSync(join(root, path)) });

if (i18nMisses.length) {
  console.warn('Idiomas: estos textos ya no coinciden con upstream y quedan solo en inglés:');
  for (const miss of i18nMisses) console.warn(`  - ${miss}`);
}

const patches = applyPatches(root);
for (const name of patches.applied) changed.add(`soul/patches/${name}`);
for (const { name, detail } of patches.failed) misses.push(`soul/patches/${name}: ${detail}`);
if (patches.merged.length) {
  console.warn(
    'Parches: entraron con una fusión de 3 vías. Regenéralos con soul/make-patch.sh antes de la próxima sincronización:',
  );
  for (const name of patches.merged) console.warn(`  - soul/patches/${name}`);
}

if (misses.length) {
  console.error('Soul branding: these hooks or patches no longer match upstream and need a look:');
  for (const miss of misses) console.error(`  - ${miss}`);
  process.exitCode = 1;
}
console.log(`Soul branding applied to ${changed.size} files.`);
for (const path of [...changed].sort()) console.log(`  ${relative(root, join(root, path))}`);
