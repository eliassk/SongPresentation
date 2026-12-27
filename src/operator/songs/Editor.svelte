<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { addToEvent, app, eventName, guard, isAnnouncement, isPoem, langName, link, partName, rootId, saveSong, toast } from '../store.svelte';
  import { fitOrder, fromMarkers, moveLabels, readParts, toText, withRefrain } from './draft';
  import { songLanguages } from '../../shared/slides';
  import Switch from '../ui/Switch.svelte';
  import Menu from '../ui/Menu.svelte';
  import { moved, sorter } from '../ui/sorter.svelte';
  import Back from '@lucide/svelte/icons/arrow-left';
  import Up from '@lucide/svelte/icons/arrow-up';
  import Down from '@lucide/svelte/icons/arrow-down';
  import Grip from '@lucide/svelte/icons/grip-vertical';
  import X from '@lucide/svelte/icons/x';
  import type { Song, SongHeader } from '../../shared/types';

  type Kind = 'song' | 'poem' | 'announcement';
  let { song = null, kind: startKind = 'song', addTo = '', onclose, onsaved }: {
    song?: Song | null;
    kind?: Kind;
    /** Event the new item goes into. */
    addTo?: string;
    onclose: () => void;
    onsaved: (song: Song, added: boolean) => void;
  } = $props();

  // The page is opened anew for every song, so the first values are the right ones.
  const st = app.state!;
  const old = untrack(() => song);
  const isNew = !old;
  const mainLang = st.languages[0].code;
  let kind = $state<Kind>(old ? (isPoem(old) ? 'poem' : isAnnouncement(old) ? 'announcement' : 'song') : untrack(() => startKind));
  const target = st.events.find((e) => e.id === untrack(() => addTo)) ?? app.event;

  // Languages with a text of their own. The first one names the song.
  let langs = $state(old ? order(songLanguages(old)) : [mainLang]);
  function order(codes: string[]) {
    const known = st.languages.map((l) => l.code);
    return codes.sort((a, b) => (known.indexOf(a) + 1 || 99) - (known.indexOf(b) + 1 || 99));
  }
  let more = $derived(st.languages.filter((l) => !langs.includes(l.code)));

  const loaded = old ? toText(old, untrack(() => langs)) : null;
  let texts = $state<Record<string, string>>(loaded?.texts ?? { [mainLang]: '' });
  let labels = $state<(string | undefined)[]>(loaded?.labels ?? []);
  let title = $state<Record<string, string>>({ ...(old?.title ?? {}) });
  let manual = $state<string[] | null>(old ? [...old.order] : null);
  let repeat = $state<boolean | null>(null);

  // A new poem keeps the look and place of the last one, so a whole evening goes in fast.
  let lastPoem: { layout?: string; collection?: string; collectionKey?: string } = {};
  try {
    lastPoem = JSON.parse(localStorage.getItem('lastPoem') ?? '{}');
  } catch {}
  let meta = $state({
    number: old?.number?.toString() ?? '',
    collection: old?.collection ?? '',
    collectionKey: old?.collectionKey ?? '',
    author: old?.author ?? '',
    year: old?.year?.toString() ?? '',
    composer: old?.composer ?? '',
    copyright: old?.copyright ?? '',
    key: old?.key ?? '',
    header: (old?.header ?? 'full') as SongHeader,
    versionName: old?.versionName ?? '',
    layout: old ? (st.songLayouts[old.id] ?? '') : '',
    reader: old ? (st.notes[old.id]?.[old.order[0]]?.text ?? '') : '',
  });
  function setKind(k: Kind) {
    kind = k;
    const look = st.layouts.find((l) => l.id === lastPoem.layout) ?? st.layouts[0];
    meta.layout = k === 'poem' ? (look?.id ?? '') : '';
    meta.collection = k === 'poem' ? (lastPoem.collection ?? '') : '';
    meta.collectionKey = k === 'poem' ? (lastPoem.collectionKey ?? '') : '';
  }
  if (isNew) setKind(untrack(() => kind));

  // Numbers and "Ref." typed in front of a new song are read as labels, not as text.
  let tidy = $derived(isNew && kind === 'song');
  let read = $derived(readParts(texts, langs, labels, tidy));
  let keys = $derived(read.parts.map((p) => p.key));
  let byKey = $derived(new Map(read.parts.map((p) => [p.key, p])));
  let canRepeat = $derived(kind === 'song' && keys.includes('c') && keys.some((k) => /^\d+$/.test(k)));
  let repeated = $derived(withRefrain(keys));
  let ownOrder = $derived(manual ? fitOrder(manual, keys) : read.order);
  let repeatOn = $derived(canRepeat && (repeat ?? (isNew && !manual ? read.order.length === keys.length : ownOrder.join() === repeated.join())));
  let screens = $derived(repeatOn ? repeated : ownOrder);

  function typed(lang: string, value: string) {
    if (lang === langs[0]) labels = moveLabels(texts[lang] ?? '', value, labels);
    texts[lang] = value;
  }
  function pasted(lang: string) {
    const old = fromMarkers(texts[lang] ?? '');
    if (!old) return;
    texts[lang] = old.text;
    if (lang !== langs[0]) return;
    labels = old.labels;
    manual = old.order;
    repeat = null;
  }
  function setLabel(key: string, to: string) {
    if (!byKey.has(key) || key === to) return;
    // Every part keeps the name it shows now. Only the two that trade places change.
    const next = [...labels];
    for (const { key: k, at } of read.parts) next[at] = k === key ? to : k === to ? key : isNew && /^\d+$/.test(k) && !labels.includes(k) ? undefined : k;
    labels = next;
    manual = manual?.map((k) => (k === key ? to : k === to ? key : k)) ?? null;
  }
  let choices = $derived.by(() => {
    const verses = keys.filter((k) => /^\d+$/.test(k)).length + 1;
    const numbers = [...Array(Math.max(verses, ...keys.filter((k) => /^\d+$/.test(k)).map(Number))).keys()].map((i) => String(i + 1));
    return [...new Set([...numbers, 'c', 'c2', 'b', ...keys])];
  });

  function setOrder(next: string[]) {
    manual = next;
    repeat = false;
  }
  const move = (from: number, to: number) => setOrder(moved(screens, from, to));
  const rows = sorter(move);

  // The folder new items go into. Songbooks from SongTreasures are not offered: they belong to the originals.
  let folders = $derived([...new Map(app.songs.filter((s) => !s.source && !s.versionOf && !s.medley && s.collection).map((s) => [s.collection, s.collectionKey]))]);

  let version = $derived(!!old && rootId(old.id) !== old.id);
  // Without any title the first line names the song, in every language with a text.
  let firstLines = $derived<Record<string, string>>(
    langs.some((l) => title[l]?.trim()) ? {} : Object.fromEntries(langs.map((l) => [l, (read.parts.find((p) => p.text[l])?.text[l][0] ?? '').replace(/[\s,.;:\u2013-]+$/, '')])),
  );
  let ready = $derived(!!read.parts.length);
  const snapshot = () => JSON.stringify([texts, labels, title, manual, repeat, meta, langs]);
  // svelte-ignore state_referenced_locally
  const clean = snapshot();
  let saved = false;
  const canLeave = () => saved || snapshot() === clean || confirm(t('Leave without saving? The changes are lost.'));
  guard.leave = canLeave;
  function leave() {
    if (!canLeave()) return;
    saved = true;
    onclose();
  }
  onDestroy(() => {
    if (guard.leave === canLeave) guard.leave = null;
  });

  let busy = $state(false);
  async function save(add: boolean) {
    if (!ready || busy) return;
    busy = true;
    const lyrics: Song['lyrics'] = {};
    for (const p of read.parts) for (const l of Object.keys(p.text)) (lyrics[l] ??= {})[p.key] = p.text[l];
    const plain = kind === 'song' ? {} : { number: null, header: (kind === 'poem' ? 'title' : 'none') as SongHeader };
    try {
      const { layout, reader, versionName, ...m } = $state.snapshot(meta);
      // Fields the editor does not show MUST survive a save.
      const s = await saveSong({
        ...(old ?? {}),
        ...m,
        id: old?.id ?? '',
        number: m.number.trim() ? Number(m.number) : null,
        year: m.year.trim() ? Number(m.year) : null,
        collectionKey: m.collectionKey || m.collection,
        ...plain,
        ...(version ? { versionName: versionName.trim() } : {}),
        // A title MAY exist in a language without a text. It is not shown here, so it stays.
        title: Object.fromEntries(Object.entries({ ...old?.title, ...Object.fromEntries(langs.map((l) => [l, (title[l] ?? '').trim() || firstLines[l]])) }).filter(([, v]) => v)),
        order: $state.snapshot(screens),
        lyrics,
      } as Song);
      if (layout !== (st.songLayouts[s.id] ?? '')) link.send('songLayoutSet', { songId: s.id, layoutId: layout });
      const first = screens[0];
      if (kind === 'poem' && reader.trim() !== (app.state!.notes[s.id]?.[first]?.text ?? '')) link.send('noteSet', { songId: s.id, key: first, text: reader.trim() });
      if (kind === 'poem') localStorage.setItem('lastPoem', JSON.stringify({ layout, collection: m.collection, collectionKey: m.collectionKey }));
      if (add && target) addToEvent(app.state!.events.find((e) => e.id === target.id) ?? target, s.id);
      saved = true;
      toast(t('Saved.'), add && target ? t('Added to {name}', { name: eventName(target) }) : undefined);
      onsaved(s, add);
    } catch (e) {
      toast(t('Not saved'), t((e as Error).message), true);
    } finally {
      busy = false;
    }
  }
  function addLanguage(code: string) {
    langs = [...langs, code];
    texts[code] = '';
  }
