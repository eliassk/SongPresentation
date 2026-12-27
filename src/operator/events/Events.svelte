<script module lang="ts">
  // Kept while other tabs are open.
  const view = $state({ id: '' });
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { addToEvent, app, eventName, formatDate, go, langName, link, placeOf, rootId, titleOf, today, updateEvent, versionsOf } from '../store.svelte';
  import { readEvent, saveEvent, type Pending } from './file.svelte';
  import LangChips from '../ui/LangChips.svelte';
  import Menu from '../ui/Menu.svelte';
  import Finder from '../ui/Finder.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import { moved, sorter } from '../ui/sorter.svelte';
  import NewEvent from './NewEvent.svelte';
  import Medley from './Medley.svelte';
  import OpenFile from './OpenFile.svelte';
  import Grip from '@lucide/svelte/icons/grip-vertical';
  import X from '@lucide/svelte/icons/x';
  import Upload from '@lucide/svelte/icons/upload';
  import Trash from '@lucide/svelte/icons/trash-2';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Right from '@lucide/svelte/icons/chevron-right';
  import Music from '@lucide/svelte/icons/music';
  import Book from '@lucide/svelte/icons/book-open-text';
  import Megaphone from '@lucide/svelte/icons/megaphone';
  import Layers from '@lucide/svelte/icons/layers';
  import type { EventInfo } from '../../shared/types';

  let st = $derived(app.state!);
  let width = $state(innerWidth);
  let narrow = $derived(width < 1200);

  let creating = $state(false);
  let adding = $state(false);
  let screensOpen = $state(false);
  let medley = $state<{ id: string } | null>(null);
  let pending = $state.raw<Pending | null>(null);
  let picker: HTMLInputElement;

  $effect(() => {
    const g = app.goal;
    untrack(() => {
      if (!g) return;
      if (g.event) view.id = g.event;
      if (g.page === 'new') creating = true;
      app.goal = null;
    });
  });

  let ev = $derived(st.events.find((e) => e.id === view.id) ?? app.event ?? st.events[0] ?? null);
  const byDate = (a: EventInfo, b: EventInfo) => a.date.localeCompare(b.date);
  let upcoming = $derived(st.events.filter((e) => e.date >= today()).sort(byDate));
  let earlier = $derived(st.events.filter((e) => e.date < today()).sort((a, b) => byDate(b, a)));
  let withVersions = $derived(!!ev?.ids.some((id) => versionsOf(rootId(id)).length));
  const has = (id: string) => !!ev?.ids.some((x) => rootId(x) === rootId(id));

  function setIds(ids: string[]) {
    sent = { id: ev!.id, ids };
    updateEvent(ev!.id, { ids });
  }
  function remove() {
    if (ev && confirm(t('Delete the event “{name}”? The songs stay in the library.', { name: eventName(ev) }))) link.send('eventDelete', { id: ev.id });
  }
  function openLive() {
    link.send('eventOpen', { id: ev!.id });
    go('live');
  }
  const newItem = (add: 'song' | 'poem' | 'announcement') => go('songs', { add, addTo: ev!.id });
  const print = () => window.open(`/print/event?id=${encodeURIComponent(ev!.id)}`);

  // The new order shows at once. The server confirms it a moment later.
  let sent = $state.raw<{ id: string; ids: string[] } | null>(null);
  let ids = $derived(sent && sent.id === ev?.id ? sent.ids : (ev?.ids ?? []));
  $effect(() => {
    if (!sent) return;
    if (sent.ids.join() === ev?.ids.join()) sent = null;
    const late = setTimeout(() => (sent = null), 1500);
    return () => clearTimeout(late);
  });
  const order = sorter((from, to) => setIds(moved(ids, from, to)));
  const code = (e: EventInfo) => e.languages.map((l) => l.toUpperCase()).join(' · ');
</script>

<svelte:window bind:innerWidth={width} />
<input type="file" accept=".json" hidden bind:this={picker} onchange={async () => {
  const f = picker.files?.[0];
  picker.value = '';
  if (f) pending = await readEvent(f);
}} />

