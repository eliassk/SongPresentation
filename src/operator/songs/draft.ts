// The song editor works on plain text: an empty line starts a new part. Keys like "1" and "c" stay hidden.
import { parseLyrics } from '../../shared/slides';
import type { Song } from '../../shared/types';

/** Stands for a part that has no text in one language. */
const NO_TEXT = '-';

export function stanzas(text: string): string[][] {
  return text
    .replace(/\r/g, '')
    .split(/\n[^\S\n]*(?:\n[^\S\n]*)+/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length);
}

const REFRAIN = /^(?:ref(?:ren|rain|reng)?|chorus|omkved|kor)\s*(?:[.:]+\s*|$)/i;
const NUMBER = /^\d+\s*[.)]\s+/;

export interface Part {
  key: string;
  /** Lines per language. */
  text: Record<string, string[]>;
  /** Its place in the typed text, counted in blocks. */
  at: number;
}

/**
 * Names every part. "labels" holds the names picked by hand, by position.
 * An unnamed part with the same text as an earlier one is that part again. With "tidy", the first such part is the refrain.
 */
export function readParts(texts: Record<string, string>, langs: string[], labels: (string | undefined)[], tidy: boolean): { parts: Part[]; order: string[] } {
  const byLang = langs.map((l) => stanzas(texts[l] ?? ''));
  const count = Math.max(0, ...byLang.map((b) => b.length));
  const parts: Part[] = [];
  const order: string[] = [];
  const taken = new Set(labels.slice(0, count).filter(Boolean));
  const free = (prefix: string) => {
    for (let n = 1; ; n++) {
      const k = prefix ? prefix + (n > 1 ? n : '') : String(n);
      if (!taken.has(k)) return k;
    }
  };
  const blocks = Array.from({ length: count }, (_, i) => {
    let refrain = false;
    const text: Record<string, string[]> = {};
    langs.forEach((l, li) => {
      let lines = byLang[li][i] ?? [];
      if (lines.length === 1 && lines[0] === NO_TEXT) lines = [];
      if (tidy && lines.length) {
        if (REFRAIN.test(lines[0])) refrain = true;
        const first = lines[0].replace(REFRAIN, '').replace(NUMBER, '').trim();
        lines = first ? [first, ...lines.slice(1)] : lines.slice(1);
      }
      if (lines.length) text[l] = lines;
    });
    return { refrain, text };
  });
  if (tidy && !taken.has('c') && !blocks.some((b) => b.refrain)) {
    const seen = blocks.map((b) => JSON.stringify(b.text));
    const first = blocks.find((b, i) => !labels[i] && Object.keys(b.text).length && seen.indexOf(seen[i], i + 1) > 0);
    if (first) first.refrain = true;
  }
  for (let i = 0; i < count; i++) {
    const { refrain, text } = blocks[i];
    const empty = !Object.keys(text).length;
    // "Ref." alone means: sing the refrain again.
    if (empty && refrain && parts.some((p) => p.key === 'c')) order.push('c');
    if (empty) continue;
    const same = parts.find((p) => JSON.stringify(p.text) === JSON.stringify(text));
    // Two parts of a stored song MAY share a text and still have their own names and notes.
    if (same && (!labels[i] || labels[i] === same.key)) {
      order.push(same.key);
      continue;
    }
    const key = labels[i] ?? free(refrain ? 'c' : '');
    taken.add(key);
    parts.push({ key, text, at: i });
    order.push(key);
  }
  return { parts, order };
}

/** Labels follow their part when another one is typed in, removed or split. */
export function moveLabels(before: string, after: string, labels: (string | undefined)[]): (string | undefined)[] {
  const a = stanzas(before).map((s) => s.join('\n'));
  const b = stanzas(after).map((s) => s.join('\n'));
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return b.map((_, i) => (i >= b.length - end ? labels[i - b.length + a.length] : i < a.length - end ? labels[i] : undefined));
}

/** "Verse, refrain, verse, refrain". */
export function withRefrain(keys: string[]): string[] {
  const out: string[] = keys[0] === 'c' ? ['c'] : [];
  for (const k of keys) {
    if (k === 'c') continue;
    out.push(k);
    if (/^\d+$/.test(k)) out.push('c');
  }
  return out;
}

/** Keeps a hand-made order usable while the text changes: gone parts leave, new ones follow the part before them. */
export function fitOrder(order: string[], keys: string[]): string[] {
  const out = order.filter((k) => keys.includes(k));
  keys.forEach((k, i) => {
    if (!out.includes(k)) out.splice(i ? out.indexOf(keys[i - 1]) + 1 : 0, 0, k);
  });
  return out;
}

/** The text of a stored song, one part after the other, without repeats. */
export function toText(song: Song, langs: string[]): { texts: Record<string, string>; labels: string[] } {
  const all = new Set(Object.values(song.lyrics).flatMap((l) => Object.keys(l).filter((k) => l[k].some((x) => x.trim()))));
  const labels = [...new Set(song.order)].filter((k) => all.has(k));
  const texts: Record<string, string> = {};
  langs.forEach((l, li) => {
    const parts = labels.map((k) => (song.lyrics[l]?.[k] ?? []).filter((x) => x.trim()).join('\n') || NO_TEXT);
    // Only the first language keeps its place for every part.
    if (li) while (parts.at(-1) === NO_TEXT) parts.pop();
    texts[l] = parts.join('\n\n');
  });
  return { texts, labels };
}

/** Text in the old format, with "[1]" and "[c]" lines, is still accepted when pasted. */
export function fromMarkers(text: string): { text: string; labels: string[]; order: string[] } | null {
  if (!/^\s*\[[^\]\n]+\]\s*$/m.test(text)) return null;
  const { order, verses } = parseLyrics(text);
  const labels = [...new Set(order)].filter((k) => verses[k].length);
  return { text: labels.map((k) => verses[k].join('\n')).join('\n\n'), labels, order: order.filter((k) => labels.includes(k)) };
}

export type Change<T> = { type: 'same' | 'added' | 'gone'; value: T } | { type: 'changed'; value: T; from: T };
/** Shortest list of changes from a to b. A removed value followed by an added one is a change. */
export function diff<T>(a: T[], b: T[], pair = true): Change<T>[] {
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out: Change<T>[] = [];
  let gone: T[] = [];
  let added: T[] = [];
  const flush = () => {
    const n = pair ? Math.min(gone.length, added.length) : 0;
    for (let k = 0; k < n; k++) out.push({ type: 'changed', from: gone[k], value: added[k] });
    for (const v of gone.slice(n)) out.push({ type: 'gone', value: v });
    for (const v of added.slice(n)) out.push({ type: 'added', value: v });
    gone = [];
    added = [];
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      out.push({ type: 'same', value: b[j] });
      i++;
      j++;
    } else if (j < b.length && (i === a.length || len[i][j + 1] >= len[i + 1][j])) added.push(b[j++]);
    else gone.push(a[i++]);
  }
  flush();
  return out;
}
