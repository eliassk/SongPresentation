<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, link } from '../store.svelte';
  let st = $derived(app.state!);
  let name = $state('');
  let code = $state('');
  let taken = $derived(st.languages.some((l) => l.code === code.trim().toLowerCase()));
  let used = $derived(new Set([...app.songs.flatMap((s) => s.languages), ...st.events.flatMap((e) => e.languages), ...st.profiles.flatMap((p) => p.languages)]));
  function first(c: string) {
    link.send('languagesSet', { languages: [...st.languages.filter((l) => l.code === c), ...st.languages.filter((l) => l.code !== c)] });
  }
  function add(e: Event) {
    e.preventDefault();
    const c = code.trim().toLowerCase();
    if (!c || taken) return;
    link.send('languagesSet', { languages: [...st.languages, { code: c, name: name.trim() || c.toUpperCase() }] });
    name = code = '';
  }
</script>

<h1>{t('Languages')}</h1>
<section class="card block">
  <h2>{t('Languages you can use in an event')}</h2>
  <div>
    {#each st.languages as l, i (l.code)}
      <div class="listline"><span class="grow"><strong>{l.name}</strong> <span class="fine">{l.code}</span>{#if !i}<br /><span class="fine">{t('New events start with this language')}</span>{/if}</span>
        {#if !i}<span class="badge own">{t('Default')}</span>
        {:else}
          {#if !used.has(l.code)}<button class="link danger" onclick={() => link.send('languagesSet', { languages: st.languages.filter((x) => x.code !== l.code) })}>{t('Remove')}</button>{/if}
          <button class="link" onclick={() => first(l.code)}>{t('Make default')}</button>
        {/if}</div>
    {/each}
  </div>
</section>
<form class="card block" onsubmit={add}>
  <h2>{t('Add a language')}</h2><p class="note">{t('Songs can then have a text in this language too.')}</p>
  <div class="row form"><label class="field grow">{t('Name')}<input bind:value={name} placeholder="Deutsch" /></label><label class="field code">{t('Short code')}<input bind:value={code} maxlength="8" placeholder="de" class:bad={taken} /></label><button class="primary" disabled={!code.trim() || taken}>{t('Add language')}</button></div>
  {#if taken}<p class="err">{t('This language is already in the list.')}</p>{/if}
</form>

<style>
  strong { font-weight: 600; }
  .form { align-items: flex-end; }
  .code { width: 100px; }
</style>
