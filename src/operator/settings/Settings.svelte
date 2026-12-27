<script module lang="ts">
  // Kept while other tabs are open.
  const view = $state({ page: 'screens', id: '', part: '' });
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, guard } from '../store.svelte';
  import Screens from './Screens.svelte';
  import Screen from './Screen.svelte';
  import Looks from './Looks.svelte';
  import Look from './Look.svelte';
  import Languages from './Languages.svelte';
  import SongTreasures from './SongTreasures.svelte';
  import Phone from './Phone.svelte';
  import About from './About.svelte';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Lang from '@lucide/svelte/icons/languages';
  import Cloud from '@lucide/svelte/icons/cloud-download';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Cog from '@lucide/svelte/icons/settings';

  const PAGES = [
    ['screens', 'Screens', Monitor],
    ['looks', 'LED looks', Sparkles],
    ['languages', 'Languages', Lang],
    ['songtreasures', 'SongTreasures', Cloud],
    ['phone', 'Phone remote', Smartphone],
    ['about', 'App and updates', Cog],
  ] as const;

  function open(page: string, id = '', part = '') {
    if (guard.leave && !guard.leave()) return;
    guard.leave = null;
    Object.assign(view, { page, id, part });
  }
  $effect(() => {
    const g = app.goal;
    untrack(() => {
      if (g?.page) open(g.page);
      app.goal = null;
    });
  });

  let width = $state(innerWidth);
  let narrow = $derived(width < 1000);
  let screen = $derived(view.page === 'screens' && app.state!.profiles.some((p) => p.id === view.id) ? view.id : '');
  let look = $derived(view.page === 'looks' ? view.id : '');
</script>

<svelte:window bind:innerWidth={width} />

{#if look}
  {#key look}<Look id={look} {narrow} onclose={() => open('looks')} />{/key}
{:else if screen}
  {#key screen}<Screen id={screen} {narrow} connect={view.part === 'connect'} onclose={() => open('screens')} />{/key}
{:else}
  <div class="settings" class:narrow>
    {#if narrow}
      <select value={view.page} onchange={(e) => open(e.currentTarget.value)} aria-label={t('Settings')}>{#each PAGES as [id, name] (id)}<option value={id}>{t(name)}</option>{/each}</select>
    {:else}
      <nav class="card menu" aria-label={t('Settings')}>
        {#each PAGES as [id, name, Icon] (id)}<button class="plain" class:on={view.page === id} aria-current={view.page === id ? 'page' : undefined} onclick={() => open(id)}><Icon size={18} /> {t(name)}</button>{/each}
      </nav>
    {/if}
    <div class="page">
      {#if view.page === 'screens'}<Screens onopen={(id, part) => open('screens', id, part)} onlanguages={() => open('languages')} />
      {:else if view.page === 'looks'}<Looks onopen={(id) => open('looks', id)} onscreens={() => open('screens')} />
      {:else if view.page === 'languages'}<Languages />
      {:else if view.page === 'songtreasures'}<SongTreasures />
      {:else if view.page === 'phone'}<Phone />
      {:else}<About />{/if}
    </div>
  </div>
{/if}

<style>
  .settings { height: 100%; display: grid; grid-template-columns: 236px minmax(0, 1fr); gap: 20px; padding: 16px; }
  .narrow { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 12px; padding: 12px; }
  .narrow select { justify-self: start; }
  .menu { padding: 10px; display: flex; flex-direction: column; gap: 4px; }
  .menu button { display: flex; justify-content: flex-start; gap: 12px; padding: 10px 14px; font-weight: 600; border-radius: var(--radius-s); font-size: 14px; }
  .menu button:hover { background: var(--panel-2); }
  .menu button.on { background: var(--accent-soft); }
  .menu .on :global(svg) { color: var(--accent-ink); }
  .page { overflow: auto; min-height: 0; margin: -4px; padding: 4px; display: flex; flex-direction: column; gap: 14px; }
  .page > :global(*) { flex: none; }
  /* Shared by the smaller pages. */
  .page :global(.block) { max-width: 720px; padding: 18px 20px; display: flex; flex-direction: column; gap: 10px; }
  .page :global(.listline) { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .page :global(.listline:last-child) { border-bottom: none; }
</style>
