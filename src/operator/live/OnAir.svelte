<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, link, partFull, remembered, titleOf } from '../store.svelte';
  import { liveLayout, slideKeys } from '../../shared/slides';
  import Stage from '../../display/Stage.svelte';
  import Info from '../ui/Info.svelte';
  import Switch from '../ui/Switch.svelte';
  import Back from '@lucide/svelte/icons/step-back';
  import Fwd from '@lucide/svelte/icons/step-forward';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Sparkles from '@lucide/svelte/icons/sparkles';

  let { compact = false }: { compact?: boolean } = $props();
  let st = $derived(app.state!);
  const previewId = remembered('previewProfile');
  let preview = $derived(st.profiles.find((p) => p.id === previewId.value) ?? st.profiles[0]);
  let keys = $derived(slideKeys(st.liveSong));
  let skipped = $derived(st.liveSong ? (st.disabled[st.liveSong.id] ?? []) : []);
  let next = $derived(keys.findIndex((_, i) => i > st.live.slideIndex && !skipped.includes(i)));
  let on = $derived(!!st.liveSong && !st.live.blank);
  let look = $derived(st.layouts.find((l) => l.id === st.songLayouts[st.live.songId ?? '']));
  let nextLines = $derived(next >= 0 ? (st.liveSong!.lyrics[app.lang]?.[keys[next]] ?? Object.values(st.liveSong!.lyrics).find((l) => l[keys[next]])?.[keys[next]] ?? []) : []);
</script>

{#snippet state()}
  <span class="state" class:on><span class="dot" class:live={on}></span>{st.live.blank ? t('Blanked') : st.liveSong ? (compact ? t('On screen') : t('On screen now')) : t('Nothing on the screens')}</span>
{/snippet}
{#snippet picture()}
  <div class="preview" style:aspect-ratio="{preview.width} / {preview.height}">
    <Stage profile={preview} layout={liveLayout(st)} song={st.liveSong} slideIndex={st.live.slideIndex} blank={st.live.blank} disabled={skipped} notes={st.liveSong ? st.notes[st.liveSong.id] : undefined} checker />
  </div>
{/snippet}
{#snippet clear()}
  {#if st.liveSong}<button class="link" onclick={() => link.send('clear')}>{t('Clear')}</button>{/if}
{/snippet}

<section class="card onair" class:on class:compact aria-label={t('On the screens')}>
  {#if compact}
    <div class="row top">
      <div class="side">{@render picture()}</div>
      <div class="grow facts">
        <div class="row">{@render state()}<span class="grow"></span>{@render clear()}</div>
        {#if st.liveSong}
          <strong class="ellipsis">{titleOf(st.liveSong)}</strong>
          <span class="gold small ellipsis">{partFull(keys, st.live.slideIndex)}</span>
          <span class="note ellipsis">{next >= 0 ? t('Next: {part}', { part: partFull(keys, next) }) : t('Last verse of this song.')}</span>
        {/if}
      </div>
    </div>
  {:else}
    <div class="row">
      {@render state()}
      <span class="grow"></span>
      {@render clear()}
      <Info title="Clear" text="Takes the song off the screens. Blank only turns them black and keeps your place in the song." />
      <select class="bare small pick" value={preview.id} onchange={(e) => (previewId.value = e.currentTarget.value)} aria-label={t('Screen in the picture')}>
        {#each st.profiles as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </div>
    {@render picture()}
    {#if st.liveSong}
      <div class="row now"><span class="grow ellipsis">{titleOf(st.liveSong)}</span><span class="gold">{partFull(keys, st.live.slideIndex)}</span></div>
    {/if}
  {/if}

  <div class="transport">
    <button onclick={() => link.send('step', { delta: -1 })}><Back size={18} /> <span class="ellipsis">{t('Back')}</span></button>
    <button class="blank" class:set={st.live.blank} aria-pressed={st.live.blank} onclick={() => link.send('blank', {})}><EyeOff size={18} /> <span class="ellipsis">{t('Blank')}</span>{#if !compact}<kbd>B</kbd>{/if}</button>
    <button class="next" onclick={() => link.send('step', { delta: 1 })}><Fwd size={18} /> <span class="ellipsis">{t('Next')}</span></button>
  </div>

  <!-- Below the buttons, so it never moves Blank or Next when it appears. -->
  {#if look || st.layoutsOff}
    <div class="row look">
      <Sparkles size={16} />
      <span class="ellipsis">{t('LED look: {name}', { name: look?.name ?? t('Standard') })}</span>
      <Info title="LED look" text="Off: every song uses the standard look, until you switch this on again." />
      <span class="grow"></span>
      <kbd>L</kbd>
      <Switch label={t('LED looks')} checked={!st.layoutsOff} onchange={(v) => link.send('layoutsOff', { value: !v })} />
    </div>
  {/if}
</section>

{#if !compact}
  <section class="card pad upnext">
    <div class="row"><h3 class="grow">{t('Up next')}</h3>{#if next >= 0}<span class="gold small">{partFull(keys, next)}</span>{/if}</div>
    {#if next >= 0}<div class="lines">{#each nextLines as line}<div>{line}</div>{/each}</div>
    {:else}<p class="note">{st.liveSong ? t('Last verse of this song.') : t('Nothing on the screens yet.')}</p>{/if}
  </section>
{/if}

<style>
  .onair { padding: 14px; display: flex; flex-direction: column; gap: 12px; border: 2px solid transparent; }
  .onair.on { border-color: var(--live); }
  .state { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.02em; color: var(--text-2); white-space: nowrap; }
  .state.on { color: var(--live-ink); }
  .pick { max-width: 45%; }
  .preview { width: 100%; border-radius: var(--radius-s); overflow: hidden; background: #111; }
  .now { font-weight: 600; justify-content: space-between; }
  .now .gold { font-size: 13px; }
  .small { font-size: 13px; }
  /* Columns MUST shrink: translated labels are longer than the English ones. */
  .transport { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .transport button { min-height: 52px; font-size: 15px; padding: 6px 8px; border-radius: var(--radius); }
  .transport .next { background: var(--text); border-color: var(--text); color: #fff; }
  .transport .next:hover { background: #000; }
  .blank.set { background: var(--accent-ink); border-color: var(--accent-ink); color: #fff; }
  kbd { font: 600 13px/1 'Inter Variable', sans-serif; color: inherit; }
  .look { font-size: 13px; font-weight: 500; }
  .look :global(svg) { flex: none; color: var(--accent-ink); }
  .upnext { display: flex; flex-direction: column; gap: 8px; }
  .lines { line-height: 1.45; max-height: 7.3em; overflow: hidden; }

  .compact { padding: 10px; gap: 10px; }
  .compact .top { align-items: flex-start; gap: 14px; }
  .side { width: 200px; flex: none; }
  .facts { display: flex; flex-direction: column; gap: 3px; }
  .facts strong { font-size: 15px; }
  @media (max-width: 599px) { .side { width: 158px; } }
</style>
