import type { AppState, EventInfo, LangStyle, Layout, Move, Profile, Song, SongMeta, VerseNote } from './types';

// Keep in sync with slideKeys in server/server.cjs.
export function slideKeys(song: Song | null): string[] {
  if (!song?.order) return [];
  return song.order.filter((k) => Object.values(song.lyrics).some((l) => l[k]?.length));
}

/** Languages the song has a text in. An empty entry MAY be left by an old import. */
export const songLanguages = (song: Pick<Song, 'lyrics'>) => Object.keys(song.lyrics).filter((l) => Object.values(song.lyrics[l]).some((v) => v.length));

/** Part index of a medley slide key "<part>:<verse>", or -1. */
export function partIndex(key: string | null): number {
  const m = key?.match(/^(\d+):/);
  return m ? Number(m[1]) : -1;
}

/** Title and credits for the slide: the source song inside a medley, else the song itself. */
export function metaFor(song: Song, key: string | null): Song | SongMeta {
  return song.parts?.[partIndex(key)] ?? song;
}

/** Languages to show for a verse. Only a one-language display follows the sung language; multi-column displays keep theirs. */
export function sungLanguages(song: Song, key: string | null, langs: string[]): string[] {
  const sung = (key && song.sung?.[key]) || song.sung?.['*'];
  if (!sung || langs.length !== 1) return langs;
  return [sung];
}

export function verseLabel(key: string): string {
  key = key.replace(/^\d+:/, '');
  if (/^\d+$/.test(key)) return key + '.';
  if (/^c\d*$/.test(key)) return 'Ref.';
  if (/^b\d*$/.test(key)) return 'Bridge';
  return key;
}

/** Which time the verse at this position is sung, counted from 1. */
export const timeSung = (keys: string[], i: number) => keys.slice(0, i + 1).filter((k) => k === keys[i]).length;

/** Note for one place in the song. A refrain MAY have its own note each time it is sung. */
export function noteAt(notes: Record<string, VerseNote> | undefined, keys: string[], i: number): VerseNote | undefined {
  if (!notes || !keys[i]) return undefined;
  return notes[`${keys[i]}#${timeSung(keys, i)}`] ?? notes[keys[i]];
}

/** SongTreasures puts a Bible reference on the last line of a verse: "(Jan 3:16)", "(Ps. 23)", "(Gal. 2:20; 6:14 | 2 Kor. 4:10)". */
const PLACE = String.raw`(?:\d\.?\s*)?\p{Lu}[\p{L}.\s]*\d[\d\s:.,;&\u2013-]*[a-f]?\s*`;
const REFERENCE = new RegExp(String.raw`^\(\s*${PLACE}(?:[|;/&]?\s*${PLACE})*\)[.,;]?$`, 'u');
/** "(refren 2)" tells how to sing. It MUST stay as large as the text. */
const HINT = /^\(\s*(?:\d+\s*x?\s*)?(?:ref|zwr|wers|vers|strof|bis|solo|powt|chor|chór|omkved|repeat|gjenta|x\s*\d)/iu;
export const isReference = (lines: string[], n: number) => {
  const line = n > 0 && n === lines.length - 1 ? lines[n].trim() : '';
  return REFERENCE.test(line) && !HINT.test(line);
};

/** Place of a song in an event. An original and its version count as the same item. Keep in sync with server/server.cjs. */
export const placeIn = (ids: string[], id: string | null, rootId: (id: string) => string) => (!id ? -1 : ids.includes(id) ? ids.indexOf(id) : ids.findIndex((x) => rootId(x) === rootId(id)));

export const currentEvent = (st: AppState | null): EventInfo | null => st?.events.find((e) => e.id === st.eventId) ?? null;

export const defaultLangStyle = (): LangStyle => ({ color: '#ffffff', italic: false, scale: 1, weight: 600 });

/** Editor text format: "[1]" starts a verse, blank lines separate nothing special. */
export function parseLyrics(text: string): { order: string[]; verses: Record<string, string[]> } {
  const order: string[] = [];
  const verses: Record<string, string[]> = {};
  let key: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(/^\[(.+)\]$/);
    if (m) {
      key = m[1].trim();
      order.push(key);
      verses[key] ??= [];
      continue;
    }
    if (!line) continue;
    if (key === null) {
      key = String(order.length + 1);
      order.push(key);
      verses[key] = [];
    }
    if (order.filter((k) => k === key).length === 1) verses[key].push(line);
  }
  return { order, verses };
}

