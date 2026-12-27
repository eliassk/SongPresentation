<script module lang="ts">
  // Kept while other tabs are open.
  const view = $state({ id: '', q: '', filter: 'all' as 'all' | 'own' | 'versions', book: '' });
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, findSongs, formatTime, go, placeOf, rootId, stApi, titleOf, toast, versionsOf } from '../store.svelte';
  import SongView from './SongView.svelte';
  import Editor from './Editor.svelte';
  import Search from '@lucide/svelte/icons/search';
  import Back from '@lucide/svelte/icons/arrow-left';
  import type { Song } from '../../shared/types';

  let st = $derived(app.state!);
  let width = $state(innerWidth);
  let narrow = $derived(width < 880);
  let editing = $state.raw<{ song: Song | null; kind?: 'song' | 'poem' | 'announcement'; addTo?: string } | null>(null);

  $effect(() => {
    const g = app.goal;
    untrack(() => {
      if (!g) return;
      if (g.song) view.id = g.song;
      if (g.add) editing = { song: null, kind: g.add, addTo: g.addTo };
      app.goal = null;
    });
  });

  let withVersions = $derived(new Set(app.songs.filter((s) => rootId(s.id) !== s.id).map((s) => rootId(s.id))));
  let books = $derived([...new Set(app.roots.map((s) => s.collection).filter(Boolean))]);
  let pool = $derived(app.roots.filter((s) => (view.filter === 'all' || (view.filter === 'own' ? !s.source : withVersions.has(s.id))) && (!view.book || s.collection === view.book)));
  let list = $derived(view.q.trim() ? findSongs(view.q, pool) : pool);
  let selected = $derived(app.byId.has(view.id) ? view.id : '');
  let imported = $derived(app.songs.filter((s) => s.source === 'songtreasures').length);

  async function update() {
    try {
      await stApi('resync', {});
    } catch (e) {
      toast(t('Could not check for updates'), t((e as Error).message), true);
    }
  }
  function saved(song: Song, added: boolean) {
    const back = editing?.addTo;
    editing = null;
    view.id = song.id;
    if (back && added) go('events', { event: back });
  }
  function close() {
    const back = editing?.addTo;
    editing = null;
    if (back) go('events', { event: back });
  }
</script>

<svelte:window bind:innerWidth={width} />

{#if editing}
  <Editor song={editing.song} kind={editing.kind} addTo={editing.addTo} onclose={close} onsaved={saved} />
{:else}
  <div class="songs" class:narrow>
    {#if !narrow || !selected}
      <aside class="card side">
        <div class="top">
          <div class="row"><h2 class="grow">{t('Songs')}</h2><button class="primary" onclick={() => (editing = { song: null })}>{t('Add new')}</button></div>
          <div class="box"><Search size={18} /><input bind:value={view.q} placeholder={t('Number, title or a line')} aria-label={t('Number, title or a line')} /></div>
          <div class="chips">
            {#each [['all', 'All'], ['own', 'Own songs'], ['versions', 'With versions']] as const as [f, name]}
              <button class="chip" class:on={view.filter === f} aria-pressed={view.filter === f} onclick={() => (view.filter = f)}>{t(name)}</button>
            {/each}
          </div>
          {#if books.length > 1}
            <select class="small" class:set={!!view.book} bind:value={view.book} aria-label={t('Songbook')}><option value="">{t('All songbooks')}</option>{#each books as b}<option value={b}>{b}</option>{/each}</select>
          {/if}
        </div>
        <div class="list">
          {#each list as s (s.id)}
            {@const n = withVersions.has(s.id) ? versionsOf(s.id).length : 0}
            <button class="plain item" class:on={selected && rootId(selected) === s.id} onclick={() => (view.id = s.id)}>
              <span class="grow txt"><strong class="ellipsis">{titleOf(s)}</strong><span class="fine ellipsis">{placeOf(s)}</span></span>
              {#if n}<span class="badge own">{t('{n} versions', { n })}</span>{/if}
            </button>
          {:else}<p class="note pad">{t('No song matches.')}</p>{/each}
        </div>
        <div class="st">
          <span class="grow"><strong>SongTreasures</strong><span class="fine">{st.importStatus.running ? t(st.importStatus.message) : [t('{n} songs', { n: imported }), st.stImport?.lastSync && t('checked {when}', { when: formatTime(st.stImport.lastSync) })].filter(Boolean).join(' · ')}</span></span>
          {#if imported && st.stSession?.canSignIn}<button class="small" disabled={st.importStatus.running} onclick={update}>{t('Check for updates')}</button>
          {:else}<button class="small" onclick={() => go('settings', { page: 'songtreasures' })}>{t('Open')}</button>{/if}
        </div>
      </aside>
    {/if}
    {#if selected}
      <section class="card main">
        {#if narrow}<button class="link back" onclick={() => (view.id = '')}><Back size={16} /> {t('All songs')}</button>{/if}
        <SongView id={selected} onselect={(id) => (view.id = id)} onedit={(song) => (editing = { song })} />
      </section>
    {:else if !narrow}
      <section class="card main welcome"><h1>{t('Song library')}</h1><p class="note">{t('Pick a song to read it, or to make your own version of it. Texts from SongTreasures are locked, so the original is always there for a standard meeting.')}</p></section>
    {/if}
  </div>
{/if}

<style>
  .songs { height: 100%; display: grid; grid-template-columns: minmax(290px, 360px) minmax(0, 1fr); gap: 16px; padding: 16px; }
  .songs.narrow { grid-template-columns: minmax(0, 1fr); padding: 12px; }
  .card { min-height: 0; }
  .side { display: flex; flex-direction: column; overflow: hidden; }
  .top { padding: 14px 16px 10px; display: flex; flex-direction: column; gap: 10px; }
  .box { position: relative; display: flex; align-items: center; }
  .box :global(svg) { position: absolute; left: 12px; color: var(--text-2); pointer-events: none; }
  .box input { width: 100%; min-height: 42px; padding-left: 38px; font-size: 15px; }
  .list { flex: 1; min-height: 0; overflow: auto; padding: 0 10px 10px; }
  .item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 11px; border: 1px solid transparent; border-radius: var(--radius-s); content-visibility: auto; contain-intrinsic-size: auto 54px; }
  .item:hover { background: var(--panel-2); }
  .item.on { background: var(--accent-soft); border-color: var(--accent); }
  .txt { display: flex; flex-direction: column; }
  .txt strong { font-weight: 600; }
  .st { display: flex; align-items: center; gap: 10px; margin: 0 12px 12px; padding: 10px 12px; background: var(--panel-2); border-radius: var(--radius); font-size: 13px; }
  .st .fine { display: block; }
  .main { overflow: auto; }
  .back { margin: 12px 16px 0; }
  .welcome { padding: 32px; display: flex; flex-direction: column; gap: 8px; }
  .welcome p { max-width: 60ch; }
</style>
