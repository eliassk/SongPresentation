<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, findSongs, placeOf, titleOf, versionsOf } from '../store.svelte';
  import type { SongSummary } from '../../shared/types';
  import Search from '@lucide/svelte/icons/search';
  import Plus from '@lucide/svelte/icons/plus';
  import Check from '@lucide/svelte/icons/check';

  let { pool = app.roots, onpick, has = () => false, label = t('Song number or title'), max = 30, empty }: {
    pool?: SongSummary[];
    onpick: (id: string) => void;
    /** Already added. */
    has?: (id: string) => boolean;
    label?: string;
    max?: number;
    empty?: Snippet;
  } = $props();
  let q = $state('');
  let hits = $derived(findSongs(q, pool).slice(0, max));
  // Enter adds the first hit, so a whole list goes in without the mouse.
  function onkeydown(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!hits[0]) return;
    if (!has(hits[0].id)) onpick(hits[0].id);
    e.currentTarget.select();
  }
</script>

<div class="finder">
  <div class="box"><Search size={18} /><input bind:value={q} {onkeydown} placeholder={label} aria-label={label} autocomplete="off" /></div>
  {#if q.trim()}
    <ul>
      {#each hits as s (s.id)}
        {@const n = versionsOf(s.id).length}
        <li>
          <span class="txt"><strong>{titleOf(s)}</strong><span class="fine">{placeOf(s)}</span>{#if n}<span class="badge own">{t('own versions: {n}', { n })}</span>{/if}</span>
          {#if has(s.id)}<span class="badge ok"><Check size={13} /> {t('Added')}</span>
          {:else}<button type="button" class="primary add" title={t('Add')} aria-label={t('Add {name}', { name: titleOf(s) })} onclick={() => onpick(s.id)}><Plus size={17} /></button>{/if}
        </li>
      {:else}<li class="note">{t('No song matches.')}</li>{/each}
    </ul>
  {:else}{@render empty?.()}{/if}
</div>

<style>
  .finder { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .box { position: relative; display: flex; align-items: center; flex: none; }
  .box :global(svg) { position: absolute; left: 12px; color: var(--text-2); pointer-events: none; }
  input { width: 100%; min-height: 42px; padding-left: 38px; font-size: 15px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; overflow: auto; min-height: 0; }
  li { display: flex; align-items: center; gap: 10px; border: 1px solid var(--line); border-radius: var(--radius-s); padding: 8px 10px; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
  .txt strong { font-weight: 600; line-height: 1.3; }
  .add { width: 34px; padding: 0; min-height: 34px; flex: none; }
</style>
