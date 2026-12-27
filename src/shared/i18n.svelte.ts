import pl from './i18n/pl';
import no from './i18n/no';

export type UiLang = 'en' | 'pl' | 'no';
export const UI_LANGS: { code: UiLang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'pl', name: 'Polski' },
  { code: 'no', name: 'Norsk' },
];
// Texts with a count hold their forms as "one|other", in Polish "one|few|many".
const en = {
  '{n} items': '{n} item|{n} items',
  '{n} songs': '{n} song|{n} songs',
  '{n} verses': '{n} verse|{n} verses',
  '{n} versions': '{n} version|{n} versions',
  '{n} screens connected': '{n} screen connected|{n} screens connected',
  '{n} changes from the original': '{n} change from the original|{n} changes from the original',
  '{n} songs from SongTreasures': '{n} song from SongTreasures|{n} songs from SongTreasures',
  'Poem · {n} screens': 'Poem · {n} screen|Poem · {n} screens',
  'Medley · {n} songs': 'Medley · {n} song|Medley · {n} songs',
};
const DICTS: Record<UiLang, Record<string, string>> = { en, pl, no };

function detect(): UiLang {
  try {
    const saved = localStorage.getItem('uiLang');
    if (saved === 'en' || saved === 'pl' || saved === 'no') return saved;
  } catch {}
  const nav = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase();
  if (nav.startsWith('pl')) return 'pl';
  if (/^(nb|nn|no)\b/.test(nav)) return 'no';
  return 'en';
}

// Per computer, so it lives in localStorage.
export const ui = $state({ lang: detect() });

export function setUiLang(lang: UiLang) {
  ui.lang = lang;
  try {
    localStorage.setItem('uiLang', lang);
  } catch {}
  document.documentElement.lang = lang === 'no' ? 'nb' : lang;
}

function fill(s: string, vars?: Record<string, string | number>) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** The English text is the key. A missing translation falls back to English. */
export function t(en: string, vars?: Record<string, string | number>): string {
  const text = DICTS[ui.lang][en] ?? en;
  const n = vars?.n;
  if (typeof n !== 'number' || !text.includes('|')) return fill(text, vars);
  const forms = text.split('|');
  const kind = new Intl.PluralRules(ui.lang === 'no' ? 'nb' : ui.lang).select(n);
  return fill(forms[kind === 'one' ? 0 : kind === 'few' ? 1 : forms.length - 1], vars);
}

/** Translation in a fixed language, e.g. the singers' screen follows its own language. */
export function tIn(lang: string, en: string, vars?: Record<string, string | number>): string {
  return fill(DICTS[lang as UiLang]?.[en] ?? en, vars);
}
