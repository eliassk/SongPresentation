<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { loadSongs, toast } from '../store.svelte';
  import { eventApi, type Pending } from './file.svelte';
  import Dialog from '../ui/Dialog.svelte';

  let { pending, onclose, onopen }: { pending: Pending; onclose: () => void; onopen: (id: string) => void } = $props();
  let replace = $state(true);
  let busy = $state(false);
  async function open() {
    busy = true;
    try {
      const r = await eventApi('import', { event: pending.event, replace });
      await loadSongs();
      onopen(r.id);
      onclose();
    } catch (e) {
      toast(t('Could not open the file'), t((e as Error).message), true);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t('Open event from a file')} {onclose}>
  <div>
    <h2>{pending.name || t('Event without a name')}</h2>
    <p class="note">{t('{items} items, {added} new songs', { items: pending.items, added: pending.added })}</p>
  </div>
  {#if pending.changed.length}
    <div class="stack">
      <p>{t('These are different on this computer:')}</p>
      <ul>{#each pending.changed as c}<li>{c}</li>{/each}</ul>
      <label><input type="radio" bind:group={replace} value={true} /> {t('Use the ones from the file')}</label>
      <label><input type="radio" bind:group={replace} value={false} /> {t('Keep the ones on this computer')}</label>
    </div>
  {/if}
  <div class="actions"><button onclick={onclose}>{t('Cancel')}</button><button class="primary" disabled={busy} onclick={open}>{t('Open event')}</button></div>
</Dialog>

<style>
  ul { margin: 0; padding: 8px 12px 8px 28px; background: var(--panel-2); border-radius: var(--radius-s); max-height: 180px; overflow: auto; font-size: 13px; }
  label { display: flex; gap: 8px; align-items: center; font-weight: 500; }
  input { min-height: 0; accent-color: var(--accent-ink); }
</style>
