import { syncTemplates } from '../shared/templates.svelte';
import { t, ui } from '../shared/i18n.svelte';
import { currentEvent, partIndex, placeIn } from '../shared/slides';
import { connect } from '../shared/ws';
import type { AppState, EventInfo, Song, SongSummary } from '../shared/types';

export type Tab = 'live' | 'events' | 'songs' | 'settings';

class App {
  state = $state.raw<AppState | null>(null);
  online = $state(false);
  songs = $state.raw<SongSummary[]>([]);
  byId = $derived(new Map(this.songs.map((s) => [s.id, s])));
  /** Originals and own songs. Versions are listed under their original. */
  roots = $derived(this.songs.filter((s) => rootId(s.id) === s.id));
  event = $derived(currentEvent(this.state));
  /** Languages of the open event. Without one, whatever the screens show. */
  languages = $derived(this.event?.languages ?? [...new Set((this.state?.profiles ?? []).flatMap((p) => p.languages))]);
  lang = $derived(this.languages[0] ?? 'pl');

  tab = $state<Tab>('live');
  /** Where to land after changing the tab, e.g. a settings page or a song. */
  goal = $state.raw<{ page?: string; song?: string; event?: string; add?: 'song' | 'poem' | 'announcement'; addTo?: string } | null>(null);
  toast = $state.raw<{ title: string; text?: string; bad?: boolean } | null>(null);
}
export const app = new App();

/** A page with unsaved work sets this. Returning false keeps the user there. */
export const guard = { leave: null as null | (() => boolean) };
export function go(tab: Tab, goal: App['goal'] = null) {
  if (guard.leave && !guard.leave()) return;
  guard.leave = null;
  app.goal = goal;
  app.tab = tab;
}

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(title: string, text?: string, bad = false) {
  app.toast = { title, text, bad };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (app.toast = null), 6000);
}

let songsVersion = -1;
export const link = connect(
  (s) => {
    app.state = s;
    syncTemplates(s.layouts);
    if (s.songsVersion !== songsVersion) {
      if (songsVersion !== -1) loadSongs();
      songsVersion = s.songsVersion;
    }
  },
  (ok) => (app.online = ok),
);

export async function loadSongs() {
  const list: SongSummary[] = await (await fetch('/api/songs')).json();
  app.songs = list.sort((a, b) => a.collection.localeCompare(b.collection) || (a.number ?? 1e9) - (b.number ?? 1e9) || titleOf(a).localeCompare(titleOf(b)));
}

export async function getSong(id: string): Promise<Song> {
  return (await fetch('/api/songs/' + encodeURIComponent(id))).json();
}

