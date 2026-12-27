<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, link, makeVersion, titleOf, toast, versionsOf } from '../store.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Finder from '../ui/Finder.svelte';
  import type { Song } from '../../shared/types';
  import X from '@lucide/svelte/icons/x';

  // "make" copies a song. "link" turns an own song into a version of an original.
  let { mode, id, onclose, onmade }: { mode: 'make' | 'link'; id: string; onclose: () => void; onmade: (id: string, song?: Song) => void } = $props();
  let versions = $derived(versionsOf(id));
  const taken = (n: string) => versionsOf(untrack(() => id)).some((v) => v.versionName === n);
  const suggested = app.event?.name ?? '';
  let name = $state(taken(suggested) ? '' : suggested);
  // svelte-ignore state_referenced_locally
  let from = $state(id);
  let original = $state('');
  let busy = $state(false);
  async function submit(e: Event) {
    e.preventDefault();
    if (mode === 'link') {
      link.send('songLink', { songId: id, versionOf: original, name });
      onmade(id);
      return onclose();
    }
    busy = true;
    try {
      const song = await makeVersion(from, name);
      onmade(song.id, song);
      onclose();
    } catch (err) {
      toast(t('Not saved'), t((err as Error).message), true);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={mode === 'make' ? t('Make your own version') : t('Make it a version of…')} {onclose}>
  <form class="stack" onsubmit={submit}>
    {#if mode === 'make'}
      <p class="note">{t('It starts as a copy. Change the text, the order or the notes as you like. The original stays exactly as it is.')}</p>
    {:else}
      <p class="note">{t('For a copy you made by hand. It moves under the original, and you pick it per event. Its text and notes do not change.')}</p>
      {#if original}
        <div class="row chosen"><strong class="grow">{titleOf(app.byId.get(original))}</strong><button type="button" class="icon" aria-label={t('Pick another original')} onclick={() => (original = '')}><X size={16} /></button></div>
      {:else}
        <div class="find"><Finder pool={app.roots.filter((s) => s.id !== id && !s.medley)} label={t('Find the original')} onpick={(x) => (original = x)} max={8} /></div>
      {/if}
    {/if}
    <!-- svelte-ignore a11y_autofocus -->
    <label class="field">{t('Name, so you recognise it next time')}<input autofocus={mode === 'make'} bind:value={name} placeholder={t('Christmas 2026')} /></label>
    {#if mode === 'make' && versions.length}
      <label class="field">{t('Copy from')}
        <select bind:value={from}><option value={id}>{t('Original')}</option>{#each versions as v (v.id)}<option value={v.id}>{v.versionName || t('Own version')}</option>{/each}</select>
      </label>
    {/if}
    <div class="actions"><button type="button" onclick={onclose}>{t('Cancel')}</button><button class="primary" disabled={busy || !name.trim() || (mode === 'link' && !original)}>{mode === 'make' ? t('Make version') : t('Make it a version')}</button></div>
  </form>
</Dialog>

<style>
  form { gap: 16px; }
  .chosen { background: var(--accent-soft); border-radius: var(--radius-s); padding: 6px 6px 6px 12px; }
  .find :global(ul) { max-height: 260px; }
</style>