export function formatLyrics(song: Song, lang: string): string {
  const v = song.lyrics[lang] ?? {};
  const seen = new Set<string>();
  return song.order
    .map((k) => {
      if (seen.has(k) || !v[k]) return `[${k}]`;
      seen.add(k);
      return `[${k}]\n${v[k].join('\n')}`;
    })
    .join('\n\n');
}

const LABELS: Record<string, { author: string; composer: string; text: string }> = {
  pl: { author: 'Autor', composer: 'Kompozytor', text: 'Tekst' },
  no: { author: 'Forfatter', composer: 'Komponist', text: 'Tekst' },
  en: { author: 'Author', composer: 'Composer', text: 'Text' },
};

export function verseCount(song: Pick<Song, 'order'>): number {
  return new Set(song.order.filter((k) => /^\d+$/.test(k))).size;
}

/** Two credit lines, labelled in the given language. */
export function credits(song: Song | SongMeta, lang: string): [string, string] {
  const L = LABELS[lang] ?? LABELS.en;
  const a = [
    song.author && `${L.author}: ${song.author}${song.year ? ` (${song.year})` : ''}`,
    song.composer && `${L.composer}: ${song.composer}`,
  ].filter(Boolean);
  const b = [song.key, ('order' in song && verseCount(song)) || null, song.copyright && `${L.text} © ${song.copyright}`].filter(Boolean);
  return [a.join(' · '), b.join(' · ')];
}

/** Layout the screens show for the live song, or null for the standard look. */
export function liveLayout(st: AppState): Layout | null {
  if (st.layoutsOff || !st.live.songId) return null;
  return st.layouts.find((l) => l.id === st.songLayouts[st.live.songId!]) ?? null;
}

export function applyLayout(p: Profile, l: Layout): Profile {
  const top = Math.max(p.area.y, l.top);
  const area =
    l.place === 'custom'
      ? { x: l.x, y: l.y, w: Math.min(l.w, 100 - l.x), h: Math.min(l.h, 100 - l.y) }
      : { ...p.area, y: top, h: Math.max(10, p.area.y + p.area.h - top) };
  const perLanguage: Record<string, LangStyle> = {};
  for (const code of new Set([...Object.keys(p.text.perLanguage), ...p.languages])) {
    const s = p.text.perLanguage[code] ?? defaultLangStyle();
    perLanguage[code] = { ...s, color: l.textColor, italic: l.italic || s.italic, weight: l.weight || s.weight };
  }
  const size = l.textSize ? { autoFit: true, maxSize: l.textSize, minSize: Math.min(p.text.minSize, l.textSize) } : {};
  return {
    ...p,
    area,
    background: l.background ? p.background : { ...p.background, type: 'transparent' },
    text: { ...p.text, font: l.font, secondaryColor: l.secondaryColor, perLanguage, lineHeight: l.lineHeight ? l.lineHeight / 100 : p.text.lineHeight, ...size },
    layout: { ...p.layout, align: l.align, textAlign: l.textAlign },
    header: {
      ...p.header,
      color: l.nameColor,
      rule: false,
      numberSize: ((l.textSize || p.header.numberSize) * l.nameSize) / 100,
      creditsSize: l.textSize ? l.textSize * 0.5 : p.header.creditsSize,
    },
  };
}

const alpha = (hex: string, percent: number) => hex + Math.round(Math.min(100, percent) * 2.55).toString(16).padStart(2, '0');

