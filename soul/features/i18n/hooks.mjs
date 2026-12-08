import { dirname, relative } from 'node:path';
import { edits } from './edits.mjs';

// Pone t() en los textos de la app que ya tienen traducción en i18n-es.ts.
// Se reemplazan todas las apariciones de cada texto en su archivo y se agrega el import de t().
// Si un texto ya no coincide con upstream, la sincronización sigue: se avisa y ese texto queda solo en inglés.
export function applyI18n({ read, write, exists }) {
  const misses = [];
  for (const [path, pairs] of Object.entries(edits)) {
    if (!exists(path)) {
      misses.push(`${path} (archivo no encontrado)`);
      continue;
    }
    let text = read(path);
    for (const [from, to, done] of pairs) {
      if (text.includes(done ?? to)) continue;
      if (text.includes(from)) text = text.replaceAll(from, to);
      else misses.push(`${path}: ${from.slice(0, 70)}`);
    }
    let from = relative(dirname(path), 'src/web/lib/i18n');
    if (!from.startsWith('.')) from = `./${from}`;
    const importLine = `import { t } from '${from}';\n`;
    if (/\bt\(/.test(text) && !text.includes(importLine)) text = importLine + text;
    write(path, text);
  }
  return misses;
}
