import { locales } from './locales';
import type { Locale } from './routing';

export const preferenceCookie = 'portfolio-locale';
export const selectionKey = 'set-locale';

// Match the two supported primary languages, keeping header order for equal weights.
export function preferredLocale(saved: string | undefined, header: string | null): Locale {
  if (saved === 'en' || saved === 'ru') return saved;
  const scores = new Map<string, { weight: number; index: number }>();
  for (const [index, item] of (header ?? '').split(',').entries()) {
    const match =
      /^(en|ru|\*)(?:-[a-z0-9]{1,8})*(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?|\.\d{1,3}))?$/i.exec(
        item.trim(),
      );
    if (!match) continue;
    const language = match[1].toLowerCase();
    const weight = Number(match[2] ?? 1);
    if (weight > (scores.get(language)?.weight ?? -1)) scores.set(language, { weight, index });
  }
  let best: Locale = 'en';
  let highest = 0;
  let first = Infinity;
  for (const locale of locales) {
    const score = scores.get(locale) ?? scores.get('*');
    if (!score?.weight) continue;
    if (score.weight > highest || (score.weight === highest && score.index < first)) {
      best = locale;
      highest = score.weight;
      first = score.index;
    }
  }
  return best;
}