/** Hidden state of an effect. Text comes in from it and leaves towards it. */
export function moveCss(move: Move, amount: number): { transform: string; filter: string } {
  const a = amount / 100;
  const transform: Partial<Record<Move, string>> = {
    rise: `translateY(${0.35 * a}em)`,
    drop: `translateY(${-0.6 * a}em)`,
    left: `translateX(${-1.2 * a}em)`,
    right: `translateX(${1.2 * a}em)`,
    zoom: `scale(${Math.max(0, 1 - 0.4 * a)})`,
    shrink: `scale(${1 + 0.8 * a})`,
    flip: `perspective(600px) rotateX(${90 * Math.min(1, a)}deg)`,
    spin: `rotate(${-90 * a}deg) scale(0.5)`,
  };
  return { transform: transform[move] ?? 'none', filter: move === 'blur' ? `blur(${0.25 * a}em)` : 'none' };
}

const EASING: Record<Layout['easing'], string> = {
  smooth: 'cubic-bezier(0.16, 1, 0.3, 1)',
  bounce: 'cubic-bezier(0.34, 1.9, 0.64, 1)',
  soft: 'ease-in-out',
  even: 'linear',
};

/** Delay in ms before one line, word or letter of a verse appears. */
export function unitDelay(l: Layout, lines: string[], line: number, word = 0, letter = 0): number {
  const unit = l.textAnimation;
  if (unit === 'none' || unit === 'all') return 0;
  const count = (x: string) => (unit === 'lines' ? 1 : unit === 'words' ? x.split(' ').length : x.replace(/ /g, '').length);
  const sum = (xs: string[]) => xs.reduce((n, x) => n + count(x), 0);
  const total = sum(lines);
  let i = sum(lines.slice(0, line));
  if (unit === 'words') i += word;
  if (unit === 'letters') i += lines[line].split(' ').slice(0, word).join('').length + letter;
  if (l.order === 'reverse') i = total - 1 - i;
  if (l.order === 'random') i = ((Math.abs(Math.sin((i + 1) * 12.9898)) * 43758.5453) % 1) * total;
  return i * l.pace * (unit === 'lines' ? 2.6 : unit === 'letters' ? 0.25 : 1);
}

function idleCss(l: Layout): string {
  const a = l.idleAmount / 100;
  if (l.idle === 'breathe') return `--idle-t:scale(${1 + 0.03 * a});--idle-o:1`;
  if (l.idle === 'float') return `--idle-t:translateY(${-0.15 * a}em);--idle-o:1`;
  if (l.idle === 'sway') return `--idle-t:rotate(${1.2 * a}deg);--idle-o:1`;
  return `--idle-t:none;--idle-o:${Math.max(0.2, 1 - 0.3 * a)}`;
}

/** Inline CSS for the text. Plain shadows and hex colours, because older OBS browsers lack newer CSS. */
export function layoutCss(l: Layout): string {
  const shadows: string[] = [];
  if (l.outline)
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      shadows.push(`${(Math.cos(a) * l.outline).toFixed(1)}px ${(Math.sin(a) * l.outline).toFixed(1)}px 0 ${l.outlineColor}`);
    }
  if (l.shadow) shadows.push(`0 3px 8px ${alpha('#000000', l.shadow)}`, `0 0 3px ${alpha('#000000', l.shadow)}`);
  if (l.glow) shadows.push(`0 0 ${10 + l.glow * 0.3}px ${alpha(l.glowColor, l.glow)}`);
  const { transform, filter } = moveCss(l.animStyle, l.animAmount);
  return [
    `text-shadow:${shadows.join(',') || 'none'}`,
    `letter-spacing:${l.letterSpacing / 100}em`,
    `text-transform:${l.uppercase ? 'uppercase' : 'none'}`,
    'font-synthesis-weight:none',
    `--from-t:${transform}`,
    `--from-f:${filter}`,
    `--anim:${l.animMs}ms`,
    `--ease:${EASING[l.easing]}`,
    `--idle:${l.idleMs}ms`,
    idleCss(l),
    `--box:${alpha(l.boxColor, l.box)}`,
    `--box-r:${l.boxRadius}px`,
  ].join(';');
}
