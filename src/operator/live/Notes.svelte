<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, link, partAfter, partFull, partName } from '../store.svelte';
  import { noteAt, songLanguages, timeSung } from '../../shared/slides';
  import { sel } from './selection.svelte';
  import Comment from '@lucide/svelte/icons/message-square';
  import CommentText from '@lucide/svelte/icons/message-square-text';
  import type { Song } from '../../shared/types';

  let { song, version, onclose }: { song: Song; version: string; onclose: () => void } = $props();
  let st = $derived(app.state!);
  let lang = $derived(songLanguages(song).includes(app.lang) ? app.lang : songLanguages(song)[0]);
  let marks = $derived(st.markPresets);
  let mark = $state(app.state!.markPresets[0] ?? '');
  let editMarks = $state(false);

  // "All refrains" without any note yet is only a wish, so it is kept here until something is written.
  let wantAll = $state<Record<string, boolean>>({});
  const repeats = (k: string) => sel.keys.filter((x) => x === k).length > 1;
  const split = (k: string) => Object.keys(sel.notes ?? {}).some((x) => x.startsWith(k + '#'));
  const isAll = (k: string) => !split(k) && (!!sel.notes?.[k] || !!wantAll[k]);
  const placeKey = (i: number) => `${sel.keys[i]}#${timeSung(sel.keys, i)}`;
  const keyFor = (i: number) => (repeats(sel.keys[i]) && !isAll(sel.keys[i]) ? placeKey(i) : sel.keys[i]);

  function setAll(i: number, all: boolean) {
    const k = sel.keys[i];
    if (all === isAll(k)) return;
    const here = JSON.stringify(noteAt(sel.notes, sel.keys, i) ?? null);
    const differ = sel.keys.some((x, j) => x === k && JSON.stringify(noteAt(sel.notes, sel.keys, j) ?? null) !== here);
    if (all && differ && !confirm(t('Use the note from {part} everywhere? The other notes of this part are replaced.', { part: partFull(sel.keys, i) }))) return;
    wantAll[k] = all;
    link.send('noteScope', { songId: song.id, key: k, all, keep: placeKey(i) });
  }
  function setNote(i: number, text: string) {
    if (text.trim() !== (noteAt(sel.notes, sel.keys, i)?.text ?? '')) link.send('noteSet', { songId: song.id, key: keyFor(i), text: text.trim() });
  }
  const setMark = (i: number, line: number, value: string) => link.send('lineMark', { songId: song.id, key: keyFor(i), line, mark: value });
  function click(i: number, line: number, now: string | undefined) {
    if (mark) setMark(i, line, now === mark ? '' : mark);
  }

  // window.prompt does not work in Electron, so own marks and comments are typed in place.
  let typing = $state<{ i: number; line: number; what: 'mark' | 'comment' } | null>(null);
  const isTyping = (i: number, line: number, what: string) => typing?.i === i && typing.line === line && typing.what === what;
  function finish(value: string) {
    const at = typing;
    typing = null;
    if (!at) return;
    if (at.what === 'mark') setMark(at.i, at.line, value.trim());
    else link.send('lineComment', { songId: song.id, key: keyFor(at.i), line: at.line, text: value });
  }
  const typeKeys = (e: KeyboardEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); }
    if (e.key === 'Escape') typing = null;
  };
</script>

<div class="row head">
  <div class="grow"><h2>{t('Notes for singers')}</h2><p class="fine">{version ? t('Saved with the version {name}', { name: version }) : t('Saved with this song. Own versions keep their own notes.')}</p></div>
  <button class="primary" onclick={onclose}>{t('Done')}</button>
</div>

