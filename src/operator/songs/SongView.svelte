<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { addToEvent, app, deleteSong, eventName, getSong, isAnnouncement, isPoem, langName, link, partName, rootId, titleOf, toast, versionsOf } from '../store.svelte';
  import { isReference, songLanguages } from '../../shared/slides';
  import { diff } from './draft';
  import VersionDialog from './VersionDialog.svelte';
  import Medley from '../events/Medley.svelte';
  import Lock from '@lucide/svelte/icons/lock';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import type { Song } from '../../shared/types';

  let { id, onselect, onedit }: { id: string; onselect: (id: string) => void; onedit: (song: Song) => void } = $props();
  let song = $state.raw<Song | null>(null);
  let original = $state.raw<Song | null>(null);
  $effect(() => {
    void app.songs;
    const [a, b] = [id, rootId(id)];
    Promise.all([getSong(a), b === a ? null : getSong(b)]).then(([s, o]) => {
      if (a !== id) return;
      song = s.id ? s : null;
      original = o;
    });
  });

  let root = $derived(rootId(id));
  let versions = $derived(versionsOf(root));
  let locked = $derived(song?.source === 'songtreasures');
  let name = $derived(original ? song?.versionName || t('Own version') : t('Original'));
  let dialog = $state<'make' | 'link' | ''>('');
  let medley = $state(false);

  // Shown language: the event's, or what the song has.
  let picked = $state('');
  let langs = $derived(song ? songLanguages(song) : []);
  let lang = $derived(langs.includes(picked) ? picked : langs.includes(app.lang) ? app.lang : langs[0]);

  let order = $derived(song ? (original ? diff(original.order, song.order, false) : song.order.map((value) => ({ type: 'same' as const, value }))) : []);
  let parts = $derived.by(() => {
    if (!song || song.medley) return [];
    return [...new Set(song.order)].map((k) => {
      const lines = song!.lyrics[lang]?.[k] ?? [];
      const before = original?.lyrics[lang]?.[k];
      return { k, lines, rows: before ? diff(before, lines) : lines.map((value) => ({ type: (original ? 'added' : 'same') as 'added' | 'same', value })) };
    });
  });
  // Every language counts, not only the one on the page.
  let changes = $derived.by(() => {
    if (!song || !original) return 0;
    let n = order.filter((c) => c.type !== 'same').length;
    for (const l of new Set([...langs, ...Object.keys(original.lyrics)]))
      for (const k of new Set([...song.order, ...original.order])) n += diff(original.lyrics[l]?.[k] ?? [], song.lyrics[l]?.[k] ?? []).filter((c) => c.type !== 'same').length;
    return n;
  });
  const usedIn = (x: string) => app.state!.events.filter((e) => e.ids.includes(x)).map(eventName);

  let inEvent = $derived(!!app.event?.ids.some((x) => rootId(x) === root));
  function add() {
    if (!app.event) return toast(t('No event is open'), t('Open or make one in Events first.'), true);
    addToEvent(app.event, id);
    toast(t('Added to {name}', { name: eventName(app.event) }));
  }
  async function remove() {
    const text = original
      ? t('Delete the version “{name}”? Events that use it go back to the original.', { name })
      : t('Delete “{name}”? It is also taken out of every event.', { name: titleOf(song) });
    if (!confirm(text)) return;
    await deleteSong(id);
    onselect(original ? root : '');
  }
</script>

