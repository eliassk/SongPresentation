<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, eventName, formatDate, link, newId, today } from '../store.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import LangChips from '../ui/LangChips.svelte';

  let { onclose, oncreate }: { onclose: () => void; oncreate: (id: string) => void } = $props();
  let st = $derived(app.state!);
  let name = $state('');
  let date = $state(today());
  // The default language comes first in the list. Nothing else is switched on by itself.
  let languages = $state([app.state!.languages[0].code]);
  let from = $state('');

  function create(e: Event) {
    e.preventDefault();
    const id = newId();
    link.send('eventCreate', { id, name, date, languages, ids: st.events.find((x) => x.id === from)?.ids ?? [] });
    oncreate(id);
    onclose();
  }
</script>

<Dialog title={t('New event')} {onclose} width={560}>
  <form class="stack" onsubmit={create}>
    <div class="two">
      <label class="field">{t('Name')}<input bind:value={name} placeholder={t('Sunday meeting')} /></label>
      <label class="field">{t('Date')}<input type="date" bind:value={date} /></label>
    </div>
    <div class="field">{t('Languages')}<LangChips options={st.languages.map((l) => l.code)} value={languages} onchange={(v) => (languages = v)} label={t('Languages')} /></div>
    <p class="note">{t('One language: a single-language event, with no language buttons in Live.')}<br />{t('More than one: you choose which languages each screen shows.')}</p>
    <label class="field">{t('Start with')}
      <select bind:value={from}>
        <option value="">{t('An empty list')}</option>
        {#each st.events as e (e.id)}<option value={e.id}>{t('Copy of {name}', { name: [eventName(e), e.name && formatDate(e.date)].filter(Boolean).join(' · ') })}</option>{/each}
      </select>
    </label>
    <div class="actions"><button type="button" onclick={onclose}>{t('Cancel')}</button><button class="primary">{t('Create event')}</button></div>
  </form>
</Dialog>

<style>
  form { gap: 18px; }
  .two { display: grid; grid-template-columns: minmax(0, 1fr) 170px; gap: 12px; }
</style>
