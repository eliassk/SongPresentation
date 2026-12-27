<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, go, link, rootId } from '../store.svelte';
  import { openSong, sel } from './selection.svelte';
  import Info from '../ui/Info.svelte';
  import Radio from '@lucide/svelte/icons/radio';
  import Check from '@lucide/svelte/icons/check';

  // The banner is the one-column form: it shows only while there is a song to open.
  let { banner = false }: { banner?: boolean } = $props();
  let s = $derived(app.state!.stSession);
  let pick = $derived(s?.code ? s.suggestion : null);
  let have = $derived(!!pick?.songId && !!sel.song && rootId(sel.song.id) === rootId(pick.songId));
  const label = $derived(pick ? `${pick.collection} ${pick.number}`.trim() : '');

  // A wrong code stays in the field, so it can be corrected.
  let typed = $state<string | null>(null);
  let code = $derived(typed ?? (s?.error ? s.code : ''));
  let problem = $derived(
    !s?.error ? '' : s.error === 'Session not found.' ? t('No session with this code. Check it with the leader.') : s.error === 'Session has expired.' ? t('This session has ended. Ask the leader for a new code.') : t(s.error),
  );
  function follow(e: Event) {
    e.preventDefault();
    if (!code.trim()) return;
    link.send('stFollow', { code });
    typed = null;
  }
  const stop = () => {
    typed = null;
    link.send('stFollow', { code: '' });
  };

  let busy = $state(false);
  let failed = $state('');
  async function signIn() {
    busy = true;
    failed = '';
    try {
      const res = await fetch('/api/st/login', { method: 'POST', body: '{}' });
      if (!res.ok) failed = t((await res.json()).error);
    } finally {
      busy = false;
    }
  }
</script>

{#if banner}
  {#if pick?.songId && !have && !s?.error}
    <div class="pick wide">
      <span class="dot ok"></span>
      <div class="grow"><span class="lbl">{t('Leader chose')} {label}</span><strong class="ellipsis">{pick.title}</strong></div>
      <button class="primary" onclick={() => openSong(pick!.songId!)}>{t('Open')}</button>
    </div>
  {/if}
{:else}
  <section class="card pad box" aria-label={t('Follow the leader')}>
    {#if s?.available && s.code && !s.error}
      <div class="row">
        <span class="dot ok"></span><strong>{t('Following leader')}</strong><b class="gold num">{s.code}</b>
        <span class="grow"></span>
        <button class="link" onclick={stop}>{t('Stop')}</button>
      </div>
      {#if !pick}
        <p class="note">{t('Waiting for the leader to pick a song.')}</p>
      {:else if have}
        <p class="note row"><Check size={16} color="var(--ok)" /> {t('You have the leader’s song open')}</p>
      {:else if pick.songId}
        <div class="pick">
          <div class="grow"><span class="lbl">{t('Leader chose')}</span><strong class="ellipsis">{pick.title}</strong><span class="fine">{label}</span></div>
          <button class="primary" onclick={() => openSong(pick!.songId!)}>{t('Open')}</button>
        </div>
      {:else}
        <strong>{t('Leader chose')} {label}</strong>
        <p class="note">{t('This song is not in your library.')}</p>
        <button class="link" onclick={() => go('settings', { page: 'songtreasures' })}>{t('Download songs in Settings')}</button>
      {/if}
    {:else}
      <div class="row">
        {#if s?.error}<span class="dot live"></span>{:else}<Radio size={16} />{/if}
        <strong>{t('Follow the leader')}</strong>
        <Info title="Follow the leader" text="Type the code from the leader’s SongTreasures app. When they pick a song, it is offered here. It never goes on the screens by itself." />
      </div>
      {#if s?.available}
        <form class="row" onsubmit={follow}>
          <input class="grow num" class:bad={!!problem} placeholder={t('Code from the leader')} aria-label={t('Code from the leader')} autocomplete="off" value={code} oninput={(e) => (typed = e.currentTarget.value.toUpperCase())} />
          <button type="submit">{t('Follow')}</button>
        </form>
        {#if problem && typed === null}<p class="err" role="alert">{problem}</p>{/if}
      {:else if !s?.canSignIn}
        <p class="note">{t('Works in the desktop app.')}</p>
      {:else if s.signedIn}
        <p class="note">{t('Download SongTreasures songs first.')}</p>
        <button class="link" onclick={() => go('settings', { page: 'songtreasures' })}>{t('Download songs in Settings')}</button>
      {:else}
        <p class="note">{busy ? t('Sign in in the window that opened. It closes by itself.') : t('Sign in to SongTreasures to follow a leader.')}</p>
        <button class="link" disabled={busy} onclick={signIn}>{busy ? t('Waiting for sign-in…') : t('Sign in')}</button>
        {#if failed}<p class="err" role="alert">{failed}</p>{/if}
      {/if}
    {/if}
  </section>
{/if}

<style>
  .box { display: flex; flex-direction: column; align-items: stretch; gap: 10px; }
  .box > .link { align-self: flex-start; }
  .box strong { font-size: 14px; }
  form button { min-height: 40px; }
  form input { min-height: 40px; }
  .pick { display: flex; align-items: center; gap: 12px; background: var(--accent-soft); border: 1px solid var(--accent); border-radius: var(--radius); padding: 10px 12px; }
  .pick .grow { display: flex; flex-direction: column; }
  .pick.wide { padding: 8px 12px; }
  .lbl { font-size: 12px; font-weight: 600; color: var(--accent-ink); }
</style>
