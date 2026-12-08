import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { spanish } from '../src/web/lib/i18n-es.ts';

const files = [
  'src/web/components/action-card.tsx',
  'src/web/components/page-title.tsx',
  'src/web/components/sidebar.tsx',
  'src/web/pages/business.tsx',
  'src/web/pages/business-gallery.tsx',
  'src/web/pages/business-team.tsx',
  'src/web/pages/business-hub.tsx',
  'src/web/pages/onboarding/frame.tsx',
  'src/web/pages/onboarding/index.tsx',
  'src/web/pages/onboarding/motion.tsx',
  'src/web/pages/onboarding/steps/about.tsx',
  'src/web/pages/onboarding/steps/brain.tsx',
  'src/web/pages/onboarding/steps/connection-preview.tsx',
  'src/web/pages/onboarding/steps/desktop-preferences.tsx',
  'src/web/pages/onboarding/steps/join.tsx',
  'src/web/pages/onboarding/steps/notifications.tsx',
  'src/web/pages/onboarding/steps/personal-connection.tsx',
  'src/web/pages/onboarding/steps/privacy.tsx',
  'src/web/pages/onboarding/steps/welcome.tsx',
];

test('every text passed to t() has a Spanish translation', () => {
  const missing: string[] = [];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const match of text.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
      const key = match[1]!.replace(/\\'/g, "'");
      if (!Object.hasOwn(spanish, key)) missing.push(`${file}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('Spanish texts keep the same placeholders as English', () => {
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const [english, translated] of Object.entries(spanish))
    assert.deepEqual(names(translated), names(english), english);
});

test('t() uses English by default and fills placeholders', async () => {
  const { t, language } = await import('../src/web/lib/i18n.ts');
  assert.equal(language(), 'en');
  assert.equal(t('Continue'), 'Continue');
  assert.equal(t('Step {step} of {total}', { step: 2, total: 5 }), 'Step 2 of 5');
});
