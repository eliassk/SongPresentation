<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, langName, link, newId } from '../store.svelte';
  import { liveLayout } from '../../shared/slides';
  import { shown } from './sample';
  import { placeName } from './changes';
  import Stage from '../../display/Stage.svelte';
  import Menu from '../ui/Menu.svelte';
  import Lang from '@lucide/svelte/icons/languages';
  import Place from '@lucide/svelte/icons/panel-top';
  import Calendar from '@lucide/svelte/icons/calendar';
  import type { Profile } from '../../shared/types';

  let { onopen, onlanguages }: { onopen: (id: string, part?: string) => void; onlanguages: () => void } = $props();
  let st = $derived(app.state!);
  let now = $derived(shown(st));
  const about = (p: Profile) => (p.mode === 'confidence' ? t('Current verse, next verse and notes') : p.background.type === 'transparent' ? t('Text over a video picture') : t('What the congregation reads'));
  const place = (p: Profile) => (p.mode === 'confidence' ? t('Only singers see it') : { full: t('Text on the full screen'), upper: t('Text in the upper part'), own: t('Text in its own area') }[placeName(p.area)]);

  // The new screen comes back from the server, then its page opens.
  let waiting = $state('');
  function add(from: Profile) {
    waiting = 'display-' + newId();
    link.send('profileAdd', { fromId: from.id, id: waiting, name: `${from.name} (2)` });
  }
  $effect(() => {
    if (waiting && st.profiles.some((p) => p.id === waiting)) onopen(waiting);
  });
</script>

<div class="row"><div class="grow"><h1>{t('Your screens')}</h1><p class="note">{st.liveSong ? t('Shown exactly as people see them right now') : t('Shown with a sample song')}</p></div>
  <Menu label={t('Add a screen')}>
    <p class="fine copyof">{t('Start as a copy of')}</p>
    {#each st.profiles as p (p.id)}<button class="item close" onclick={() => add(p)}>{p.name}</button>{/each}
  </Menu>
</div>

<div class="cards">
  {#each st.profiles as p (p.id)}
    <section class="card screen">
      <div class="pic"><div style:aspect-ratio="{p.width} / {p.height}"><Stage profile={p} layout={st.liveSong ? liveLayout(st) : null} song={now.song} slideIndex={now.slideIndex} blank={st.live.blank} disabled={now.disabled} notes={now.notes} checker /></div></div>
      <div class="row"><div class="grow"><h2 class="ellipsis">{p.name}</h2><p class="fine">{about(p)}</p></div><span class="badge" class:ok={st.connected[p.id]}>{st.connected[p.id] ? t('Connected') : t('Not connected')}</span></div>
      <div class="facts">
        <span><Lang size={15} /> {p.languages.map(langName).join(' + ')}</span>
        <span><Place size={15} /> {place(p)}</span>
      </div>
      <div class="row"><button class="primary" onclick={() => onopen(p.id)}>{t('Change')}</button><button onclick={() => onopen(p.id, 'connect')}>{t('How to connect')}</button></div>
    </section>
  {/each}
</div>

<section class="card row lang">
  <Calendar size={18} />
  <div class="grow"><strong>{t('New events start with {language} only', { language: st.languages[0].name })}</strong><p class="fine">{t('More languages are added per event, in Events.')}</p></div>
  <button onclick={onlanguages}>{t('Change language')}</button>
</section>

<style>
  .copyof { padding: 4px 10px 6px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 16px; }
  .screen { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
  .pic { aspect-ratio: 2 / 1; display: grid; place-items: center; border-radius: var(--radius-s); overflow: hidden; background: #111; }
  .pic > div { height: 100%; max-width: 100%; }
  .facts { border-top: 1px solid var(--line); padding-top: 10px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--text-2); flex: 1; }
  .facts span { display: flex; align-items: center; gap: 8px; }
  .lang { padding: 14px 18px; gap: 14px; }
  .lang :global(svg) { color: var(--accent-ink); flex: none; }
</style>