<div class="marks">
  {#if editMarks}
    <!-- svelte-ignore a11y_autofocus -->
    <input class="grow" autofocus value={marks.join(', ')} aria-label={t('Marks, with commas between them')} onchange={(e) => link.send('markPresetsSet', { marks: e.currentTarget.value.split(',') })} />
    <button class="link" onclick={() => (editMarks = false)}>{t('Done')}</button>
  {:else}
    <span class="note">{t('Pick a mark, then click lines:')}</span>
    {#each marks as m}<button class="chip" class:picked={mark === m} aria-pressed={mark === m} onclick={() => (mark = m)}>{m}</button>{/each}
    <button class="link" onclick={() => (editMarks = true)}>{t('Edit marks')}</button>
  {/if}
</div>

{#each sel.keys as k, i}
  {@const note = noteAt(sel.notes, sel.keys, i)}
  <div class="verse" class:live={sel.isLive && st.live.slideIndex === i}>
    <div class="row top">
      <strong>{partName(k)}</strong><span class="note grow">{partAfter(sel.keys, i)}</span>
      {#if repeats(k)}
        {@const refrain = /^(\d+:)?c\d*$/.test(k)}
        <div class="seg" role="group" aria-label={t('Where this note is used')}>
          <button class:on={!isAll(k)} aria-pressed={!isAll(k)} onclick={() => setAll(i, false)}>{refrain ? t('This refrain only') : t('Only here')}</button>
          <button class:on={isAll(k)} aria-pressed={isAll(k)} onclick={() => setAll(i, true)}>{refrain ? t('All refrains') : t('Every time')}</button>
        </div>
      {/if}
    </div>
    <input class="text" placeholder={t('Note, e.g. slower, key change')} value={note?.text ?? ''} aria-label={t('Note for {part}', { part: partFull(sel.keys, i) })} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onchange={(e) => setNote(i, e.currentTarget.value)} />
    {#each song.lyrics[lang]?.[k] ?? [] as line, n}
      {@const m = note?.marks?.[n]}
      {@const c = note?.comments?.[n]}
      <div class="line">
        <span class="tag">
          {#if isTyping(i, n, 'mark')}
            <!-- svelte-ignore a11y_autofocus -->
            <input class="own" autofocus value={m ?? ''} aria-label={t('Own mark for this line')} onfocus={(e) => e.currentTarget.select()} onkeydown={typeKeys} onblur={(e) => finish(e.currentTarget.value)} />
          {:else}
            <button class="mark" class:empty={!m} title={t('Type your own mark')} aria-label={m ? t('Change the mark {mark}', { mark: m }) : t('Type your own mark')} onclick={() => (typing = { i, line: n, what: 'mark' })}>{m || '+'}</button>
          {/if}
        </span>
        <button class="plain words" title={mark ? t('Click to mark: {mark}', { mark }) : ''} onclick={() => click(i, n, m)}>{line}</button>
        <button class="icon cmt" class:set={!!c} title={c || t('Comment on this line')} aria-label={t('Comment on this line')} onclick={() => (typing = { i, line: n, what: 'comment' })}>{#if c}<CommentText size={16} />{:else}<Comment size={16} />{/if}</button>
      </div>
      {#if isTyping(i, n, 'comment')}
        <!-- svelte-ignore a11y_autofocus -->
        <textarea autofocus rows="2" placeholder={t('Comment, shown beside the line')} aria-label={t('Comment on this line')} value={c ?? ''} onkeydown={typeKeys} onblur={(e) => finish(e.currentTarget.value)}></textarea>
      {/if}
    {/each}
  </div>
{/each}

<style>
  .marks { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; background: var(--panel-2); border-radius: var(--radius); padding: 8px 12px; }
  .marks .note { margin-right: 2px; }
  .marks .link { margin-left: 6px; }
  .chip.picked { background: var(--accent-ink); border-color: var(--accent-ink); color: #fff; }
  .verse { border: 1px solid var(--line); border-radius: var(--radius); padding: 11px 15px; display: flex; flex-direction: column; gap: 2px; }
  .verse.live { border-color: var(--accent); background: var(--accent-soft); }
  .top { min-height: 34px; flex-wrap: wrap; }
  .text { margin: 4px 0 6px; }
  .line { display: flex; align-items: center; gap: 8px; min-height: 28px; border-radius: 6px; }
  .line:hover { background: var(--panel-2); }
  .live .line:hover { background: var(--accent-line); }
  .tag { width: 76px; display: flex; justify-content: flex-end; flex: none; }
  .mark { min-height: 22px; max-width: 76px; font-size: 12px; padding: 1px 7px; border-radius: 5px; border: none; background: var(--accent-ink); color: #fff; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mark:hover { background: var(--accent-dark); }
  .mark.empty { background: none; color: var(--muted); opacity: 0; }
  .line:hover .mark.empty, .mark.empty:focus-visible { opacity: 1; }
  .own { width: 76px; min-height: 24px; padding: 1px 6px; font-size: 12px; }
  .words { justify-content: flex-start; flex: 1; min-width: 0; font-size: 15px; line-height: 1.42; font-weight: 400; }
  .words:hover { background: none; }
  .cmt { min-height: 26px; opacity: 0; }
  .cmt.set { opacity: 1; color: var(--accent-ink); }
  .line:hover .cmt, .cmt:focus-visible { opacity: 1; }
  textarea { margin-left: 84px; font-size: 13px; }
</style>
