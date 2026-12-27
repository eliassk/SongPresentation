<script lang="ts">
  import { t } from '../shared/i18n.svelte';
  import { app, eventName, go, loadSongs, type Tab } from './store.svelte';
  import Live from './live/Live.svelte';
  import Events from './events/Events.svelte';
  import Songs from './songs/Songs.svelte';
  import Settings from './settings/Settings.svelte';
  import Done from '@lucide/svelte/icons/circle-check';
  import Alert from '@lucide/svelte/icons/circle-alert';

  loadSongs();

  const tabs: { id: Tab; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'events', label: 'Events' },
    { id: 'songs', label: 'Songs' },
    { id: 'settings', label: 'Settings' },
  ];

  let onAir = $derived(!!app.state?.liveSong && !app.state.live.blank);
  let air = $derived(onAir ? t('On air') : app.state?.live.blank ? t('Blanked') : t('Off air'));
  let screens = $derived((app.state?.profiles ?? []).filter((p) => app.state!.connected[p.id]).length);
</script>

<div class="shell">
  <header>
    <div class="brand">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <rect x="2" y="5" width="9" height="14" rx="2" fill="var(--accent)" />
        <rect x="13" y="5" width="9" height="14" rx="2" fill="var(--text)" />
      </svg>
      <span class="wide">SongPresentation</span>
    </div>

    <nav class="seg" aria-label={t('Sections')}>
      {#each tabs as tb (tb.id)}
        <button class:on={app.tab === tb.id} aria-current={app.tab === tb.id ? 'page' : undefined} onclick={() => app.tab !== tb.id && go(tb.id)}>{t(tb.label)}</button>
      {/each}
    </nav>

    <div class="status">
      {#if app.event}<span class="pill wide ellipsis">{eventName(app.event)}</span>{/if}
      <span class="pill" class:onair={onAir} title={air}><span class="dot" class:live={onAir}></span><span class="word">{air}</span></span>
      {#if app.state && !app.online}
        <span class="pill onair"><span class="dot live"></span>{t('Reconnecting…')}</span>
      {:else}
        <span class="pill wide"><span class="dot" class:ok={screens}></span>{screens ? t('{n} screens connected', { n: screens }) : t('No screens connected')}</span>
      {/if}
    </div>
  </header>

  <main>
    {#if !app.state}
      <p class="muted pad">{t('Starting…')}</p>
    {:else if app.tab === 'live'}
      <Live />
    {:else if app.tab === 'events'}
      <Events />
    {:else if app.tab === 'songs'}
      <Songs />
    {:else}
      <Settings />
    {/if}
  </main>

  <div class="toasts" role="status">
    {#if app.toast}
      <div class="toast" class:bad={app.toast.bad}>
        {#if app.toast.bad}<Alert size={20} />{:else}<Done size={20} />{/if}
        <div><strong>{app.toast.title}</strong>{#if app.toast.text}<span>{app.toast.text}</span>{/if}</div>
      </div>
    {/if}
  </div>
</div>

<style>
  .shell { height: 100%; min-width: 460px; display: flex; flex-direction: column; }
  header { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 16px; padding: 10px 20px; background: var(--panel); border-bottom: 1px solid var(--line); }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 15px; }
  nav button { min-height: 34px; padding: 5px 21px; font-size: 14px; }
  .status { justify-self: end; display: flex; gap: 8px; min-width: 0; max-width: 100%; }
  .pill { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; color: var(--text-2); background: var(--panel-2); border-radius: 999px; padding: 5px 12px; white-space: nowrap; }
  .pill.ellipsis { display: block; }
  .pill.onair { background: var(--live-soft); color: var(--live-ink); }
  .onair .dot { animation: pulse 1.8s var(--ease) infinite; }
  @keyframes pulse {
    from { box-shadow: 0 0 0 0 rgba(214, 52, 60, 0.5); }
    to { box-shadow: 0 0 0 6px rgba(214, 52, 60, 0); }
  }
  @media (prefers-reduced-motion: reduce) { .onair .dot { animation: none; } }
  main { flex: 1; min-height: 0; }

  /* Above the bars with Save and Apply. */
  .toasts { position: fixed; right: 16px; bottom: 80px; z-index: 50; }
  .toast { display: flex; gap: 12px; align-items: center; width: 400px; max-width: calc(100vw - 32px); background: var(--text); color: #fff; border-radius: var(--radius); padding: 12px 16px; box-shadow: var(--shadow-pop); font-size: 13px; }
  .toast :global(svg) { color: #6fcf8f; flex: none; }
  .toast.bad :global(svg) { color: #ff9a9e; }
  .toast strong { display: block; font-size: 14px; }
  .toast span { display: block; overflow-wrap: anywhere; color: #e2ded6; }

  @media (max-width: 1199px) {
    header { grid-template-columns: auto 1fr auto; padding: 8px 12px; }
    nav { justify-self: start; }
    nav button { padding: 5px 13px; font-size: 13px; }
    .wide { display: none !important; }
  }
  @media (max-width: 599px) {
    header { gap: 10px; }
    .brand { display: none; }
    .pill { position: relative; }
    .word { position: absolute; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
</style>