async function postSong(path: string, body: unknown): Promise<Song> {
  const res = await fetch('/api/songs' + path, { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  await loadSongs();
  return data;
}
export const saveSong = (song: Song) => postSong('', song);
export const makeVersion = (fromId: string, name: string) => postSong(`/${encodeURIComponent(fromId)}/version`, { name });

export async function deleteSong(id: string) {
  await fetch('/api/songs/' + encodeURIComponent(id), { method: 'DELETE' });
  await loadSongs();
}

// Songs and versions

/** The original of a version, or the song itself. */
export function rootId(id: string): string {
  const of = app.byId.get(id)?.versionOf;
  return of && app.byId.has(of) ? of : id;
}
export const versionsOf = (id: string) => app.songs.filter((s) => s.id !== id && s.versionOf === id);
/** The version the open event uses. Everywhere else the original is used. */
export const inEvent = (id: string) => app.event?.ids.find((x) => rootId(x) === rootId(id)) ?? id;
/** Place of a song in the open event, or -1. */
export const placeInEvent = (id: string | null) => placeIn(app.event?.ids ?? [], id, rootId);
export const isOwnVersion = (id: string) => rootId(id) !== id;

/** Any song-like object: the title in the language of the event, else in any language. */
export function titleOf(s: { title: Record<string, string> } | null | undefined, lang = app.lang): string {
  return s?.title[lang] || Object.values(s?.title ?? {}).find(Boolean) || t('No title');
}

export const isPoem = (s: { number?: number | null; header?: string }) => s.number == null && s.header === 'title';
export const isAnnouncement = (s: { number?: number | null; header?: string }) => s.number == null && s.header === 'none';

/** Second line under a title: "Drogi Pańskie 408", "Poem · 4 screens", "Own song". */
export function placeOf(s: SongSummary, short = false): string {
  if (s.medley) return t('Medley · {n} songs', { n: s.medley });
  if (s.number != null && s.collection) return `${short ? s.collectionKey : s.collection} ${s.number}`;
  if (isPoem(s)) return t('Poem · {n} screens', { n: s.slides });
  if (isAnnouncement(s)) return t('Announcement');
  return s.source ? s.collection : [t('Own song'), s.collection].filter(Boolean).join(' · ');
}

/** "stol" finds "stół". */
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/æ/g, 'ae');
// Texts are long, so each one is folded once.
const folded = new Map<string, string>();
function plain(s: string): string {
  let f = folded.get(s);
  if (f === undefined) folded.set(s, (f = fold(s)));
  return f;
}

/** Songs that match, best first. "408" and "DP 408" find numbers, anything else finds words. */
export function findSongs(query: string, pool: SongSummary[], collectionKey = ''): SongSummary[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const m = q.match(/^([^\d\s]*)\s*(\d+)$/);
  if (m) {
    const rank = (s: SongSummary) => (String(s.number) === m[2] ? 0 : 2) + (s.collectionKey === collectionKey ? 0 : 1);
    const hits = pool.filter((s) => s.number != null && String(s.number).startsWith(m[2]) && (!m[1] || s.collectionKey.toLowerCase() === m[1]));
    if (hits.length) return hits.sort((a, b) => rank(a) - rank(b) || a.number! - b.number!);
  }
  const f = fold(q);
  const words = f.split(/\s+/);
  const inTitle = (s: SongSummary) => Object.values(s.title).some((x) => plain(x).includes(f));
  return pool.filter((s) => words.every((w) => plain(s.search).includes(w))).sort((a, b) => Number(inTitle(b)) - Number(inTitle(a)));
}

// Parts of a song

/** "Verse 2", "Refrain", "Bridge". */
export function partName(key: string): string {
  const k = key.replace(/^\d+:/, '');
  const m = k.match(/^([a-z]*)(\d*)$/i);
  if (/^\d+$/.test(k)) return t('Verse {n}', { n: k });
  const n = m?.[2] ? ` ${m[2]}` : '';
  if (m?.[1] === 'c') return t('Refrain') + n;
  if (m?.[1] === 'b') return t('Bridge') + n;
  return k;
}

/** "after verse 1", for a part that is sung more than once. */
export function partAfter(keys: string[], i: number): string {
  if (keys.filter((k) => k === keys[i]).length < 2) return '';
  for (let j = i - 1; j >= 0 && partIndex(keys[j]) === partIndex(keys[i]); j--) {
    const m = keys[j].match(/^(?:\d+:)?(\d+)$/);
    if (m) return t('after verse {n}', { n: m[1] });
  }
  return '';
}
export function partFull(keys: string[], i: number): string {
  if (!keys[i]) return '';
  const after = partAfter(keys, i);
  return partName(keys[i]) + (after ? `, ${after}` : '');
}

// Languages

export const langName = (code: string) => app.state?.languages.find((l) => l.code === code)?.name ?? code.toUpperCase();

// Events

export const updateEvent = (id: string, patch: Partial<Omit<EventInfo, 'id'>>) => link.send('eventUpdate', { id, ...patch });
export function addToEvent(ev: EventInfo, songId: string) {
  if (!ev.ids.includes(songId)) updateEvent(ev.id, { ids: [...ev.ids, songId] });
}
export const newId = () => Math.random().toString(36).slice(2, 10);

const LOCALES = { en: 'en-GB', pl: 'pl', no: 'nb' };
export function formatDate(iso: string, weekday = false): string {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00');
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  const s = d.toLocaleDateString(LOCALES[ui.lang], { weekday: weekday ? 'long' : undefined, day: 'numeric', month: 'long', year });
  return s[0].toUpperCase() + s.slice(1);
}
export const formatTime = (iso: string) => new Date(iso).toLocaleString(LOCALES[ui.lang], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export const eventName = (ev: EventInfo) => ev.name || formatDate(ev.date, true) || t('Event without a name');
export const today = () => new Date().toLocaleDateString('sv');

// Screens

function urls(path: string): string[] {
  const srv = app.state?.server;
  if (!srv) return [];
  // name.local survives IP changes where mDNS works (macOS, Windows 10+). The IP is the safe default.
  const local = srv.hostname ? `${srv.hostname.replace(/\.local$/i, '').toLowerCase()}.local` : null;
  return [...srv.ips, ...(local ? [local] : []), 'localhost'].map((h) => `http://${h}:${srv.port}${path}`);
}
export const displayUrls = (profileId: string) => urls(`/display/${encodeURIComponent(profileId)}`);
export const remoteUrls = () => urls('/remote');

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast(t('Could not copy'), text, true);
    return false;
  }
}

/** Per computer, so it lives in localStorage. */
export function remembered(key: string, fallback = ''): { value: string } {
  let v = $state(fallback);
  try {
    v = localStorage.getItem(key) ?? fallback;
  } catch {}
  return {
    get value() {
      return v;
    },
    set value(x) {
      v = x;
      try {
        localStorage.setItem(key, x);
      } catch {}
    },
  };
}
export const oneClick = remembered('followSelection', '0');

// SongTreasures

export async function stApi(path: string, body?: unknown) {
  const res = await fetch('/api/st/' + path, body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : undefined);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? 'Request failed');
  return json;
}