</script>

<div class="editor">
  <div class="row head">
    <button class="icon" title={t('Back')} aria-label={t('Back')} onclick={leave}><Back size={18} /></button>
    <h1>{isNew ? t('Add new') : version ? t('Edit this version') : t('Edit')}</h1>
    {#if isNew}
      <div class="seg" role="group" aria-label={t('What to add')}>
        {#each [['song', 'Song'], ['poem', 'Poem or reading'], ['announcement', 'Announcement']] as const as [k, name]}
          <button class:on={kind === k} aria-pressed={kind === k} onclick={() => setKind(k)}>{t(name)}</button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="cols">
    <section class="card pad stack">
      <h2>{isNew ? t('1. Paste the text') : t('1. Text')}</h2>
      {#if version}<label class="field">{t('Name of the version')}<input bind:value={meta.versionName} /></label>{/if}
      {#each langs as l, i (l)}
        <div class="stack lang" class:next={i > 0}>
          {#if langs.length > 1}<h3>{langName(l)}</h3>{/if}
          <label class="field">{kind === 'announcement' ? t('Name, only you see it') : t('Title')}<input value={title[l] ?? ''} placeholder={firstLines[l] || t('Empty: the first line is used')} oninput={(e) => (title[l] = e.currentTarget.value)} /></label>
          <label class="field">
            <span class="row"><span class="grow">{t('Text')}</span></span>
            <textarea rows={langs.length > 1 ? 12 : 16} value={texts[l] ?? ''} oninput={(e) => typed(l, e.currentTarget.value)} onchange={() => pasted(l)}></textarea>
          </label>
        </div>
      {/each}
      <p class="fine">{kind === 'song' ? t('Leave an empty line between verses. That is the only rule.') : t('An empty line starts a new screen.')}{#if langs.length > 1}{' '}{t('Keep the verses in the same order in every language. A single - means: no text in this language.')}{/if}</p>
      {#if more.length}<div class="row wrap">{#each more as l (l.code)}<button class="link" onclick={() => addLanguage(l.code)}>+ {t('Add text in {language}', { language: l.name })}</button>{/each}</div>{/if}
      {#if kind === 'poem'}<label class="field">{t('Who reads it')}<input bind:value={meta.reader} placeholder={t('Name shown above the text')} /></label>{/if}

      <details>
        <summary><strong>{t('More details')}</strong> <span class="fine">{kind === 'song' ? t('Number, author, composer, key, copyright. All optional.') : t('LED look, author, copyright. All optional.')}</span></summary>
        <div class="grid">
          {#if kind === 'song'}
            <label class="field">{t('Number')}<input inputmode="numeric" value={meta.number} oninput={(e) => (meta.number = e.currentTarget.value.replace(/\D/g, ''))} /></label>
            <label class="field">{t('Key')}<input bind:value={meta.key} /></label>
          {/if}
          <label class="field">{t('Songbook or folder')}<input bind:value={meta.collection} /></label>
          <label class="field">{t('Short name')}<input bind:value={meta.collectionKey} placeholder="DP" /></label>
          <label class="field">{t('Author')}<input bind:value={meta.author} /></label>
          <label class="field">{t('Year')}<input inputmode="numeric" value={meta.year} oninput={(e) => (meta.year = e.currentTarget.value.replace(/\D/g, ''))} /></label>
          {#if kind === 'song'}<label class="field">{t('Composer')}<input bind:value={meta.composer} /></label>{/if}
          <label class="field">{t('Copyright')}<input bind:value={meta.copyright} /></label>
          {#if kind === 'song'}
            <label class="field">{t('Above the text')}
              <select bind:value={meta.header}><option value="full">{t('Number, title and authors')}</option><option value="title">{t('Title only')}</option><option value="none">{t('Nothing')}</option></select>
            </label>
          {/if}
          {#if st.layouts.length}
            <label class="field">{t('LED look')}
              <select bind:value={meta.layout}><option value="">{t('Standard')}</option>{#each st.layouts as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
            </label>
          {/if}
        </div>
      </details>
    </section>

    <section class="card pad stack">
      <div><h2>{t('2. Check the screens')}</h2><p class="note">{kind === 'song' ? t('Each box is one screen. Change a label if it is wrong.') : t('Each box is one screen.')}</p></div>
      <ol use:rows.list>
        {#each screens as k, i}
          {@const first = screens.indexOf(k)}
          {@const p = byKey.get(k)}
          <li class:again={first < i}>
            <button class="icon grip" title={t('Drag to move')} aria-label={t('Move {name}. Use the up and down arrow keys.', { name: partName(k) })}><Grip size={17} /></button>
            <span class="n num">{rows.slot(i) + 1}</span>
            {#if kind === 'song'}
              {#if first === i}
                <select class="small" value={k} aria-label={t('Label of screen {n}', { n: i + 1 })} onchange={(e) => setLabel(k, e.currentTarget.value)}>{#each choices as c}<option value={c}>{partName(c)}</option>{/each}</select>
              {:else}<span class="lbl">{partName(k)}</span>{/if}
            {/if}
            <span class="grow words">
              {#if first < i}<span class="note">{t('Repeats screen {n}', { n: first + 1 })}</span>
              {:else}{#each Object.values(p?.text ?? {})[0] ?? [] as line}<span class="ellipsis">{line}</span>{/each}{/if}
            </span>
            <span class="acts">
              <button class="icon" disabled={!i} title={t('Move up')} aria-label={t('Move up')} onclick={() => move(i, i - 1)}><Up size={15} /></button>
              <button class="icon" disabled={i === screens.length - 1} title={t('Move down')} aria-label={t('Move down')} onclick={() => move(i, i + 1)}><Down size={15} /></button>
              <button class="icon" class:hide={screens.filter((x) => x === k).length < 2} title={t('Remove this repeat')} aria-label={t('Remove this repeat')} onclick={() => setOrder(screens.filter((_, j) => j !== i))}><X size={15} /></button>
            </span>
          </li>
        {:else}<li class="note empty">{t('The screens appear here as you type.')}</li>{/each}
      </ol>
      {#if canRepeat}
        <div class="row repeat"><strong class="grow">{t('Repeat the refrain after every verse')}</strong><Switch label={t('Repeat the refrain after every verse')} checked={repeatOn} onchange={(on) => { repeat = on; if (!on) manual = keys; }} /></div>
      {/if}
      {#if keys.length > 1}
        <Menu cls="link" label={t('Show a part again')}>{#each keys as k}<button class="item close" onclick={() => setOrder([...screens, k])}>{partName(k)}</button>{/each}</Menu>
      {/if}
    </section>
  </div>

  <div class="row foot">
    {#if !version}
      <label class="row"><span class="note">{t('Saved in')}</span>
        <select value={meta.collection} onchange={(e) => { meta.collection = e.currentTarget.value; meta.collectionKey = folders.find(([n]) => n === meta.collection)?.[1] ?? ''; }}>
          <option value="">{t('Own songs')}</option>
          {#each folders as [name] (name)}<option value={name}>{name}</option>{/each}
          {#if meta.collection && !folders.some(([n]) => n === meta.collection)}<option value={meta.collection}>{meta.collection}</option>{/if}
        </select>
      </label>
    {/if}
    <span class="grow"></span>
    {#if isNew && target}
      <button disabled={!ready || busy} onclick={() => save(false)}>{t('Save')}</button>
      <button class="primary" disabled={!ready || busy} title={eventName(target)} onclick={() => save(true)}>{t('Save and add to event')}</button>
    {:else}<button class="primary" disabled={!ready || busy} onclick={() => save(false)}>{t('Save')}</button>{/if}
  </div>
</div>

<style>
  .editor { height: 100%; display: flex; flex-direction: column; gap: 12px; padding: 12px 16px; }
  .head { gap: 10px; }
  .head .seg { margin-left: 8px; background: var(--track); }
  .cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 4fr); gap: 16px; }
  .cols > section { overflow: auto; }
  .next { border-top: 1px solid var(--line); padding-top: 14px; }
  .wrap { flex-wrap: wrap; gap: 4px 18px; }
  textarea { width: 100%; }
  details { background: var(--panel-2); border-radius: var(--radius); padding: 11px 14px; }
  summary { cursor: pointer; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; padding: 14px 0 4px; }
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { display: flex; align-items: center; gap: 12px; border: 1px solid var(--line); border-radius: var(--radius); padding: 9px 8px 9px 6px; background: var(--panel); min-height: 48px; }
  li.again { background: var(--panel-2); }
  li.empty { padding: 20px; }
  .n { font-size: 13px; font-weight: 600; color: var(--text-2); min-width: 16px; }
  .lbl { width: 122px; font-weight: 600; font-size: 13px; flex: none; }
  li select { width: 122px; flex: none; }
  .words { display: flex; flex-direction: column; }
  .acts { display: flex; flex: none; }
  .acts .icon { width: 27px; min-height: 28px; }
  .hide { visibility: hidden; }
  .repeat { background: var(--accent-soft); border-radius: var(--radius); padding: 12px 14px; }
  .cols :global(button.link) { align-self: flex-start; }
  @media (max-width: 1199px) {
    .editor { padding: 12px; }
    .cols { display: flex; flex-direction: column; overflow: auto; margin: -4px; padding: 4px; }
    .cols > section { overflow: visible; flex: none; }
    .foot { background: var(--panel); border-radius: var(--radius-l); box-shadow: var(--shadow); padding: 10px 14px; flex: none; }
  }
  @media (max-width: 599px) {
    .head { flex-wrap: wrap; }
    .head .seg { margin: 0; width: 100%; }
    .foot .note { display: none; }
    /* The grip does the same, and the label needs the room. */
    .acts .icon:not(:last-child) { display: none; }
  }
</style>
