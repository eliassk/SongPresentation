<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, copyText, displayUrls, langName, link, toast } from '../store.svelte';
  import LangChips from '../ui/LangChips.svelte';
  import Open from '@lucide/svelte/icons/external-link';
  import Copy from '@lucide/svelte/icons/copy';
  import Check from '@lucide/svelte/icons/check';
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import type { Profile } from '../../shared/types';

  let { bare = false }: { bare?: boolean } = $props();
  let st = $derived(app.state!);
  // Without an event every language is offered, so one that is switched off can come back.
  let options = $derived(app.event ? app.languages : st.languages.map((l) => l.code));
  let many = $derived(options.length > 1);
  let same = $derived(st.profiles.every((p) => p.languages.join() === st.profiles[0].languages.join()));

  let copied = $state('');
  async function copy(p: Profile) {
    if (!(await copyText(displayUrls(p.id)[0]))) return;
    copied = p.id;
    setTimeout(() => copied === p.id && (copied = ''), 3000);
    toast(t('{name}: link copied', { name: p.name }), t('In OBS, add a Browser source and paste it as the URL. Size {w} × {h}.', { w: p.width, h: p.height }));
  }
</script>

<section class:card={!bare} class:pad={!bare} class="screens" aria-label={t('Screens')}>
  {#if !bare}
    <div class="row"><h3 class="grow">{t('Screens')}</h3><span class="fine">{many && app.event ? t('Languages for this event') : same ? t('{language} on all screens', { language: st.profiles[0].languages.map(langName).join(' + ') }) : ''}</span></div>
  {/if}
  {#each st.profiles as p (p.id)}
    <div class="screen">
      <div class="row">
        <span class="dot" class:ok={st.connected[p.id]} title={st.connected[p.id] ? t('Connected') : t('Not connected')}></span>
        <strong class="grow ellipsis">{p.name}</strong>
        <a class="icon" href={displayUrls(p.id)[0]} target="_blank" title={t('Open in the browser')} aria-label={t('Open {name} in the browser', { name: p.name })}><Open size={17} /></a>
        <button class="icon" class:done={copied === p.id} title={t('Copy the link for OBS')} aria-label={t('Copy the link to {name}', { name: p.name })} onclick={() => copy(p)}>{#if copied === p.id}<Check size={17} />{:else}<Copy size={17} />{/if}</button>
        <span class="fine size">{t('Text size')}</span>
        <div class="step">
          <button class="icon" title={t('Smaller text')} aria-label={t('Smaller text')} onclick={() => link.send('fontStep', { id: p.id, delta: -4 })}><Minus size={15} /></button>
          <span class="num">{st.fitted?.[p.id] ?? (p.text.autoFit ? p.text.maxSize : p.text.size)}</span>
          <button class="icon" title={t('Larger text')} aria-label={t('Larger text')} onclick={() => link.send('fontStep', { id: p.id, delta: 4 })}><Plus size={15} /></button>
        </div>
      </div>
      {#if many}
        <div class="langs"><LangChips {options} value={p.languages} label={t('Languages on {name}', { name: p.name })} onchange={(languages) => link.send('profileLanguages', { id: p.id, languages })} /></div>
      {/if}
    </div>
  {/each}
</section>

<style>
  .screens { display: flex; flex-direction: column; gap: 14px; }
  .screen { display: flex; flex-direction: column; gap: 8px; }
  .screen > .row { gap: 6px; }
  .screen .dot { margin-right: 4px; }
  .langs { padding-left: 18px; }
  .icon.done { background: var(--ok-soft); color: var(--ok-ink); }
  .step { display: inline-flex; align-items: center; border: 1px solid var(--line-strong); border-radius: var(--radius-s); }
  .step span { min-width: 26px; text-align: center; font-size: 13px; font-weight: 700; }
  .step .icon { width: 28px; min-height: 30px; }
  .size { white-space: nowrap; margin-left: 4px; }
  @media (max-width: 599px) { .size { display: none; } }
</style>
