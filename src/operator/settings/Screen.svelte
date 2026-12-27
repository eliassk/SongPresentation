<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, displayUrls, guard, langName, link, remembered } from '../store.svelte';
  import { defaultLangStyle } from '../../shared/slides';
  import { ARRANGE, LINES, listChanges, MISSING, placeName, PLACES, screenFields, UP_DOWN, WEIGHTS } from './changes';
  import { sampleSong, shown } from './sample';
  import Stage from '../../display/Stage.svelte';
  import Outline from './Outline.svelte';
  import Changes from './Changes.svelte';
  import Setting from '../ui/Setting.svelte';
  import Switch from '../ui/Switch.svelte';
  import Range from '../ui/Range.svelte';
  import Color from '../ui/Color.svelte';
  import Seg from '../ui/Seg.svelte';
  import Info from '../ui/Info.svelte';
  import Address from '../ui/Address.svelte';
  import Back from '@lucide/svelte/icons/arrow-left';
  import Right from '@lucide/svelte/icons/chevron-right';
  import Eye from '@lucide/svelte/icons/eye';
  import Up from '@lucide/svelte/icons/arrow-up';
  import Down from '@lucide/svelte/icons/arrow-down';
  import Type from '@lucide/svelte/icons/type';
  import Lang from '@lucide/svelte/icons/languages';
  import Move from '@lucide/svelte/icons/move';
  import Hash from '@lucide/svelte/icons/hash';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Italic from '@lucide/svelte/icons/italic';
  import type { Profile } from '../../shared/types';

  let { id, narrow, connect = false, onclose }: { id: string; narrow: boolean; connect?: boolean; onclose: () => void } = $props();
  let st = $derived(app.state!);
  let saved = $derived(st.profiles.find((p) => p.id === id) ?? st.profiles[0]);

  // Every language gets a style, so its page can always show it.
  const load = (p: Profile): Profile => {
    const d = structuredClone($state.snapshot(p)) as Profile;
    for (const l of app.state!.languages) d.text.perLanguage[l.code] ??= defaultLangStyle();
    return d;
  };
  // Server echoes MUST NOT overwrite the draft in the middle of an edit.
  let draft = $state<Profile>(untrack(() => load(app.state!.profiles.find((p) => p.id === id)!)));
  let base = $derived(load(saved));
  let changes = $derived(listChanges(screenFields(st.languages), base, draft, t));
  let dirty = $derived(JSON.stringify($state.snapshot(draft)) !== JSON.stringify(base));
  let conf = $derived(draft.mode === 'confidence');
  let width = $state(innerWidth);
  // Room for a second card next to the picture.
  let beside = $derived(width >= 720);

  const liveEdit = remembered('liveEdit', '0');
  let live = $derived(liveEdit.value === '1');
  const apply = () => link.send('profileUpdate', { profile: $state.snapshot(draft) });
  $effect(() => {
    if (live && dirty) apply();
  });
  const canLeave = () => !dirty || live || confirm(t('Leave without applying? “{name}” keeps its old settings.', { name: saved.name }));
  guard.leave = canLeave;
  onDestroy(() => {
    if (guard.leave === canLeave) guard.leave = null;
  });

  // A reset happens on the server. The draft MUST reload from it, or the old one is sent back.
  let resetting: Profile | null = null;
  function reset() {
    if (!confirm(t('Give “{name}” back its default look? Its name is kept.', { name: saved.name }))) return;
    resetting = saved;
    link.send('profileReset', { id });
  }
  $effect(() => {
    const p = saved;
    untrack(() => {
      if (!resetting || p === resetting) return;
      draft = load(p);
      resetting = null;
    });
  });
  function remove() {
    if (!confirm(t('Delete the screen “{name}”? Its address stops working.', { name: saved.name }))) return;
    link.send('profileDelete', { id });
    guard.leave = null;
    onclose();
  }

  const GROUPS = {
    text: ['Text', Type],
    languages: ['Languages', Lang],
    position: ['Position', Move],
    header: ['Number, title, authors', Hash],
    size: ['Background and size', Monitor],
    ctext: ['Text and notes', Type],
    csize: ['Name and size', Monitor],
  } as const;
  type Group = keyof typeof GROUPS;
  let groups = $derived((conf ? ['ctext', 'csize'] : ['text', 'languages', 'position', 'header', 'size']) as Group[]);
  // Empty is the first page with the everyday choices.
  let group = $state<Group | ''>('');
  const FONTS = ["'Inter Variable', 'Segoe UI', Arial, sans-serif", 'Segoe UI, Arial, sans-serif', 'Arial, sans-serif', 'Verdana, sans-serif', 'Tahoma, sans-serif', 'Georgia, serif', 'Times New Roman, serif', 'Calibri, Arial, sans-serif'];
  const fontName = (f: string) => f.split(',')[0].replace(/'/g, '').replace(' Variable', '');
  function summary(g: Group): string {
    const h = draft.header;
    if (g === 'text' || g === 'ctext') return `${fontName(draft.text.font)}, ${draft.text.autoFit ? t('fits the screen') : draft.text.size + ' px'}`;
    if (g === 'languages') return `${t(ARRANGE.find(([v]) => v === draft.layout.mode)![1])}${draft.layout.mode === 'columns' ? `, ${Math.round(draft.layout.ratio * 100)} / ${100 - Math.round(draft.layout.ratio * 100)}` : ''}`;
    if (g === 'position') return { full: t('Full screen'), upper: t('Upper part'), own: t('Own area') }[placeName(draft.area)];
    if (g === 'header') return h.show ? [(h.showNumber || h.showCollection) && t('Song number'), h.showTitle && t('Title'), h.showCredits && t('Authors')].filter(Boolean).join(', ') : t('Hidden');
    return `${g === 'size' ? (draft.background.type === 'transparent' ? t('See-through') : t('One colour')) + ', ' : ''}${draft.width} × ${draft.height}`;
  }

  // First page: "number and title" switches the three parts of that line together, and gives back the same ones.
  let numberOn = $derived(draft.header.show && (draft.header.showNumber || draft.header.showCollection || draft.header.showTitle));
  function setNumber(on: boolean) {
    const h = draft.header;
    const b = base.header;
    const any = b.showNumber || b.showCollection || b.showTitle;
    if (!h.show) h.showCredits = false;
    h.showNumber = on && (any ? b.showNumber : true);
    h.showCollection = on && (any ? b.showCollection : true);
    h.showTitle = on && (any ? b.showTitle : false);
    h.show = on || h.showCredits;
  }
  function setCredits(on: boolean) {
    const h = draft.header;
    if (!h.show) h.showNumber = h.showCollection = h.showTitle = false;
    h.showCredits = on;
    h.show = on || h.showNumber || h.showCollection || h.showTitle;
  }
  const place = (area: Profile['area']) => (draft.area = { ...area });

  // The languages page always has two languages to look at.
  let now = $derived(shown(st));
  let two = $derived(group === 'languages' && draft.languages.length < 2 && st.languages.length > 1);
  let picture = $derived(two ? { ...draft, languages: [...draft.languages, st.languages.find((l) => !draft.languages.includes(l.code))!.code] } : draft);
  let song = $derived(two && Object.keys(now.song.lyrics).filter((l) => picture.languages.includes(l)).length < 2 ? sampleSong : now.song);
  let order = $derived([...draft.languages, ...st.languages.map((l) => l.code).filter((c) => !draft.languages.includes(c))]);
  function moveLang(i: number, d: number) {
    const next = [...draft.languages];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    draft.languages = next;
  }

  const OUTLINE: Record<Group, [string, string]> = {
    text: ['.stage .body', 'Text'],
    languages: ['.stage .body', 'Languages'],
    position: ['', ''],
    header: ['header', 'Number, title, authors'],
    size: ['.root', 'Whole screen'],
    ctext: ['.current', 'Text'],
    csize: ['.conf', 'Whole screen'],
  };
  let frame = $derived(!conf && (group === 'position' || (!group && placeName(draft.area) !== 'full')));

  // Dragging in the picture. Distances are turned into screen pixels.
  let pic = $state<HTMLDivElement>();
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)));
  function dragging(e: PointerEvent, kind: 'number' | 'credits' | 'text' | 'move' | 'nw' | 'se') {
    e.preventDefault();
    e.stopPropagation();
    const a = { ...draft.area };
    const size = draft.text.autoFit ? 'maxSize' : 'size';
    const start = kind === 'number' ? draft.header.numberSize : kind === 'credits' ? draft.header.creditsSize : draft.text[size];
    const over = (m: PointerEvent) => {
      const scale = pic!.getBoundingClientRect().width / draft.width;
      const dx = (m.clientX - e.clientX) / scale;
      const dy = (m.clientY - e.clientY) / scale;
      const px = (dx / draft.width) * 100;
      const py = (dy / draft.height) * 100;
      // Up or to the right makes it larger.
      const grow = (dx - dy) * 0.25;
      if (kind === 'number') draft.header.numberSize = clamp(start + grow, 30, 300);
      else if (kind === 'credits') draft.header.creditsSize = clamp(start + grow / 2, 12, 80);
      else if (kind === 'text') draft.text[size] = clamp(start + grow / 2, 12, 240);
      else if (kind === 'move') place({ ...a, x: clamp(a.x + px, 0, 100 - a.w), y: clamp(a.y + py, 0, 100 - a.h) });
      else if (kind === 'se') place({ ...a, w: clamp(a.w + px, 10, 100 - a.x), h: clamp(a.h + py, 10, 100 - a.y) });
      else {
        const x = clamp(a.x + px, 0, a.x + a.w - 10);
        const y = clamp(a.y + py, 0, a.y + a.h - 10);
        place({ x, y, w: a.w + a.x - x, h: a.h + a.y - y });
      }
    };
    window.addEventListener('pointermove', over);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', over), { once: true });
  }
  function onPicture(e: PointerEvent) {
    if (conf) return;
    const el = e.target as HTMLElement;
    if (el.closest('.num, .ckey')) dragging(e, 'number');
    else if (el.closest('.credits')) dragging(e, 'credits');
    else if (el.closest('.body')) dragging(e, 'text');
  }
  const areaNumbers = [['From left', 'x', 0], ['From top', 'y', 0], ['Width', 'w', 10], ['Height', 'h', 10]] as const;
  function setArea(k: 'x' | 'y' | 'w' | 'h', v: number) {
    const a = { ...draft.area, [k]: v || 0 };
    a.w = clamp(a.w, 10, 100);
    a.h = clamp(a.h, 10, 100);
    a.x = clamp(a.x, 0, 90);
    a.y = clamp(a.y, 0, 90);
    // The value just typed wins, the other one gives way.
    if (k === 'x') a.w = Math.min(a.w, 100 - a.x);
    if (k === 'w') a.x = Math.min(a.x, 100 - a.w);
    if (k === 'y') a.h = Math.min(a.h, 100 - a.y);
    if (k === 'h') a.y = Math.min(a.y, 100 - a.h);
    place(a);
  }
  const scrollTo = (el: HTMLElement) => {
    if (connect) el.scrollIntoView({ block: 'nearest' });
  };
