<script lang="ts">
  import { t } from '../shared/i18n.svelte';
  import Download from '@lucide/svelte/icons/download';
  import Upload from '@lucide/svelte/icons/upload';

  let { name, empty, dirty }: { name: string; empty: boolean; dirty: boolean } = $props();

  let picker: HTMLInputElement;
  let msg = $state('');
  let busy = $state(false);
  let replace = $state(true);
  let pending = $state.raw<{ event: unknown; name: string; items: number; added: number; changed: string[] } | null>(null);

  async function post(route: string, body: unknown) {
    const res = await fetch('/api/event/' + route, { method: 'POST', body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }
  async function run(fn: () => Promise<void>) {
    busy = true;
    msg = '';
    try {
      await fn();
    } catch (e) {
      msg = t((e as Error).message);
    } finally {
      busy = false;
    }
  }

  const exportEvent = () =>
    run(async () => {
      const event = await post('export', { name });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(event)], { type: 'application/json' }));
      a.download = event.setlist.name.replace(/[\\/:*?"<>|]+/g, '-') + '.songevent.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
    });

  const choose = () =>
    run(async () => {
      const file = picker.files?.[0];
      picker.value = '';
      if (!file) return;
      let event: unknown;
      try {
        event = JSON.parse(await file.text());
      } catch {
        throw new Error('This is not an event file.');
      }
      replace = true;
      pending = { event, ...(await post('check', { event })) };
    });

  const importEvent = () =>
    run(async () => {
      if (!pending) return;
      const open = !dirty || confirm(t('The current setlist has unsaved changes. Open another one anyway?'));
      const r = await post('import', { event: pending.event, replace, open });
      pending = null;
      msg = t('Imported “{name}”.', { name: r.name });
    });
</script>

<div class="buttons">
  <button disabled={empty || busy} title={t('Save this setlist with its songs, notes and templates to a file for another computer')} onclick={exportEvent}><Download size={14} /> {t('Export event')}</button>
  <button disabled={busy} title={t('Open an event file from another computer')} onclick={() => picker.click()}><Upload size={14} /> {t('Import event')}</button>
  <input type="file" accept=".json" hidden bind:this={picker} onchange={choose} />
</div>
{#if pending}
  <div class="box">
    <strong>{pending.name}</strong>
    <span>{t('{items} items, {added} new songs', { items: pending.items, added: pending.added })}</span>
    {#if pending.changed.length}
      <label title={pending.changed.join('\n')}><input type="checkbox" bind:checked={replace} /> {t('Replace {n} that differ on this computer', { n: pending.changed.length })}</label>
      <small>{pending.changed.slice(0, 5).join(', ')}{pending.changed.length > 5 ? '…' : ''}</small>
    {/if}
    <div class="buttons">
      <button onclick={() => (pending = null)}>{t('Cancel')}</button>
      <button class="primary" disabled={busy} onclick={importEvent}>{t('Import')}</button>
    </div>
  </div>
{/if}
{#if msg}<p role="status">{msg}</p>{/if}

<style>
  .buttons { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .buttons button { flex: 1; font-size: 12px; padding: 5px 6px; gap: 5px; white-space: nowrap; }
  .box { display: flex; flex-direction: column; gap: 6px; background: var(--panel-2); border-radius: var(--radius); padding: 10px 10px 2px; margin-bottom: 8px; font-size: 13px; }
  label { display: flex; gap: 8px; align-items: center; }
  small { color: var(--muted); }
  p { margin: 0 0 8px; font-size: 12px; color: var(--text-2); }
</style>