{#if song}
  <div class="view">
    <div class="row head">
      {#if song.number != null}<span class="big num">{song.number}</span>{/if}
      <div class="grow"><h1>{titleOf(song)}</h1><p class="note">{[song.medley ? t('Medley · {n} songs', { n: song.medley.length }) : isPoem(song) ? t('Poem or reading') : isAnnouncement(song) ? t('Announcement') : song.collection || t('Own song'), song.key && t('key {key}', { key: song.key }), song.author, langs.map(langName).join(', ')].filter(Boolean).join(' · ')}</p></div>
      <button disabled={inEvent} onclick={add}>{inEvent ? t('In the event') : t('Add to event')}</button>
    </div>

    {#if !song.medley}
      <div class="cards">
        {#if locked || versions.length || original}
          <button class="plain vcard" class:on={id === root} aria-pressed={id === root} onclick={() => onselect(root)}><Lock size={17} /><span><strong>{t('Original')}</strong><span class="fine">{t('Used unless you pick a version.')}</span></span></button>
        {/if}
        {#each versions as v (v.id)}
          {@const used = usedIn(v.id)}
          <button class="plain vcard" class:on={id === v.id} aria-pressed={id === v.id} onclick={() => onselect(v.id)}><Pencil size={17} /><span><strong>{v.versionName || t('Own version')}</strong><span class="fine">{used.length ? t('Used in {names}', { names: used.join(', ') }) : t('Not used in any event')}</span></span></button>
        {/each}
        <button class="plain vcard new" onclick={() => (dialog = 'make')}><Plus size={17} /><strong>{t('Make your own version')}</strong></button>
      </div>
    {/if}

    <div class="row bar">
      <h2>{name}</h2>
      {#if original}<span class="note">{t('{n} changes from the original', { n: changes })}</span>{/if}
      <span class="grow"></span>
      {#if song.medley}
        <button class="danger" onclick={remove}>{t('Delete')}</button><button class="primary" onclick={() => (medley = true)}>{t('Edit medley')}</button>
      {:else if locked}<span class="note">{t('The text is locked. Updates from SongTreasures keep it correct.')}</span>
      {:else}
        {#if original}<button class="link" onclick={() => link.send('songLink', { songId: id, versionOf: null })}>{t('Make it a song of its own')}</button>
        {:else if !versions.length}<button class="link" onclick={() => (dialog = 'link')}>{t('Make it a version of…')}</button>{/if}
        <button class="danger" onclick={remove}>{t('Delete')}</button>
        <button class="primary" onclick={() => onedit(song!)}>{original ? t('Edit this version') : t('Edit')}</button>
      {/if}
    </div>

    {#if song.medley}
      <ol class="medley">{#each song.parts ?? [] as p}<li>{p ? titleOf(p) : t('A song that is no longer in the library')}{#if p?.number != null}{' '}<span class="note">{p.collectionKey} {p.number}</span>{/if}</li>{/each}</ol>
    {:else}
      <div class="order">
        <span class="note">{t('Order')}</span>
        {#each order as c}<span class="badge" class:own={c.type === 'added'} class:gone={c.type === 'gone'}>{partName(c.value)}{c.type === 'added' ? `, ${t('added')}` : c.type === 'gone' ? `, ${t('removed')}` : ''}</span>{/each}
        <span class="grow"></span>
        {#if langs.length > 1}<div class="seg">{#each langs as l}<button class:on={l === lang} aria-pressed={l === lang} onclick={() => (picked = l)}>{langName(l)}</button>{/each}</div>{/if}
      </div>
      {#each parts as p (p.k)}
        <div class="part">
          <strong>{partName(p.k)}</strong>
          <div>
            {#each p.rows as r, i}
              {#if r.type === 'same'}<div class:ref={isReference(p.lines, i)}>{r.value}</div>
              {:else if r.type === 'gone'}<div class="chg fine">{t('Left out:')} {r.value}</div>
              {:else}<div class="chg"><strong>{r.value}</strong>{#if r.type === 'changed'}<span class="fine">{t('Original:')} {r.from}</span>{/if}</div>{/if}
            {:else}<span class="note">{t('No text in this language')}</span>{/each}
          </div>
        </div>
      {/each}
    {/if}
  </div>
{/if}

{#if dialog}<VersionDialog mode={dialog} id={dialog === 'link' ? id : root} onclose={() => (dialog = '')} onmade={(made, song) => { onselect(made); if (song) onedit(song); }} />{/if}
{#if medley}<Medley {id} onclose={() => (medley = false)} onsave={() => {}} />{/if}

<style>
  .view { padding: 20px 24px; display: flex; flex-direction: column; gap: 16px; }
  .head { gap: 16px; }
  .big { font-size: 36px; line-height: 1; font-weight: 700; color: var(--text-2); letter-spacing: -0.02em; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
  .vcard { display: flex; align-items: center; justify-content: flex-start; gap: 12px; border: 1px solid var(--line-strong); border-radius: var(--radius); padding: 12px 15px; min-height: 64px; }
  .vcard > span { display: flex; flex-direction: column; min-width: 0; }
  .vcard :global(svg) { flex: none; color: var(--text-2); }
  .vcard.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
  .new { border-style: dashed; border-color: var(--accent); color: var(--accent-ink); }
  .new :global(svg) { color: var(--accent-ink); }
  .bar { gap: 10px 12px; flex-wrap: wrap; }
  .order { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; background: var(--panel-2); border-radius: var(--radius); padding: 9px 14px; min-height: 46px; }
  .order .badge { background: var(--panel); border-color: var(--line-strong); }
  .order .badge.own { background: var(--accent-soft); border-color: var(--accent); }
  .badge.gone { text-decoration: line-through; color: var(--muted); }
  .part { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 12px; font-size: 15px; line-height: 1.5; }
  .part > strong { font-size: 13px; color: var(--text-2); font-weight: 600; padding-top: 2px; }
  .chg { background: var(--accent-soft); border-radius: 5px; margin: 1px -8px; padding: 2px 8px; }
  .chg strong { display: block; font-weight: 600; }
  .ref { font-size: 13px; color: var(--muted); }
  .medley { margin: 0; padding-left: 22px; line-height: 2; font-weight: 600; }
  @media (max-width: 879px) { .view { padding: 16px; } }
</style>