</script>

<svelte:window bind:innerWidth={width} />

{#snippet picturecard()}
  <section class="card picture">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pic" class:edit={!conf} bind:this={pic} onpointerdown={onPicture} style:aspect-ratio="{draft.width} / {draft.height}">
      <Stage profile={picture} {song} slideIndex={song === now.song ? now.slideIndex : 0} disabled={song === now.song ? now.disabled : []} notes={now.notes} checker />
      {#if group && OUTLINE[group][0]}<Outline root={pic} selector={OUTLINE[group][0]} label={OUTLINE[group][1]} />{/if}
      {#if frame}
        <div class="area" style:left="{draft.area.x}%" style:top="{draft.area.y}%" style:width="{draft.area.w}%" style:height="{draft.area.h}%">
          <span class="grip" class:in={draft.area.y + draft.area.h > 90} onpointerdown={(e) => dragging(e, 'move')}>{t('Text area, drag to move')}</span>
          <span class="corner nw" onpointerdown={(e) => dragging(e, 'nw')}></span><span class="corner se" onpointerdown={(e) => dragging(e, 'se')}></span>
        </div>
      {/if}
    </div>
    <p class="fine">{!group ? (conf ? t('This is what singers see on stage.') : t('Drag the text in the picture to change its size.')) : group === 'position' ? t('Drag the yellow frame to move it, or its corners to resize it.') : t('The yellow outline shows what this page changes.')}</p>
  </section>
{/snippet}

{#snippet connection()}
  <section class="card pad connect" use:scrollTo>
    <h2>{t('Connect this screen')}</h2>
    <p class="note">{t('Open this address in a browser on the screen’s computer, or add it to OBS as a Browser source, {w} × {h}.', { w: saved.width, h: saved.height })}</p>
    <Address urls={displayUrls(id)} />
  </section>
{/snippet}

{#snippet fit()}
  <Setting label="Typeface"><select bind:value={draft.text.font} aria-label={t('Typeface')}>{#each FONTS.includes(draft.text.font) ? FONTS : [draft.text.font, ...FONTS] as f}<option value={f}>{fontName(f)}</option>{/each}</select></Setting>
  <Setting label="Fit text to the screen" sub="Off: one fixed size for every verse" info="Each verse gets as large as it can, between the smallest and largest size you set. Off: every verse has one fixed size."><Switch label={t('Fit text to the screen')} bind:checked={draft.text.autoFit} /></Setting>
  {#if draft.text.autoFit}
    <Setting label="Largest size" indent><Range label={t('Largest size')} min={20} max={240} unit=" px" bind:value={draft.text.maxSize} /></Setting>
    <Setting label="Smallest size" indent><Range label={t('Smallest size')} min={8} max={80} unit=" px" bind:value={draft.text.minSize} /></Setting>
    <Setting label="Keep each line on one line" info="Long lines are never split in two. The whole verse gets smaller instead, until the longest line fits." indent><Switch label={t('Keep each line on one line')} bind:checked={draft.text.noWrap} /></Setting>
  {:else}<Setting label="Size" indent><Range label={t('Size')} min={12} max={240} unit=" px" bind:value={draft.text.size} /></Setting>{/if}
  <Setting label="Space between lines"><Range label={t('Space between lines')} min={0.9} max={2} step={0.05} bind:value={draft.text.lineHeight} /></Setting>
  <Setting label="Text shadow" sub="Easier to read over video"><Switch label={t('Text shadow')} bind:checked={draft.text.shadow} /></Setting>
{/snippet}

{#snippet pixels()}
  <h3 class="part"><span class="row">{t('Size in pixels')}<Info title="Size in pixels" text="Use the real size of the LED wall, or the size you set for the source in OBS." /></span></h3>
  <div class="numbers two">
    <label class="field">{t('Width')}<input type="number" min="100" max="8000" value={draft.width} onchange={(e) => (draft.width = clamp(+e.currentTarget.value || 1920, 100, 8000))} /></label>
    <label class="field">{t('Height')}<input type="number" min="100" max="8000" value={draft.height} onchange={(e) => (draft.height = clamp(+e.currentTarget.value || 1080, 100, 8000))} /></label>
  </div>
  <div class="chips">{#each [[1920, 1080], [2048, 1024], [1280, 720], [3840, 2160], [1024, 768]] as [w, h]}<button class="chip" class:on={draft.width === w && draft.height === h} onclick={() => Object.assign(draft, { width: w, height: h })}>{w} × {h}</button>{/each}</div>
  <p class="fine">{t('In OBS, turn off “Shutdown source when not visible”, so the screen stays connected.')}</p>
  <h3 class="part">{t('Start over')}</h3>
  <div class="row"><button onclick={reset}>{t('Back to default look')}</button><button class="danger" disabled={st.profiles.length < 2} onclick={remove}>{t('Delete this screen')}</button></div>
{/snippet}

{#snippet panel()}
  <section class="card pad panel">
    {#if !group}
      <h3>{t('Text size')}</h3>
      <div class="row size"><span>A</span>
        {#if draft.text.autoFit}<Range label={t('Text size')} min={20} max={240} unit=" px" bind:value={draft.text.maxSize} />{:else}<Range label={t('Text size')} min={12} max={240} unit=" px" bind:value={draft.text.size} />{/if}
        <span class="bigA">A</span></div>
      {#if draft.text.autoFit}<p class="fine">{t('Long verses shrink by themselves to fit.')}</p>{/if}
      {#if !conf}
        <h3 class="gap">{t('Where the text sits')}</h3>
        <div class="places">
          {#each PLACES as [k, name, a] (k)}
            <button class="tile" class:on={placeName(draft.area) === k} aria-pressed={placeName(draft.area) === k} onclick={() => place(a)}><span class="mini"><i style="left:{a.x}%;top:{a.y}%;width:{a.w}%;height:{a.h}%"></i></span>{t(name)}</button>
          {/each}
          <button class="tile" class:on={placeName(draft.area) === 'own'} aria-pressed={placeName(draft.area) === 'own'} onclick={() => placeName(draft.area) !== 'own' && place({ x: 15, y: 15, w: 70, h: 60 })}><span class="mini"><i style="left:20%;top:22%;width:60%;height:50%"></i></span>{t('Own area')}</button>
        </div>
      {/if}
      <h3 class="gap">{t('What to show')}</h3>
      {#if !conf}
        <Setting label="Song number and title"><Switch label={t('Song number and title')} checked={numberOn} onchange={setNumber} /></Setting>
        <Setting label="Authors"><Switch label={t('Authors')} checked={draft.header.show && draft.header.showCredits} onchange={setCredits} /></Setting>
      {/if}
      <Setting label="Verse number"><Switch label={t('Verse number')} bind:checked={draft.showVerseLabel} /></Setting>
      <Setting label="Notes for singers" sub={conf ? '' : 'Usually only on the singers’ screen'} info="Shows your notes, like “slower”, and marks, like “Women”, on this screen."><Switch label={t('Notes for singers')} bind:checked={draft.showNotes} /></Setting>
      {#if conf}
        <Setting label="Go black with Blank" sub="Off: the text dims and shows a badge" info="On: Blank also turns this screen black. Off: singers still see the text, dimmed, while the hall sees nothing."><Switch label={t('Go black with Blank')} bind:checked={draft.blankWithScreens} /></Setting>
      {:else}
        <h3 class="gap"><span class="row">{t('Background')}<Info title="Background" text="See-through shows only the letters, so the mixer or OBS can put a picture or video behind them." /></span></h3>
        <Seg label={t('Background')} options={[['color', 'One colour'], ['transparent', 'See-through, over video']]} value={draft.background.type} onchange={(v) => (draft.background.type = v)} />
      {/if}
      <button class="more" onclick={() => (group = groups[0])}><span class="grow"><strong>{t('Advanced settings')}</strong><span class="fine">{conf ? t('Font, spacing, name, size, reset') : t('Font, colours, spacing, size, reset')}</span></span><Right size={17} /></button>
    {:else if group === 'text'}
      <h2>{t('Text')}</h2><p class="note">{t('How the song text looks on this screen.')}</p>
      {@render fit()}
      <p class="fine">{t('Verse number and notes for singers are on the first page of this screen.')}</p>
    {:else if group === 'ctext'}
      <h2>{t('Text and notes')}</h2><p class="note">{t('What the singers read on stage. Its language is picked in the event.')}</p>
      {@render fit()}
      <h3 class="part">{t('What singers see')}</h3>
      <Setting label="Verse number"><Switch label={t('Verse number')} bind:checked={draft.showVerseLabel} /></Setting>
      <Setting label="Notes and marks" sub="Women, Solo, slower and other notes" info="Shows your notes, like “slower”, and marks, like “Women”, on this screen."><Switch label={t('Notes and marks')} bind:checked={draft.showNotes} /></Setting>
      <Setting label="Go black with Blank" sub="Off: the text dims and shows a badge" info="On: Blank also turns this screen black. Off: singers still see the text, dimmed, while the hall sees nothing."><Switch label={t('Go black with Blank')} bind:checked={draft.blankWithScreens} /></Setting>
    {:else if group === 'languages'}
      <h2>{t('Languages')}</h2><p class="note">{t('Side by side is used only when an event has more than one language.')}</p>
      {#each order as code, i (code)}
        {@const s = draft.text.perLanguage[code]}
        <div class="langbox">
          <div class="row"><strong class="grow">{i + 1}. {langName(code)}</strong>
            {#if draft.languages.length > 1 && i < draft.languages.length}
              <button class="icon" disabled={!i} aria-label={t('Move up')} onclick={() => moveLang(i, -1)}><Up size={16} /></button>
              <button class="icon" disabled={i === draft.languages.length - 1} aria-label={t('Move down')} onclick={() => moveLang(i, 1)}><Down size={16} /></button>
            {/if}
          </div>
          {#if s}
            <div class="row style">
              <Color label={t('Colour')} value={s.color} onchange={(v) => (s.color = v)} />
              <select class="small" bind:value={s.weight} aria-label={t('Weight')}>{#each WEIGHTS as [v, name]}<option value={v}>{t(name)}</option>{/each}</select>
              <button class="icon it" class:on={s.italic} title={t('Italic')} aria-label={t('Italic')} aria-pressed={s.italic} onclick={() => (s.italic = !s.italic)}><Italic size={16} /></button>
              <Range label={t('Size')} min={0.5} max={1.5} step={0.05} show={(v) => `${Math.round(v * 100)}%`} bind:value={s.scale} />
            </div>
          {/if}
        </div>
      {/each}
      <Setting label="Arrangement"><Seg label={t('Arrangement')} options={ARRANGE} value={draft.layout.mode} onchange={(v) => (draft.layout.mode = v)} /></Setting>
      {#if draft.layout.mode === 'columns'}<Setting label="Width of the first" info="How much of the space the first language gets when a screen shows two languages."><Range label={t('Width of the first')} min={0.25} max={0.75} step={0.01} show={(v) => `${Math.round(v * 100)}%`} bind:value={draft.layout.ratio} /></Setting>{/if}
      <Setting label="Line between languages">{#if draft.layout.divider}<Color label={t('Colour')} value={draft.layout.dividerColor} onchange={(v) => (draft.layout.dividerColor = v + '55')} />{/if}<Switch label={t('Line between languages')} bind:checked={draft.layout.divider} /></Setting>
      <Setting label="Same colour after the first" info="On: all languages after the first share one colour. Off: each language keeps its own colour.">{#if draft.text.secondaryColor}<Color label={t('Colour')} value={draft.text.secondaryColor} onchange={(v) => (draft.text.secondaryColor = v)} />{/if}<Switch label={t('Same colour after the first')} checked={!!draft.text.secondaryColor} onchange={(on) => (draft.text.secondaryColor = on ? base.text.secondaryColor || '#cfcfcf' : '')} /></Setting>
      <Setting label="No translation" info="What happens when a verse has no text in a language: leave its place empty, or give the space to the others."><select bind:value={draft.missingLanguage} aria-label={t('No translation')}>{#each MISSING as [v, name]}<option value={v}>{t(name)}</option>{/each}</select></Setting>
    {:else if group === 'position'}
      <h2>{t('Position')}</h2><p class="note">{t('Keep the text away from people or a stage in front of the screen.')}</p>
      <h3 class="part">{t('Text area')}</h3>
      <div class="chips">{#each PLACES as [k, name, a] (k)}<button class="chip" class:on={placeName(draft.area) === k} onclick={() => place(a)}>{t(name)}</button>{/each}</div>
      <div class="numbers">{#each areaNumbers as [name, k, min]}<label class="field">{t(name)}, %<input type="number" {min} max="100" value={draft.area[k]} onchange={(e) => { setArea(k, +e.currentTarget.value); e.currentTarget.value = String(draft.area[k]); }} /></label>{/each}</div>
      <h3 class="part">{t('Inside the text area')}</h3>
      <Setting label="Up and down"><Seg label={t('Up and down')} options={UP_DOWN} value={draft.layout.align} onchange={(v) => (draft.layout.align = v)} /></Setting>
      <Setting label="Lines start"><Seg label={t('Lines start')} options={LINES.slice(0, 2)} value={draft.layout.textAlign} onchange={(v) => (draft.layout.textAlign = v)} /></Setting>
      <Setting label="Distance from edge" info="Empty space between the text and the edge of the screen. Raise it if the text is cut off at the sides."><Range label={t('Distance from edge')} min={0} max={300} unit=" px" bind:value={draft.layout.padding} /></Setting>
      <Setting label="Between languages"><Range label={t('Between languages')} min={0} max={300} unit=" px" bind:value={draft.layout.gap} /></Setting>
    {:else if group === 'header'}
      <h2>{t('Number, title, authors')}</h2><p class="note">{t('The line above the song text.')}</p>
      <Setting label="Show this line" sub="Off: only the song text"><Switch label={t('Show this line')} bind:checked={draft.header.show} /></Setting>
      {#if draft.header.show}
        <Setting label="Songbook, like DP" indent><Switch label={t('Songbook, like DP')} bind:checked={draft.header.showCollection} /></Setting>
        <Setting label="Song number" indent><Switch label={t('Song number')} bind:checked={draft.header.showNumber} /></Setting>
        <Setting label="Title" indent><Switch label={t('Title')} bind:checked={draft.header.showTitle} /></Setting>
        <Setting label="Authors" indent><Switch label={t('Authors')} bind:checked={draft.header.showCredits} /></Setting>
        <h3 class="part">{t('Look')}</h3>
        <Setting label="Number size"><Range label={t('Number size')} min={40} max={300} unit=" px" bind:value={draft.header.numberSize} /></Setting>
        <Setting label="Authors size"><Range label={t('Authors size')} min={14} max={80} unit=" px" bind:value={draft.header.creditsSize} /></Setting>
        <Setting label="Colour"><Color label={t('Colour')} value={draft.header.color} onchange={(v) => (draft.header.color = v)} /></Setting>
        <Setting label="Line under it">{#if draft.header.rule}<Color label={t('Colour')} value={draft.header.ruleColor} onchange={(v) => (draft.header.ruleColor = v + '66')} />{/if}<Switch label={t('Line under it')} bind:checked={draft.header.rule} /></Setting>
      {/if}
    {:else}
      <h2>{t(GROUPS[group][0])}</h2><p class="note">{t('Usually set once, when the screen is installed.')}</p>
      <Setting label="Name of this screen"><input bind:value={draft.name} aria-label={t('Name of this screen')} /></Setting>
      {#if group === 'size'}
        <Setting label="Background" info="See-through shows only the letters, so the mixer or OBS can put a picture or video behind them."><Seg label={t('Background')} options={[['color', 'One colour'], ['transparent', 'See-through']]} value={draft.background.type} onchange={(v) => (draft.background.type = v)} /></Setting>
        {#if draft.background.type === 'color'}<Setting label="Colour" indent><Color label={t('Colour')} value={draft.background.color} onchange={(v) => (draft.background.color = v)} /></Setting>{/if}
        <Setting label="Show LED looks here" info="On: songs and poems with an LED look use it on this screen. Off: this screen always uses its own settings."><Switch label={t('Show LED looks here')} bind:checked={draft.useLayouts} /></Setting>
        <Setting label="Fade between verses" info="How long one verse takes to change into the next. At 0 it changes at once."><Range label={t('Fade between verses')} min={0} max={1500} step={50} unit=" ms" bind:value={draft.transitionMs} /></Setting>
      {/if}
      {@render pixels()}
    {/if}
  </section>
{/snippet}

<div class="one" class:narrow class:advanced={!!group}>
  {#if group && !narrow}
    <nav class="card menu" aria-label={t('Advanced settings')}>
      <button class="link back" onclick={() => (group = '')}><Back size={16} /> {t('Back to {name}', { name: saved.name })}</button>
      {#each groups as g (g)}
        {@const Icon = GROUPS[g][1]}
        <button class="plain" class:on={group === g} aria-current={group === g} onclick={() => (group = g)}><Icon size={18} /><span class="grow"><strong>{t(GROUPS[g][0])}</strong><span class="fine ellipsis">{summary(g)}</span></span></button>
      {/each}
    </nav>
  {/if}

  <div class="main">
    <div class="row title">
      {#if !group || narrow}<button class="icon" title={t('Back')} aria-label={t('Back')} onclick={() => (group ? (group = '') : canLeave() && ((guard.leave = null), onclose()))}><Back size={18} /></button>{/if}
      <h1 class="ellipsis">{saved.name}</h1>
      <span class="badge" class:ok={st.connected[id]}>{st.connected[id] ? t('Connected') : t('Not connected')}</span>
      <span class="grow"></span>
      {#if narrow}<select value={group} onchange={(e) => (group = e.currentTarget.value as Group)} aria-label={t('Settings')}><option value="">{t('Everyday settings')}</option>{#each groups as g (g)}<option value={g}>{t(GROUPS[g][0])}</option>{/each}</select>{/if}
    </div>
    <div class="cols">
      <div class="left">
        {@render picturecard()}
        {#if group || narrow}<Changes title={t('Changed, not on the screen yet')} changes={live ? [] : changes} />{/if}
        {#if !group && beside}{@render connection()}{/if}
      </div>
      <div class="right">{@render panel()}{#if !group && !beside}{@render connection()}{/if}</div>
    </div>
    <div class="card row foot">
      {#if !narrow}<Eye size={18} /><strong class="grow">{live ? t('Every change shows on {name} at once.', { name: saved.name }) : dirty ? t('This is a preview. {name} has not changed yet.', { name: saved.name }) : t('{name} shows these settings now.', { name: saved.name })}</strong>{/if}
      {#if group || narrow}<span class="note">{t('Change it while I edit')}</span><Info title="Change it while I edit" text="On: every change shows on the screen at once, also during a meeting. Off: nothing changes until you press Apply." /><Switch label={t('Change it while I edit')} checked={live} onchange={(on) => (liveEdit.value = on ? '1' : '0')} />{/if}
      {#if narrow}<span class="grow"></span>{/if}
      {#if !live}
        <button disabled={!dirty} onclick={() => (draft = load(saved))}>{t('Discard')}</button>
        <button class="primary" disabled={!dirty} onclick={apply}>{t('Apply to {name}', { name: saved.name })}</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .one { height: 100%; padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .advanced:not(.narrow) { grid-template-columns: 250px minmax(0, 1fr); }
  .menu { padding: 10px; display: flex; flex-direction: column; gap: 4px; overflow: auto; }
  .menu .back { justify-content: flex-start; padding: 8px 12px; }
  .menu .plain { display: flex; justify-content: flex-start; gap: 12px; padding: 9px 12px; border-radius: var(--radius-s); }
  .menu .plain :global(svg) { flex: none; color: var(--text-2); }
  .menu .plain:hover { background: var(--panel-2); }
  .menu .plain.on { background: var(--accent-soft); }
  .menu .plain.on :global(svg) { color: var(--accent-ink); }
  .menu strong, .menu .fine { display: block; font-weight: 600; }
  .menu .fine { font-weight: 400; }
  .main { display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .title { gap: 10px; min-height: 36px; }
  .cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 3fr) minmax(340px, 2fr); gap: 16px; }
  .advanced .cols { grid-template-columns: minmax(0, 1fr) minmax(400px, 1fr); }
  .left, .right { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 14px; margin: -4px; padding: 4px; }
  .left > :global(*), .right > :global(*) { flex: none; }
  .picture { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .pic { position: relative; user-select: none; width: 100%; border-radius: var(--radius-s); overflow: hidden; background: #111; }
  .edit :global(.num), .edit :global(.ckey), .edit :global(.credits), .edit :global(.body) { cursor: ns-resize; }
  .area { position: absolute; border: 1.5px dashed var(--guide); pointer-events: none; }
  .grip { position: absolute; left: -1.5px; top: 100%; background: var(--guide); color: #1d1c1a; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 0 0 4px 4px; white-space: nowrap; cursor: move; pointer-events: auto; touch-action: none; }
  .grip.in { top: auto; bottom: 0; }
  .corner { position: absolute; width: 12px; height: 12px; background: var(--guide); border-radius: 2px; pointer-events: auto; touch-action: none; }
  .nw { left: -4px; top: -4px; cursor: nwse-resize; }
  .se { right: -4px; bottom: -4px; cursor: nwse-resize; }
  .connect { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
  .connect > :global(button.link) { align-self: flex-start; }

  .panel { display: flex; flex-direction: column; gap: 10px; padding: 18px 20px; }
  .panel h2 + .note { margin-top: -6px; }
  .gap { margin-top: 10px; }
  .part { border-bottom: 1px solid var(--line); padding-bottom: 5px; margin-top: 10px; }
  h3 .row { gap: 4px; }
  .size { font-weight: 700; }
  .bigA { font-size: 20px; }
  .places { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .tile { flex-direction: column; gap: 6px; padding: 10px 6px; font-size: 13px; }
  .tile.on { background: var(--accent-soft); border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
  .mini { position: relative; width: 56px; height: 30px; background: #1d1c1a; border-radius: 4px; overflow: hidden; }
  .mini i { position: absolute; background: var(--accent); border-radius: 2px; }
  .more { background: var(--panel-2); border-color: var(--panel-2); text-align: left; padding: 11px 14px; margin-top: 8px; }
  .more strong, .more .fine { display: block; }
  .more .fine { font-weight: 400; }
  .langbox { border: 1px solid var(--line); border-radius: var(--radius); padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
  .style { gap: 10px; }
  .style select { width: 118px; flex: none; }
  .it { border: 1px solid var(--line-strong); }
  .it.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-dark); }
  .numbers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .numbers.two { grid-template-columns: 1fr 1fr; }
  .foot { padding: 12px 18px; gap: 10px; flex: none; }
  .foot > :global(svg) { color: var(--accent-ink); flex: none; }
  .foot button { flex: none; }

  /* The picture stays in place while the settings scroll under it. */
  .narrow.one { padding: 12px; }
  .narrow .cols, .narrow.advanced .cols { display: flex; flex-direction: column; gap: 12px; }
  .narrow .left { flex: none; overflow: visible; display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
  .narrow .right { flex: 1; }
  .narrow .picture { max-width: 460px; padding: 10px; }
  .narrow .foot { padding: 10px 12px; }
  @media (max-width: 599px) {
    .foot .note { font-size: 12px; }
    .numbers { grid-template-columns: 1fr 1fr; }
    .style { flex-wrap: wrap; }
  }
</style>
