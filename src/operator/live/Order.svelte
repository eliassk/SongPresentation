<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, eventName, formatDate, go, isOwnVersion, langName, link, oneClick, placeInEvent, placeOf, titleOf, today } from '../store.svelte';
  import { openSong, sel } from './selection.svelte';
  import Info from '../ui/Info.svelte';
  import Switch from '../ui/Switch.svelte';
  import Pencil from '@lucide/svelte/icons/pencil';

  let st = $derived(app.state!);
  let ev = $derived(app.event);
  let liveAt = $derived(placeInEvent(st.live.songId));
  let own = $derived(ev?.ids.filter(isOwnVersion).length ?? 0);
  let coming = $derived(st.events.filter((e) => !e.date || e.date >= today()).sort((a, b) => (a.date || '9').localeCompare(b.date || '9')).slice(0, 6));

  // Keeps the song on the screens visible in a long event.
  let list = $state<HTMLElement>();
  $effect(() => {
    if (liveAt >= 0) list?.children[liveAt]?.scrollIntoView({ block: 'nearest' });
  });
</script>

<section class="card order">
  {#if ev}
    <div class="head">
      <div class="row"><h2 class="grow ellipsis">{eventName(ev)}</h2><button class="link" onclick={() => go('events', { event: ev!.id })}><Pencil size={14} /> {t('Edit')}</button><button class="link" title={t('Go back to the original songs and the default language')} onclick={() => link.send('eventOpen', { id: '' })}>{t('Close')}</button></div>
      <p class="fine">{[t('{n} items', { n: ev.ids.length }), ev.languages.map(langName).join(' + '), own ? t('own versions: {n}', { n: own }) : t('original texts')].join(' · ')}</p>
    </div>
    <div class="list" bind:this={list}>
      {#each ev.ids as id, i (id)}
        {@const s = app.byId.get(id)}
        <button class="plain item" class:open={sel.song?.id === id} class:live={i === liveAt} class:past={i < liveAt} onclick={() => openSong(id, true)} ondblclick={() => link.send('setLive', { songId: id })} title={t('Click to open, double-click to show')}>
          <span class="n num">{i + 1}</span>
          <span class="grow txt"><span class="title two">{s ? titleOf(s) : '…'}</span><span class="fine ellipsis">{s ? placeOf(s, true) : ''}</span></span>
          {#if isOwnVersion(id)}<span class="badge own ellipsis">{s?.versionName || t('Own version')}</span>{/if}
        </button>
      {:else}
        <p class="note pad">{t('This event has no songs yet.')} <button class="link" onclick={() => go('events', { event: ev!.id })}>{t('Add songs')}</button></p>
      {/each}
    </div>
  {:else}
    <div class="head"><h2>{t('No event is open')}</h2><p class="fine">{t('Open one to see its songs here, or just search for a song.')}</p></div>
    <div class="list">
      {#each coming as e (e.id)}
        <button class="plain item" onclick={() => link.send('eventOpen', { id: e.id })}>
          <span class="grow txt"><span class="title ellipsis">{eventName(e)}</span><span class="fine">{[formatDate(e.date), t('{n} items', { n: e.ids.length })].filter(Boolean).join(' · ')}</span></span>
          <span class="gold">{t('Open')}</span>
        </button>
      {/each}
      <p class="pad"><button onclick={() => go('events', { page: 'new' })}>{t('New event')}</button></p>
    </div>
  {/if}
  <div class="foot">
    <div class="row">
      <span>{t('One click shows the song')}</span>
      <Info title="One click shows the song" text="On: clicking a song puts it on the screens at once. Off: it only opens here, and you press Show when it is time." />
      <span class="grow"></span>
      <Switch label={t('One click shows the song')} checked={oneClick.value === '1'} onchange={(on) => (oneClick.value = on ? '1' : '0')} />
    </div>
    {#if ev}<p class="fine">{t('N next song · P previous song')}</p>{/if}
  </div>
</section>

<style>
  .order { display: flex; flex-direction: column; min-height: 220px; overflow: hidden; }
  .head { padding: 16px; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 4px; }
  .list { flex: 1; min-height: 0; overflow: auto; padding: 8px; }
  .item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 10px; border: 1px solid transparent; border-radius: var(--radius-s); margin-bottom: 2px; }
  .item:hover { background: var(--panel-2); }
  .n { min-width: 20px; text-align: right; font-size: 13px; font-weight: 600; color: var(--text-2); }
  .txt { display: flex; flex-direction: column; }
  .title { font-weight: 600; line-height: 1.3; }
  .two { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .past .title { color: var(--text-2); }
  .open { background: var(--accent-soft); border-color: var(--accent-line); }
  .live, .live:hover { background: var(--live-soft); border-color: var(--live-line); }
  .live .title, .live .n { color: var(--live-ink); }
  .badge { max-width: 42%; display: block; }
  .foot { border-top: 1px solid var(--line); padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 500; }
  .foot .fine { font-weight: 400; }
</style>
