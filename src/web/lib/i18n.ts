import { spanish } from './i18n-es';

export const languages = ['en', 'es'] as const;
export type Language = (typeof languages)[number];

const storageKey = 'soul.language';

function readLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === 'en' || saved === 'es') return saved;
  } catch {}
  return /^es\b/i.test(window.navigator?.language ?? '') ? 'es' : 'en';
}

let current: Language = readLanguage();

export function language(): Language {
  return current;
}

export function setLanguage(next: Language) {
  if (next === current) return;
  try {
    window.localStorage.setItem(storageKey, next);
  } catch {}
  current = next;
  window.location.reload();
}

export function t(text: string, values?: Record<string, string | number>) {
  const translated = current === 'es' && Object.hasOwn(spanish, text) ? spanish[text]! : text;
  if (!values) return translated;
  return translated.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}
