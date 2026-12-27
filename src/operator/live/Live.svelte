<script lang="ts">
  import { flushSync, untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, getSong, langName, link, placeInEvent, titleOf } from '../store.svelte';
  import { followLive, openSong, sel, show } from './selection.svelte';
  import SongSearch from './SongSearch.svelte';
  import Leader from './Leader.svelte';
  import Order from './Order.svelte';
  import SongPane from './SongPane.svelte';
  import OnAir from './OnAir.svelte';
  import Screens from './Screens.svelte';
  import Up from '@lucide/svelte/icons/chevron-up';
  import Down from '@lucide/svelte/icons/chevron-down';

  let st = $derived(app.state!);
  $effect(() => {
    const live = st.liveSong;
    untrack(() => followLive(live));
  });
  // Own text changed, or the song was deleted, while this tab was closed.
  $effect(() => {
    if (!app.songs.length) return;
    untrack(() => {
      if (!sel.song || sel.isLive) return;
      const { id, versionOf } = sel.song;
      // A deleted version gives way to its original. Any other deleted song is closed.
      if (app.byId.has(id)) reload(id);
      else if (versionOf && app.byId.has(versionOf)) reload(id, versionOf);
      else sel.song = null;
    });
  });
  async function reload(id: string, as = id) {
    const fresh = await getSong(as);
    if (sel.song?.id === id) sel.song = fresh;
  }

  let width = $state(innerWidth);
  let wide = $derived(width >= 1200);
  let narrow = $derived(width < 880);
  let tiny = $derived(width < 600);

  let screensOpen = $state(false);
  let online = $derived(st.profiles.filter((p) => st.connected[p.id]).length);
  let same = $derived(st.profiles.every((p) => p.languages.join() === st.profiles[0].languages.join()));
  let nextId = $derived.by(() => {
    const ids = app.event?.ids ?? [];
    const i = placeInEvent(st.live.songId);
    return i >= 0 ? ids[i + 1] : ids[0];
  });

  // After Tab the arrow keys and Enter belong to the focused control, after a click to the song.
  let tabbing = false;
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Tab') tabbing = true;
    const el = e.target as HTMLElement;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (el.matches('input, textarea, select')) {
      if (e.key === 'Escape') el.blur();
      return;
    }
    if (tabbing && (e.key === 'Enter' || e.key === ' ') && el.matches('button, a')) return;
    // The digit lands in the search box.
    if (/^\d$/.test(e.key)) return focusSearch();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(k)) link.send('step', { delta: 1 });
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) link.send('step', { delta: -1 });
    else if (k === 'b' || k === '.') link.send('blank', {});
    else if (k === 'l') link.send('layoutsOff', {});
    // Enter held down in the search MUST NOT show the song it just opened.
    else if (k === 'Enter') e.repeat || show(0);
    else if (k === ']') link.send('songStep', { delta: 1 });
    else if (k === '[') link.send('songStep', { delta: -1 });
    else if (k === 'n') link.send('eventStep', { delta: 1 });
    else if (k === 'p') link.send('eventStep', { delta: -1 });
    else if (k === '/') focusSearch();
    else return;
    e.preventDefault();
  }
  function focusSearch() {
    if (narrow) sel.tab = 'order';
    // The tab MUST be on the page before the box can take the key.
    flushSync();
    document.getElementById('search')?.focus();
  }
</script>

<svelte:window onkeydown={onKey} onpointerdown={() => (tabbing = false)} bind:innerWidth={width} />

{#if wide}
  <div class="live wide">
    <div class="col">
      <div class="card pad"><SongSearch /></div>
      <Leader />
      <Order />
    </div>
    <div class="col scroll"><SongPane /></div>
    <div class="col scroll">
      <OnAir />
      <Screens />
    </div>
  </div>
{:else if !narrow}
  <div class="live mid">
    <div class="col">
      <SongSearch hint={false} />
      <Leader />
      <Order />
    </div>
    <div class="col">
      <OnAir compact />
      <div class="col scroll grow"><SongPane narrow /></div>
      <div class="card foot">
        {#if screensOpen}<div class="more"><Screens bare /></div>{/if}
        <div class="row">
          <span class="dot" class:ok={online}></span>
          <strong>{online ? t('{n} screens connected', { n: online }) : t('No screens connected')}</strong>
          <span class="note ellipsis">{same ? t('{language} on all screens', { language: st.profiles[0].languages.map(langName).join(' + ') }) : ''}</span>
          <span class="grow"></span>
          <button class="link" aria-expanded={screensOpen} onclick={() => (screensOpen = !screensOpen)}>{t('Text size and links')} {#if screensOpen}<Down size={16} />{:else}<Up size={16} />{/if}</button>
        </div>
      </div>
    </div>
  </div>
{:else}
  <div class="live one">
    <OnAir compact />
    <Leader banner />
    <div class="seg tabs" role="tablist">
      <button role="tab" aria-selected={sel.tab === 'verses'} class:on={sel.tab === 'verses'} onclick={() => (sel.tab = 'verses')}>{t('Verses')}</button>
      <button role="tab" aria-selected={sel.tab === 'order'} class:on={sel.tab === 'order'} onclick={() => (sel.tab = 'order')}>{tiny ? t('Order') : t('Running order')}</button>
      <button role="tab" aria-selected={sel.tab === 'screens'} class:on={sel.tab === 'screens'} onclick={() => (sel.tab = 'screens')}>{t('Screens')}</button>
    </div>
    {#if sel.tab === 'verses'}
      <div class="col scroll grow"><SongPane narrow {tiny} /></div>
      {#if nextId && app.byId.has(nextId)}
        <div class="card foot row"><span class="note">{tiny ? t('Then') : t('Next song')}</span><strong class="grow ellipsis">{titleOf(app.byId.get(nextId))}</strong><button onclick={() => openSong(nextId!, true)}>{t('Open')}</button></div>
      {/if}
    {:else if sel.tab === 'order'}
      <SongSearch hint={false} />
      <div class="col grow"><Leader /><Order /></div>
    {:else}
      <div class="col scroll grow"><Screens /></div>
    {/if}
  </div>
{/if}

<style>
  .live { height: 100%; padding: 16px; display: grid; gap: 16px; }
  .wide { grid-template-columns: minmax(280px, 344px) minmax(0, 1fr) minmax(340px, 400px); }
  .mid { grid-template-columns: 300px minmax(0, 1fr); gap: 12px; padding: 12px; }
  .one { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
  .col { display: flex; flex-direction: column; gap: inherit; min-height: 0; }
  .col :global(> *) { flex: none; }
  .col :global(> .order), .col > .grow, .one > .grow { flex: 1 1 0; }
  /* Room for the shadow and the focus ring inside a scrolling column. */
  .scroll { overflow: auto; margin: -4px; padding: 4px; }
  .tabs { background: var(--track); flex: none; }
  .tabs button { min-height: 34px; }
  .one > :global(*) { flex: none; }
  .one > .grow { flex: 1 1 0; }
  .foot { padding: 8px 14px; font-size: 13px; }
  .more { padding: 8px 0 14px; border-bottom: 1px solid var(--line); margin-bottom: 8px; max-height: 40vh; overflow: auto; }
</style>
