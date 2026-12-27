<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, getSong, partName, saveSong, titleOf, toast } from '../store.svelte';
  import { slideKeys } from '../../shared/slides';
  import { moved, sorter } from '../ui/sorter.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Finder from '../ui/Finder.svelte';
  import Up from '@lucide/svelte/icons/arrow-up';
  import Down from '@lucide/svelte/icons/arrow-down';
  import Grip from '@lucide/svelte/icons/grip-vertical';
  import X from '@lucide/svelte/icons/x';
  import type { Song } from '../../shared/types';

  let { id = '', onclose, onsave }: { id?: string; onclose: () => void; onsave: (song: Song) => void } = $props();
  // Each part keeps all slide keys of its song and which of them play.
  interface Part { songId: string; song: Song; all: string[]; on: boolean[] }
  let name = $state('');
  let parts = $state<Part[]>([]);
  let old: Song | null = null;
  let busy = $state(false);

  async function toPart(songId: string, keys: string[] = []): Promise<Part> {
    const song = await getSong(songId);
    const all = slideKeys(song);
    // Saved keys follow the order of the song, so a refrain MAY be left out in one place only.
    const saved = keys.filter((k) => all.includes(k));
    let next = 0;
    return { songId, song, all, on: all.map((k) => !keys.length || (k === saved[next] && !!++next)) };
  }
  // svelte-ignore state_referenced_locally
  if (id)
    getSong(id).then(async (s) => {
      old = s;
      name = titleOf(s);
      parts = (await Promise.all((s.medley ?? []).map((p) => (app.byId.has(p.songId) ? toPart(p.songId, p.keys) : null)))).filter((p) => p !== null);
    });
  async function add(songId: string) {
    const p = await toPart(songId);
    if (!parts.length && !name) name = t('Medley') + ': ' + titleOf(p.song);
    parts.push(p);
  }
  const move = (from: number, to: number) => (parts = moved(parts, from, to));
  const rows = sorter(move);
  async function save() {
    busy = true;
    try {
      const lang = app.lang;
      const saved = await saveSong({
        ...(old ?? {}),
        id,
        title: { ...(old?.title ?? {}), [lang]: name.trim() || t('Medley') },
        collection: 'Medley',
        collectionKey: 'MED',
        number: null,
        medley: parts.map((p) => ({ songId: p.songId, keys: p.on.every(Boolean) ? [] : p.all.filter((_, i) => p.on[i]) })),
      } as Song);
      onsave(saved);
      onclose();
    } catch (e) {
      toast(t('Not saved'), t((e as Error).message), true);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={id ? t('Edit medley') : t('Medley from songs')} {onclose} width={620}>
  <p class="note">{t('Several songs shown as one, one after the other. Click a verse to leave it out.')}</p>
  <label class="field">{t('Name')}<input bind:value={name} /></label>
  <ol use:rows.list>
    {#each parts as p, i (p)}
      <li>
        <div class="row">
          <button class="icon grip" title={t('Drag to move')} aria-label={t('Move {name}. Use the up and down arrow keys.', { name: titleOf(p.song) })}><Grip size={17} /></button>
          <strong class="grow ellipsis">{rows.slot(i) + 1}. {titleOf(p.song)}</strong>
          <button class="icon" disabled={!i} aria-label={t('Move up')} onclick={() => move(i, i - 1)}><Up size={16} /></button>
          <button class="icon" disabled={i === parts.length - 1} aria-label={t('Move down')} onclick={() => move(i, i + 1)}><Down size={16} /></button>
          <button class="icon" aria-label={t('Remove')} onclick={() => parts.splice(i, 1)}><X size={16} /></button>
        </div>
        <div class="chips">{#each p.all as k, n}<button class="chip" class:on={p.on[n]} aria-pressed={p.on[n]} onclick={() => (p.on[n] = !p.on[n])}>{partName(k)}</button>{/each}</div>
      </li>
    {/each}
  </ol>
  <div class="find"><Finder pool={app.roots.filter((s) => !s.medley)} onpick={add} label={parts.length ? t('Add the next song') : t('Add the first song')} max={6} /></div>
  <div class="actions"><button onclick={onclose}>{t('Cancel')}</button><button class="primary" disabled={busy || !parts.some((p) => p.on.some(Boolean))} onclick={save}>{t('Save medley')}</button></div>
</Dialog>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { border: 1px solid var(--line); border-radius: var(--radius); padding: 10px 12px 10px 6px; display: flex; flex-direction: column; gap: 8px; background: var(--panel); }
  .chips { padding-left: 28px; }
  .row { gap: 2px; }
  .find :global(ul) { max-height: 260px; }
</style>
