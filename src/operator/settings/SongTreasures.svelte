<script lang="ts">
  import { t, ui } from '../../shared/i18n.svelte';
  import { app, formatTime, stApi } from '../store.svelte';
  import Switch from '../ui/Switch.svelte';

  interface Col { id: string; key: string; name: string; languages: string[] }
  let st = $derived(app.state!);
  let status = $derived(st.importStatus);
  let canSignIn = $derived(!!st.stSession?.canSignIn);
  let imported = $derived(app.songs.filter((s) => s.source === 'songtreasures').length);

  let collections = $state<Col[]>([]);
  let picked = $state<Record<string, boolean>>({});
  let langs = $state<Record<string, boolean>>({});
  let signingIn = $state(false);
  let checking = $state(false);
  let error = $state('');

  async function run(fn: () => Promise<unknown>) {
    error = '';
    try {
      await fn();
    } catch (e) {
      error = (e as Error).message;
    }
  }
  async function loadCollections() {
    const list: Col[] = await stApi('collections');
    const had = new Set(app.state!.stImport?.collections.map((c) => c.id));
    for (const c of list) picked[c.id] ??= had.has(c.id);
    for (const l of app.state!.stImport?.languages ?? app.state!.languages.map((x) => x.code)) langs[l] ??= true;
    collections = list;
  }
  // Silent: without a sign-in from before, the page simply offers one.
  if (app.state!.stSession?.canSignIn) {
    checking = true;
    loadCollections().catch(() => {}).finally(() => (checking = false));
  }
  const signIn = () =>
    run(async () => {
      signingIn = true;
      try {
        await stApi('login', {});
        await loadCollections();
      } finally {
        signingIn = false;
      }
    });
  const update = () => run(() => stApi('resync', {}));
  function again() {
    if (confirm(t('Download every imported song again? Notes and languages are kept. Skipped verses reset on songs whose verse order changes.'))) run(() => stApi('reimport', {}));
  }

  let names = $derived(new Intl.DisplayNames([ui.lang === 'no' ? 'nb' : ui.lang], { type: 'language' }));
  const nameOf = (code: string) => {
    try {
      return names.of(code.replace('_', '-')) ?? code;
    } catch {
      return code;
    }
  };
  let offered = $derived([...new Set(collections.filter((c) => picked[c.id]).flatMap((c) => c.languages))].sort((a, b) => nameOf(a).localeCompare(nameOf(b))));
  const rank = (l: string) => (st.languages.findIndex((x) => x.code === l) + 1 || 99);
  const download = () =>
    run(() =>
      stApi('import', {
        collections: collections.filter((c) => picked[c.id]),
        // The default language first: it sets titles and short names of songbooks.
        languages: offered.filter((l) => langs[l]).sort((a, b) => rank(a) - rank(b)),
        languageNames: Object.fromEntries(offered.map((l) => [l, new Intl.DisplayNames([l.replace('_', '-')], { type: 'language' }).of(l.replace('_', '-')) ?? l])),
      }),
    );
</script>

<h1>SongTreasures</h1>
{#if !canSignIn}
  <section class="card block"><h2>{t('{n} songs from SongTreasures', { n: imported })}</h2><p class="note">{t('Downloading works in the desktop app.')}</p></section>
{:else}
  {#if imported}
    <section class="card block">
      <h2>{t('{n} songs from SongTreasures', { n: imported })}</h2>
      <p class="note">{t('Updates only touch the originals. Your own versions, notes and songs stay as they are.')}</p>
      <div class="row wrap"><button class="primary" disabled={status.running} onclick={update}>{status.running ? t('Working…') : t('Check for updates')}</button>{#if st.stImport?.lastSync}<span class="note">{t('Last checked {when}', { when: formatTime(st.stImport.lastSync) })}</span>{/if}</div>
    </section>
  {/if}
  {#if status.running || status.message || error || status.error}
    <section class="card block" role="status">
      {#if status.running}<progress max={status.total || 1} value={status.done} aria-label={t('Download')}></progress>{/if}
      {#if status.message}<p>{t(status.message, status.vars)}</p>{/if}
      {#if error || status.error}<p class="err">{t(error || status.error)}</p>{/if}
    </section>
  {/if}
  <section class="card block">
    <h2>{t('Songbooks and languages to download')}</h2>
    {#if collections.length}
      <div>
        {#each collections as c (c.id)}<div class="listline"><span class="grow row"><strong>{c.name}</strong>{#if c.key}<span class="badge">{c.key}</span>{/if}</span><Switch label={c.name} checked={!!picked[c.id]} onchange={(on) => (picked[c.id] = on)} /></div>{/each}
      </div>
      {#if offered.length}
        <div class="row"><h3 class="grow">{t('Languages')}</h3><button class="link" onclick={() => offered.forEach((l) => (langs[l] = true))}>{t('Select all')}</button><button class="link" onclick={() => offered.forEach((l) => (langs[l] = false))}>{t('Select none')}</button></div>
        <div class="chips">{#each offered as l (l)}<button class="chip" class:on={langs[l]} aria-pressed={!!langs[l]} onclick={() => (langs[l] = !langs[l])}>{nameOf(l)}</button>{/each}</div>
        <p class="fine">{t('More languages take longer to download.')}</p>
      {/if}
      <div class="row wrap"><button class="primary" disabled={status.running || !offered.some((l) => langs[l])} onclick={download}>{t('Download selected')}</button>{#if imported}<button disabled={status.running} onclick={again}>{t('Download everything again')}</button>{/if}</div>
    {:else if checking}<p class="note">{t('Looking for your SongTreasures sign-in…')}</p>
    {:else}
      <p class="note">{t('Sign in to SongTreasures first. Its window opens on top and closes by itself.')}</p>
      <div class="row"><button class="primary" disabled={signingIn} onclick={signIn}>{signingIn ? t('Waiting for sign-in…') : t('Sign in to SongTreasures')}</button>{#if signingIn}<button onclick={() => fetch('/api/st/cancel', { method: 'POST' })}>{t('Cancel')}</button>{/if}</div>
    {/if}
  </section>
{/if}

<style>
  strong { font-weight: 600; }
  .wrap { flex-wrap: wrap; gap: 10px 14px; }
  progress { width: 100%; accent-color: var(--accent-ink); }
</style>