{#snippet item(e: EventInfo)}
  <button class="plain ev" class:on={e.id === ev?.id} aria-current={e.id === ev?.id} onclick={() => (view.id = e.id)}>
    <span class="grow txt"><strong class="ellipsis">{eventName(e)}</strong><span class="fine">{[e.name && formatDate(e.date), t('{n} items', { n: e.ids.length })].filter(Boolean).join(' · ')}</span></span>
    <span class="badge">{code(e)}</span>
  </button>
{/snippet}

{#snippet languages()}
  <Menu label={ev!.languages.map(langName).join(', ')} name={t('Event languages')}>
    <LangChips options={st.languages.map((l) => l.code)} value={ev!.languages} onchange={(v) => updateEvent(ev!.id, { languages: v })} label={t('Event languages')} />
  </Menu>
{/snippet}
{#snippet perScreen()}
  <div class="screens">
    {#each st.profiles as p, i (p.id)}
      {@const own = (ev!.screens[p.id] ?? []).filter((l) => ev!.languages.includes(l))}
      {@const main = st.profiles.findIndex((x) => x.mode !== 'confidence') === i}
      <div><span class="sname">{p.name}</span>
        <LangChips options={ev!.languages} value={own.length ? own : main ? ev!.languages : ev!.languages.slice(0, 1)} onchange={(v) => updateEvent(ev!.id, { screens: { [p.id]: v } })} label={t('Languages on {name}', { name: p.name })} /></div>
    {/each}
  </div>
{/snippet}

{#snippet rows()}
  <ol class="rows" use:order.list>
    {#each ids as id, i (id)}
      {@const s = app.byId.get(id)}
      {@const versions = versionsOf(rootId(id))}
      <li>
        <button class="icon grip" title={t('Drag to move')} aria-label={t('Move {name}. Use the up and down arrow keys.', { name: s ? titleOf(s) : '' })}><Grip size={18} /></button>
        <span class="n num">{order.slot(i) + 1}</span>
        <span class="grow txt"><strong>{s ? titleOf(s) : '…'}</strong><span class="fine">{s ? placeOf(s) : ''}</span></span>
        {#if s?.medley}<button class="icon" title={t('Edit medley')} aria-label={t('Edit medley')} onclick={() => (medley = { id })}><Pencil size={16} /></button>{/if}
        {#if withVersions}
          <span class="ver">
            {#if versions.length}
              <select class="small" class:set={id !== rootId(id)} value={id} aria-label={t('Version')} onchange={(e) => setIds(ids.map((x) => (x === id ? e.currentTarget.value : x)))}>
                <option value={rootId(id)}>{t('Original')}</option>
                {#each versions as v (v.id)}<option value={v.id}>{v.versionName || t('Own version')}</option>{/each}
              </select>
            {/if}
          </span>
        {/if}
        {#if st.layouts.length}
          <select class="small bare look" value={st.songLayouts[id] ?? ''} aria-label={t('LED look')} title={t('LED look')} onchange={(e) => link.send('songLayoutSet', { songId: id, layoutId: e.currentTarget.value })}>
            <option value="">{t('Standard')}</option>
            {#each st.layouts as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
          </select>
        {/if}
        <button class="icon" title={t('Remove from the event')} aria-label={t('Remove {name} from the event', { name: s ? titleOf(s) : '' })} onclick={() => setIds(ids.filter((x) => x !== id))}><X size={17} /></button>
      </li>
    {:else}
      <li class="none note">{narrow ? t('This event has no songs yet.') : t('This event has no songs yet. Find them on the right.')}</li>
    {/each}
  </ol>
{/snippet}

{#snippet newItems()}
  <button class="item close" onclick={() => newItem('song')}><Music size={17} /> <span class="grow">{t('New song')}</span><Right size={16} /></button>
  <button class="item close" onclick={() => newItem('poem')}><Book size={17} /> <span class="grow">{t('New poem or reading')}</span><Right size={16} /></button>
  <button class="item close" onclick={() => newItem('announcement')}><Megaphone size={17} /> <span class="grow">{t('New announcement')}</span><Right size={16} /></button>
  <button class="item close" onclick={() => (medley = { id: '' })}><Layers size={17} /> <span class="grow">{t('Medley from songs')}</span><Right size={16} /></button>
{/snippet}

{#if !st.events.length}
  <div class="welcome card">
    <h1>{t('Plan your first event')}</h1>
    <p class="note">{t('An event is the list of songs for one meeting, in the right order. You also choose its languages here.')}</p>
    <div class="row"><button class="primary" onclick={() => (creating = true)}>{t('New event')}</button><button onclick={() => picker.click()}><Upload size={16} /> {t('Open event from a file')}</button></div>
  </div>
{:else if narrow}
  <div class="events one">
    <div class="row top">
      <select class="pick" value={ev!.id} onchange={(e) => (view.id = e.currentTarget.value)} aria-label={t('Event')}>
        {#each [[t('Upcoming'), upcoming], [t('Earlier'), earlier]] as const as [name, group]}
          {#if group.length}<optgroup label={name}>{#each group as e (e.id)}<option value={e.id}>{[eventName(e), e.name && formatDate(e.date)].filter(Boolean).join(' · ')}</option>{/each}</optgroup>{/if}
        {/each}
      </select>
      <button onclick={() => (creating = true)}>{t('New event')}</button>
      <span class="grow"></span>
      <Menu label={t('More')}>
        <button class="item close" onclick={print}>{t('Print')}</button>
        <button class="item close" onclick={() => saveEvent(ev!)}>{t('Save to file')}</button>
        <button class="item close" onclick={() => picker.click()}>{t('Open event from a file')}</button>
        <button class="item close danger" onclick={remove}>{t('Delete event')}</button>
      </Menu>
      <button class="primary" onclick={openLive}>{t('Open in Live')}</button>
    </div>
    <div class="card langs">
      <div class="row">
        <input class="name" value={ev!.name} placeholder={eventName(ev!)} aria-label={t('Name')} onchange={(e) => updateEvent(ev!.id, { name: e.currentTarget.value })} />
        <input type="date" value={ev!.date} aria-label={t('Date')} onchange={(e) => updateEvent(ev!.id, { date: e.currentTarget.value })} />
        <span class="grow"></span>
        {@render languages()}
      </div>
      {#if ev!.languages.length > 1}
        <button class="link" aria-expanded={screensOpen} onclick={() => (screensOpen = !screensOpen)}>{t('What each screen shows')}</button>
        {#if screensOpen}{@render perScreen()}{/if}
      {/if}
    </div>
    <div class="card scroll">{@render rows()}</div>
    <div class="card foot row">
      <button class="primary" onclick={() => (adding = true)}>{t('Add a song')}</button>
      <Menu label={t('Add something new')}>{@render newItems()}</Menu>
      <span class="grow"></span><span class="fine">{t('All changes saved')}</span>
    </div>
  </div>
{:else}
  <div class="events wide">
    <aside class="card side">
      <div class="row pad"><h2 class="grow">{t('Events')}</h2><button class="primary" onclick={() => (creating = true)}>{t('New event')}</button></div>
      <div class="scroll grow list">
        {#if upcoming.length}<h3>{t('Upcoming')}</h3>{#each upcoming as e (e.id)}{@render item(e)}{/each}{/if}
        {#if earlier.length}<h3>{t('Earlier')}</h3>{#each earlier as e (e.id)}{@render item(e)}{/each}{/if}
      </div>
      <div class="pad"><button class="full" onclick={() => picker.click()}><Upload size={16} /> {t('Open event from a file')}</button></div>
    </aside>

    <section class="card main">
      <div class="head names">
        <div class="row">
          <input class="name big grow" value={ev!.name} placeholder={eventName(ev!)} aria-label={t('Name')} title={t('Click to rename')} onchange={(e) => updateEvent(ev!.id, { name: e.currentTarget.value })} />
          <button class="primary" onclick={openLive}>{t('Open in Live')}</button>
        </div>
        <div class="row">
          <input class="date" type="date" value={ev!.date} aria-label={t('Date')} onchange={(e) => updateEvent(ev!.id, { date: e.currentTarget.value })} />
          <span class="fine grow ellipsis">{t('All changes saved')}</span>
          <button class="link" onclick={print}>{t('Print')}</button>
          <button class="link" onclick={() => saveEvent(ev!)}>{t('Save to file')}</button>
          <button class="icon" title={t('Delete event')} aria-label={t('Delete event')} onclick={remove}><Trash size={17} /></button>
        </div>
      </div>
      <div class="langbar">
        <div class="field">{t('Event languages')}{@render languages()}</div>
        {#if ev!.languages.length > 1}<div class="field">{t('What each screen shows')}{@render perScreen()}</div>
        {:else}<p class="note">{t('Every screen shows {language}. Add a language to show two at once.', { language: langName(ev!.languages[0]) })}</p>{/if}
      </div>
      <div class="scroll grow">{@render rows()}</div>
    </section>

    <aside class="card side pad add">
      <h2>{t('Add to this event')}</h2>
      <Finder onpick={(id) => addToEvent(ev!, id)} {has} />
      <span class="grow"></span>
      <h3>{t('Not in the library?')}</h3>
      <div class="new">{@render newItems()}</div>
    </aside>
  </div>
{/if}

{#if creating}<NewEvent onclose={() => (creating = false)} oncreate={(id) => (view.id = id)} />{/if}
{#if medley}<Medley id={medley.id} onclose={() => (medley = null)} onsave={(s) => ev && addToEvent(ev, s.id)} />{/if}
{#if pending}<OpenFile {pending} onclose={() => (pending = null)} onopen={(id) => (view.id = id)} />{/if}
{#if adding && ev}
  <Dialog title={t('Add to this event')} onclose={() => (adding = false)}>
    <div class="dlg"><Finder onpick={(id) => addToEvent(ev!, id)} {has} /></div>
    <div class="actions"><button class="primary" onclick={() => (adding = false)}>{t('Done')}</button></div>
  </Dialog>
{/if}

<style>
  .events { height: 100%; }
  .wide { display: grid; grid-template-columns: minmax(260px, 300px) minmax(0, 1fr) minmax(270px, 320px); gap: 16px; padding: 16px; }
  .one { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
  .card { min-height: 0; }
  .scroll { overflow: auto; }
  .one > .scroll { flex: 1; }
  .side, .main { display: flex; flex-direction: column; overflow: hidden; }
  .list { padding: 0 10px; }
  .list h3 { padding: 10px 8px 6px; }
  .ev { width: 100%; display: flex; gap: 10px; padding: 9px 11px; border: 1px solid transparent; border-radius: var(--radius); margin-bottom: 2px; }
  .ev:hover { background: var(--panel-2); }
  .ev.on { background: var(--accent-soft); border-color: var(--accent); }
  .txt { display: flex; flex-direction: column; min-width: 0; }
  .txt strong { font-weight: 600; }
  .full { width: 100%; }

  .head { padding: 14px 20px; }
  .names { display: flex; flex-direction: column; gap: 6px; }
  .names .row { gap: 14px; }
  .name { font-weight: 600; }
  .big { font-size: 20px; font-weight: 700; min-width: 0; }
  .big, .date { border-color: transparent; background: none; margin-left: -8px; padding: 2px 8px; min-height: 30px; }
  .big:hover, .date:hover { background: var(--panel-2); }
  .date { font-size: 13px; min-height: 24px; color: var(--text-2); flex: none; }
  .langbar { background: var(--panel-2); padding: 12px 20px; display: flex; gap: 28px; align-items: flex-start; }
  .langbar .note { align-self: flex-end; padding-bottom: 8px; }
  .field { align-items: flex-start; }
  .screens { display: flex; flex-wrap: wrap; gap: 10px 20px; }
  .sname { display: block; font-size: 13px; font-weight: 500; color: var(--text); margin-bottom: 5px; }
  .screens :global(.chip) { min-height: 28px; padding: 2px 11px; }

  .rows { list-style: none; margin: 0; padding: 0; }
  .rows li { display: flex; align-items: center; gap: 10px; padding: 7px 14px; border-bottom: 1px solid var(--line); min-height: 54px; background: var(--panel); }
  .rows .none { padding: 24px 20px; }
  .n { min-width: 20px; text-align: right; font-size: 13px; font-weight: 600; color: var(--text-2); }
  .ver { width: 158px; flex: none; }
  .ver select { width: 100%; }
  .look { width: 132px; flex: none; font-weight: 500; }

  .add { gap: 12px; }
  .add :global(.finder) { flex: 0 1 auto; }
  .new { display: flex; flex-direction: column; gap: 6px; }
  .new .item { background: var(--panel-2); border-color: var(--panel-2); padding: 8px 12px; min-height: 40px; }
  .new .item:hover { background: var(--panel-3); }
  .item :global(svg:first-child) { color: var(--accent-ink); }
  .item .grow { text-align: left; }

  .top { flex: none; }
  .pick { max-width: 260px; flex: 0 1 auto; }
  .langs { padding: 10px 14px; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; flex: none; }
  .langs .row { width: 100%; }
  .langs .name { flex: 1 1 120px; min-width: 0; }
  .langs input[type='date'] { flex: none; }
  .langs .row > .grow { flex: 0 1 0; }
  .foot { padding: 10px 14px; flex: none; }
  .dlg :global(ul) { max-height: 50vh; }
  .welcome { margin: 16px; padding: 32px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start; }
  .welcome p { max-width: 56ch; }

  @media (max-width: 599px) {
    .top { flex-wrap: wrap; }
    .top .grow { display: none; }
    .pick { max-width: none; flex: 1 1 100%; }
    .rows li { flex-wrap: wrap; gap: 6px; padding: 7px 10px; }
    .rows .txt { flex: 1 1 0; }
    /* Version and look go on a line of their own, under the title. */
    .rows li::before { content: ''; order: 2; flex: 0 0 100%; height: 0; margin-top: -6px; }
    .rows li::after { content: ''; order: 2; width: 52px; }
    .rows .none::before, .rows .none::after { display: none; }
    .ver { width: 150px; order: 3; }
    .ver:not(:has(select)) { display: none; }
    .look { order: 3; }
    .foot .fine { display: none; }
  }
</style>
