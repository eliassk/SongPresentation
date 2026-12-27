import { app, getSong, inEvent, link, oneClick } from '../store.svelte';
import { slideKeys } from '../../shared/slides';
import type { Song } from '../../shared/types';

/** The song open in Live. It MAY differ from the one on the screens. Kept while other tabs are open. */
class Selection {
  song = $state.raw<Song | null>(null);
  keys = $derived(slideKeys(this.song));
  isLive = $derived(!!this.song && this.song.id === app.state?.live.songId);
  skipped = $derived(new Set(this.song ? (app.state?.disabled[this.song.id] ?? []) : []));
  notes = $derived(this.song ? app.state?.notes[this.song.id] : undefined);
  /** One-column layout: which part is visible. */
  tab = $state<'verses' | 'order' | 'screens'>('verses');
  /** Songbook used for a bare number. */
  collection = $state('');
}
export const sel = new Selection();

let lastLiveId: string | null = null;
/** The open song follows the screens whenever the song on them changes, e.g. from the phone. */
export function followLive(live: Song | null) {
  if (live && (live.id !== lastLiveId || sel.song?.id === live.id)) {
    sel.song = live;
    if (live.collectionKey) sel.collection = live.collectionKey;
  }
  lastLiveId = live?.id ?? null;
}

export async function openSong(id: string, exact = false) {
  const use = exact ? id : inEvent(id);
  if (oneClick.value === '1' && use !== app.state!.live.songId) link.send('setLive', { songId: use });
  sel.song = await getSong(use);
  if (sel.song.collectionKey) sel.collection = sel.song.collectionKey;
  sel.tab = 'verses';
}
export function show(index = 0) {
  if (sel.song) link.send('setLive', { songId: sel.song.id, slideIndex: index });
}
