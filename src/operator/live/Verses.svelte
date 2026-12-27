<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, langName, link, partAfter, partFull, partName, titleOf } from '../store.svelte';
  import { isReference, noteAt, partIndex, songLanguages } from '../../shared/slides';
  import { sel, show } from './selection.svelte';
  import Check from '@lucide/svelte/icons/check';
  import Play from '@lucide/svelte/icons/play';
  import Comment from '@lucide/svelte/icons/message-square-text';
  import type { Song } from '../../shared/types';

  let { song, narrow = false, tiny = false }: { song: Song; narrow?: boolean; tiny?: boolean } = $props();
  let st = $derived(app.state!);
  let langs = $derived.by(() => {
    const all = songLanguages(song);
    const has = app.languages.filter((l) => all.includes(l));
    // A song without the event's language still MUST be readable here.
    return has.length ? has : all.slice(0, 1);
  });
  let sung = $derived(st.sung[song.id] ?? {});
  let at = $derived(sel.isLive ? st.live.slideIndex : -1);
  let next = $derived(sel.keys.findIndex((_, i) => i > at && !sel.skipped.has(i)));

  // Keeps the live verse and the one after it visible while stepping through the song.
  let list = $state<HTMLElement>();
  $effect(() => {
    if (at < 0 || !list) return;
    list.children[next < 0 ? at : next]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    list.children[at]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
</script>

<div class="verses" bind:this={list}>
  {#each sel.keys as k, i}
    {@const off = sel.skipped.has(i)}
    {@const note = noteAt(sel.notes, sel.keys, i)}
    {@const part = song.parts?.[partIndex(k)]}
    <div class="verse" class:off class:live={at === i}>
      <button class="plain text" aria-pressed={!off} title={off ? t('Bring this verse back') : t('Skip this verse')} onclick={() => link.send('toggleVerse', { songId: song.id, index: i })}>
        <span class="top">
          <span class="tick" class:off><Check size={13} strokeWidth={3} /></span>
          <strong>{partName(k)}</strong>
          <span class="note">{partAfter(sel.keys, i)}</span>
          {#if at === i}<span class="badge live">{t('On screen')}</span>{/if}
          {#if off}<span class="badge">{t('Skipped')}</span>{/if}
          {#if note?.text}<span class="badge info ellipsis">{note.text}</span>{/if}
          {#if part}<span class="badge">{part.number == null ? titleOf(part) : `${part.collectionKey} ${part.number}`}</span>{/if}
        </span>
        <span class="cols" class:stacked={tiny} style:--n={langs.length}>
          {#each langs as l, li}
            <span class:second={li > 0}>
              {#each song.lyrics[l]?.[k] ?? [] as line, n}
                <span class="line" class:ref={isReference(song.lyrics[l][k], n)}>{#if !li && note?.marks?.[n]}<b class="mark">{note.marks[n]}</b>{/if}{line}{#if !li && note?.comments?.[n]}<span class="cmt" title={note.comments[n]}><Comment size={14} /></span>{/if}</span>
              {:else}<span class="line note">{t('No text in this language')}</span>{/each}
            </span>
          {/each}
        </span>
      </button>
      <div class="side">
        <button class:icononly={tiny} aria-label={t('Show {part}', { part: partFull(sel.keys, i) })} onclick={() => show(i)}><Play size={15} />{#if !tiny} {t('Show')}{/if}</button>
        {#if langs.length > 1}
          <select class="small" class:bare={!sung[k]} class:set={!!sung[k]} value={sung[k] ?? ''} onchange={(e) => link.send('sungSet', { songId: song.id, key: k, lang: e.currentTarget.value })} title={t('Language the singers use for this verse')} aria-label={t('Language the singers use for this verse')}>
            <option value="">{sung['*'] ? langName(sung['*']) : t('As song')}</option>
            {#each langs as l}<option value={l}>{langName(l)}</option>{/each}
          </select>
        {/if}
      </div>
    </div>
  {/each}
</div>

<style>
  .verses { display: flex; flex-direction: column; gap: 10px; }
  .verse { display: flex; align-items: center; border: 1px solid var(--line); border-radius: var(--radius); scroll-margin: 12px; }
  .verse:hover { border-color: var(--line-strong); }
  .verse.live { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
  .verse.off { background: var(--panel-2); }
  .off .line { text-decoration: line-through; color: var(--muted); }
  .off .top strong { color: var(--text-2); }
  .text { flex: 1; min-width: 0; display: block; padding: 11px 4px 11px 15px; border-radius: var(--radius); font-weight: 400; }
  .text:hover, .text:active { background: none; }
  .top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 9px; margin-bottom: 4px; }
  .tick { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--ok); color: #fff; flex: none; }
  .tick.off { background: var(--line-strong); }
  .cols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 16px; }
  .cols.stacked { grid-template-columns: 1fr; gap: 6px; }
  .line { display: block; font-size: 15px; line-height: 1.42; }
  .second .line { color: var(--text-2); }
  .line.ref { font-size: 13px; color: var(--muted); }
  .mark { display: inline-block; font-size: 12px; line-height: 1.4; color: #fff; background: var(--accent-ink); border-radius: 4px; padding: 0 6px; margin-right: 7px; }
  .cmt { color: var(--accent-ink); margin-left: 6px; vertical-align: -2px; }
  .badge.info { max-width: 26ch; display: block; }
  .side { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 14px 10px 8px; flex: none; }
  .side select { max-width: 104px; }
  .icononly { width: 40px; min-height: 40px; padding: 0; }
</style>
