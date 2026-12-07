import { Languages } from 'lucide-react';
import { language, setLanguage } from '../lib/i18n';
import { Tooltip } from './tooltip';

export function LanguageToggle() {
  const next = language() === 'es' ? 'en' : 'es';
  const label = next === 'es' ? 'Cambiar a español' : 'Switch to English';
  return (
    <Tooltip content={label} side="right">
      <button
        type="button"
        className="nav-link language-toggle"
        aria-label={label}
        lang={next}
        onClick={() => setLanguage(next)}
      >
        <Languages size={20} aria-hidden="true" />
        <span className="nav-label">{next === 'es' ? 'Español' : 'English'}</span>
      </button>
    </Tooltip>
  );
}
