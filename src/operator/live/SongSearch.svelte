<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, findSongs, inEvent, link, placeOf, titleOf } from '../store.svelte';
  import { openSong, sel } from './selection.svelte';
  import Search from '@lucide/svelte/icons/search';

  let { hint = true }: { hint?: boolean } = $props();
  let q = $state('');
  let at = $state(0);
  let input: HTMLInputElement;
  let hits = $derived(findSongs(q, app.roots, sel.collection).slice(0, 8));
  // Only the exact number goes live. Without a prefix like "DP" it MUST be in the songbook in use.
  let goesLive = $derived.by(() => {
    const [, book, n] = q.trim().match(/^([^\d\s]*)\s*(\d+)$/) ?? [];
    const s = hits[at];
    return !!s && !!n && String(s.number) === n && (book ? s.collectionKey.toLowerCase() === book.toLowerCase() : !sel.collection || s.collectionKey === sel.collection);
  });

  function pick(id: string, live = false) {
    if (live) link.send('setLive', { songId: inEvent(id) });
    openSong(id);
    q = '';
    // Enter and the arrow keys MUST work on the song right away.
    input.blur();
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') at = Math.min(at + 1, hits.length - 1);
    else if (e.key === 'ArrowUp') at = Math.max(at - 1, 0);
    // An exact number goes straight to the screens, anything else only opens the song.
    else if (e.key === 'Enter' && hits[at]) pick(hits[at].id, goesLive);
    else if (e.key === 'Escape') {
      q = '';
      input.blur();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
</script>

<div class="search">
  <div class="box">
    <Search size={18} />
    <input id="search" bind:this={input} bind:value={q} oninput={() => (at = 0)} {onkeydown} placeholder={t('Song number or title')} aria-label={t('Song number or title')} autocomplete="off" role="combobox" aria-expanded={!!hits.length} aria-controls="hits" aria-activedescendant={hits.length ? `hit-${at}` : undefined} />
  </div>
  {#if q.trim()}
    <div class="hits" id="hits" role="listbox" aria-label={t('Songs')}>
      {#each hits as s, i (s.id)}
        <button class="plain hit" id="hit-{i}" class:at={i === at} role="option" aria-selected={i === at} tabindex="-1" onpointerdown={(e) => e.preventDefault()} onclick={() => pick(s.id)}>
          <span class="ellipsis">{titleOf(s)}</span><span class="fine ellipsis">{placeOf(s)}</span>
        </button>
      {:else}
        <p class="note pad">{t('No song matches.')}</p>
      {/each}
      {#if hits.length}<p class="fine foot">{goesLive ? t('Enter shows it on the screens. A click only opens it.') : t('Enter opens it.')}</p>{/if}
    </div>
  {:else if hint}
    <p class="fine hint">{t('Type 408, DP 408 or a few words, then Enter')}</p>
  {/if}
</div>

<style>
  .search { position: relative; }
  .box { position: relative; display: flex; align-items: center; }
  .box :global(svg) { position: absolute; left: 14px; color: var(--text-2); pointer-events: none; }
  input { width: 100%; min-height: 46px; padding-left: 42px; font-size: 16px; }
  .hint { margin-top: 8px; }
  .hits { position: absolute; z-index: 10; top: 52px; left: 0; right: 0; background: var(--panel); border: 1px solid var(--line-strong); border-radius: var(--radius); box-shadow: var(--shadow-pop); padding: 6px; }
  .hit { display: flex; flex-direction: column; align-items: stretch; gap: 0; width: 100%; padding: 7px 10px; border-radius: var(--radius-s); font-size: 14px; font-weight: 600; }
  .hit .fine { font-weight: 400; }
  .hit.at, .hit:hover { background: var(--accent-soft); }
  .foot { padding: 6px 10px 4px; border-top: 1px solid var(--line); margin-top: 4px; }
</style>
