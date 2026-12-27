<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { addToEvent, app, langName, link, rootId, titleOf, toast, updateEvent, versionsOf } from '../store.svelte';
  import { songLanguages, verseCount } from '../../shared/slides';
  import { openSong, sel, show } from './selection.svelte';
  import Info from '../ui/Info.svelte';
  import Verses from './Verses.svelte';
  import Notes from './Notes.svelte';
  import Up from '@lucide/svelte/icons/chevron-up';
  import Down from '@lucide/svelte/icons/chevron-down';

  let { narrow = false, tiny = false }: { narrow?: boolean; tiny?: boolean } = $props();
  let st = $derived(app.state!);
  let song = $derived(sel.song);
  let root = $derived(song ? rootId(song.id) : '');
  let versions = $derived(root ? versionsOf(root) : []);
  let version = $derived(song && song.id !== root ? song.versionName || t('Own version') : '');
  let many = $derived(app.languages.length > 1);
  let sungLangs = $derived(app.languages.filter((l) => song && songLanguages(song).includes(l)));
  let inEvent = $derived(!!song && !!app.event?.ids.includes(song.id));
  let notesOpen = $state(false);
  // Notes belong to one song, so another song starts with its verses.
  let last = '';
  $effect(() => {
    if (song && song.id !== last) {
      if (last) notesOpen = false;
      last = song.id;
    }
  });

  let facts = $derived.by(() => {
    if (!song) return '';
    if (song.medley) return t('Medley · {n} songs', { n: song.medley.length });
    const n = verseCount(song);
    return [
      song.collection || t('Own song'),
      !narrow && song.source && !versions.length && t('Original text'),
      !tiny && n && t('{n} verses', { n }),
      !tiny && song.key && t('key {key}', { key: song.key }),
      !narrow && song.author,
    ].filter(Boolean).join(' · ');
  });

  /** In an event the choice is remembered there. The original stays the default everywhere else. */
  function useVersion(id: string) {
    const ev = app.event;
    if (ev && inEvent) updateEvent(ev.id, { ids: ev.ids.map((x) => (x === song!.id ? id : x)) });
    openSong(id, true);
  }
  function neighbour(d: number) {
    const list = app.roots.filter((s) => s.collectionKey === song!.collectionKey && !s.medley);
    const next = list[list.findIndex((s) => s.id === root) + d];
    if (next) openSong(next.id);
  }
  function add() {
    if (!song) return;
    if (!app.event) return toast(t('No event is open'), t('Open or make one in Events first.'), true);
    addToEvent(app.event, song.id);
  }
  let allOn = $derived(!sel.skipped.size);
</script>

{#if song}
  <section class="card head" class:narrow>
    <div class="row main">
      {#if song.number != null}<span class="big num">{song.number}</span>{/if}
      {#if !tiny && song.number != null}
        <div class="arrows">
          <button class="icon" title={t('Previous song in the songbook ( [ )')} aria-label={t('Previous song in the songbook')} onclick={() => neighbour(-1)}><Up size={18} /></button>
          <button class="icon" title={t('Next song in the songbook ( ] )')} aria-label={t('Next song in the songbook')} onclick={() => neighbour(1)}><Down size={18} /></button>
        </div>
      {/if}
      <div class="grow name">
        <h1 class:clamp={narrow}>{titleOf(song)}</h1>
        <p class="note" class:ellipsis={narrow}>{facts}</p>
      </div>
      <button class="primary show" title="Enter" onclick={() => show(0)}>{sel.isLive ? t('Start again') : t('Show')}</button>
    </div>
    <!-- Only the number, the title and one button share the first line, so a long title keeps its room. -->
    {#if versions.length || (many && sungLangs.length > 1) || st.layouts.length || (app.event && !inEvent)}
      <div class="row extra">
        {#if versions.length}
          <label class="row"><span class="note">{t('Version')}</span>
            <select class="small" class:set={!!version} value={song.id} onchange={(e) => useVersion(e.currentTarget.value)}>
              <option value={root}>{t('Original')}</option>
              {#each versions as v (v.id)}<option value={v.id}>{v.versionName || t('Own version')}</option>{/each}
            </select>
          </label>
        {/if}
        {#if many && sungLangs.length > 1}
          <span class="row">
            <span class="note">{t('Singers sing in')}</span>
            <Info title="Singers sing in" text="Screens that show one language switch to this one. Screens that show two languages keep both. You can pick another language for one verse." />
            <select class="small" class:set={!!st.sung[song.id]?.['*']} value={st.sung[song.id]?.['*'] ?? ''} onchange={(e) => link.send('sungSet', { songId: song!.id, key: '*', lang: e.currentTarget.value })} aria-label={t('Singers sing in')}>
              <option value="">{t('As each screen')}</option>
              {#each sungLangs as l}<option value={l}>{langName(l)}</option>{/each}
            </select>
          </span>
        {/if}
        {#if st.layouts.length}
          <label class="row"><span class="note">{t('LED look')}</span>
            <select class="small" class:set={!!st.songLayouts[song.id]} value={st.songLayouts[song.id] ?? ''} onchange={(e) => link.send('songLayoutSet', { songId: song!.id, layoutId: e.currentTarget.value })}>
              <option value="">{t('Standard')}</option>
              {#each st.layouts as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
            </select>
          </label>
        {/if}
        {#if app.event && !inEvent}<button class="link add" onclick={add}>+ {t('Add to event')}</button>{/if}
      </div>
    {/if}
  </section>

  <section class="card body" class:narrow>
    {#if notesOpen}
      <Notes {song} {version} onclose={() => (notesOpen = false)} />
    {:else}
      <div class="row bar">
        <span class="note grow" title={t('Click a verse to skip it, click again to bring it back')}>{t('Click a verse to skip it')}</span>
        <button class="link" onclick={() => link.send('setAllVerses', { songId: song!.id, enabled: !allOn })} title={allOn ? t('Skip every verse but the first') : t('Bring every verse back')}>{allOn ? t('All enabled') : t('Enable all')}</button>
        {#if !narrow}<button onclick={() => (notesOpen = true)}>{t('Notes for singers')}</button>
        {:else}<button class="link" onclick={() => (notesOpen = true)}>{t('Notes')}</button>{/if}
      </div>
      <Verses {song} {narrow} {tiny} />
    {/if}
  </section>
{:else}
  <section class="card pad welcome">
    <h1>{t('Ready for the meeting')}</h1>
    <p class="note">{t('Type a song number and press Enter, or pick a song from the event. The arrow keys move between verses, B blanks the screens.')}</p>
  </section>
{/if}

<style>
  .head { padding: 14px 20px; display: flex; flex-direction: column; gap: 12px; }
  .main { gap: 14px; }
  .big { font-size: 36px; line-height: 1; font-weight: 700; letter-spacing: -0.02em; color: var(--text-2); }
  .arrows { display: flex; flex-direction: column; }
  .arrows .icon { min-height: 22px; height: 22px; width: 26px; }
  .name h1 { text-wrap: balance; }
  .clamp { font-size: 16px; }
  .show { flex: none; }
  .extra { flex-wrap: wrap; gap: 6px 18px; }
  .add { margin-left: auto; }
  .extra select { max-width: 170px; }
  .body { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .bar { gap: 14px; min-height: 36px; }
  .narrow { padding: 12px; }
  .head.narrow { gap: 8px; }
  .narrow .main { gap: 10px; }
  .narrow .big { font-size: 26px; }
  .narrow .bar { min-height: 24px; }
  .welcome { padding: 32px; display: flex; flex-direction: column; gap: 8px; }
  .welcome p { max-width: 56ch; }
</style>
