<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../shared/i18n.svelte';
  import { app, link } from './store.svelte';
  import { fetchTemplate, loadFonts } from '../shared/templates.svelte';
  import Stage from '../display/Stage.svelte';
  import type { Layout, Song } from '../shared/types';
  import Plus from '@lucide/svelte/icons/plus';
  import Check from '@lucide/svelte/icons/check';
  import Play from '@lucide/svelte/icons/play';
  import Upload from '@lucide/svelte/icons/upload';
  import Download from '@lucide/svelte/icons/download';
  import Trash from '@lucide/svelte/icons/trash-2';

  let st = $derived(app.state!);
  // Edits stay in the draft until saved, so the wall never changes by accident.
  let draft = $state<Layout | null>(null);
  let savedJson = $state('');
  let dirty = $derived(!!draft && JSON.stringify(draft) !== savedJson);
  let replay = $state(0);
  let verse = $state(0);
  let msg = $state('');
  let filePick: HTMLInputElement;
  let scenePick = $state<HTMLInputElement>();
  let fontPick = $state<HTMLInputElement>();
  const uses = (id: string) => Object.values(st.songLayouts).filter((x) => x === id).length;

  function show(l: Layout) {
    draft = l;
    savedJson = JSON.stringify(l);
    loadFonts(l.fonts);
  }
  async function open(id: string) {
    try {
      show(await fetchTemplate(id));
    } catch (e) {
      msg = t((e as Error).message);
    }
  }
  const first = untrack(() => app.state!.layouts[0]);
  if (first) open(first.id);

  const canLeave = () => !dirty || confirm(t('Discard unsaved changes?'));
  function pick(id: string) {
    if (id !== draft?.id && canLeave()) open(id);
  }
  async function add() {
    if (!canLeave()) return;
    const id = 'template-' + Math.random().toString(36).slice(2, 10);
    const template = draft ? { ...($state.snapshot(draft) as Layout), id, name: `${draft.name} (2)` } : { id, name: t('LED template') };
    // The server fills in the defaults.
    const res = await fetch('/api/templates', { method: 'POST', body: JSON.stringify({ file: { format: 'songpresentation-template', version: 1, template } }) });
    const data = await res.json();
    if (res.ok) show(data);
    else msg = t(data.error);
  }
  function save() {
    if (!draft) return;
    link.send('layoutSave', { layout: $state.snapshot(draft) });
    savedJson = JSON.stringify(draft);
  }
  function remove() {
    if (!draft || !confirm(t('Delete “{name}”?', { name: draft.name }))) return;
    const id = draft.id;
    link.send('layoutDelete', { id });
    draft = null;
    const next = st.layouts.find((l) => l.id !== id);
    if (next) open(next.id);
  }

  async function importFile() {
    const file = filePick.files?.[0];
    filePick.value = '';
    if (!file || !canLeave()) return;
    msg = '';
    try {
      const body = { file: JSON.parse(await file.text()), replace: false };
      const post = () => fetch('/api/templates', { method: 'POST', body: JSON.stringify(body) });
      let res = await post();
      if (res.status === 409) {
        if (!confirm(t('Replace the template “{name}” on this computer?', { name: (await res.json()).name }))) return;
        body.replace = true;
        res = await post();
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      show(data);
      msg = t('Imported “{name}”.', { name: data.name });
    } catch (e) {
      msg = t(e instanceof SyntaxError ? 'This is not a template file.' : (e as Error).message);
    }
  }
  async function exportFile() {
    if (!draft) return;
    const name = draft.name;
    const blob = await (await fetch(`/api/templates/${encodeURIComponent(draft.id)}?file`)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name.replace(/[\\/:*?"<>|]+/g, '-') + '.ledtemplate.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
  }
  async function setScene() {
    const file = scenePick?.files?.[0];
    if (file && draft) draft.scene = await file.text();
    if (scenePick) scenePick.value = '';
  }
  function addFont() {
    const file = fontPick?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (!draft) return;
      const family = file.name.replace(/\.\w+$/, '').replace(/[^\p{L}\d -]/gu, ' ');
      const src = String(reader.result).replace(/^data:[^,]*,/, 'data:font/woff2;base64,');
      draft.fonts = [...(draft.fonts ?? []), { family, weight: 'normal', range: '', src }];
      draft.font = `'${family}', sans-serif`;
      loadFonts($state.snapshot(draft.fonts));
    };
    reader.readAsDataURL(file);
    fontPick!.value = '';
  }

  const FONTS = [
    ["'Inter Variable', 'Segoe UI', Arial, sans-serif", 'Inter'],
    ['Georgia, serif', 'Georgia'],
    ['Arial, sans-serif', 'Arial'],
  ];
  // The template's own fonts first. An imported font value stays selectable even when it is none of these.
  let fontChoices = $derived.by(() => {
    if (!draft) return FONTS;
    const own = [...new Set((draft.fonts ?? []).map((f) => f.family))].map((f) => [draft!.font.startsWith(`'${f}'`) ? draft!.font : `'${f}', sans-serif`, f]);
    const all = [...own, ...FONTS];
    return all.some(([v]) => v === draft!.font) ? all : [[draft.font, draft.font.split(',')[0].replace(/'/g, '')], ...all];
  });
  type FieldOf<T> = { [K in keyof Layout]-?: Layout[K] extends T ? K : never }[keyof Layout];
  type NumberField = FieldOf<number>;
  type ColorField = 'colorTop' | 'colorBottom' | 'textColor' | 'secondaryColor' | 'nameColor' | 'outlineColor' | 'glowColor' | 'boxColor';
  const OPTIONS = {
    textAnimation: [['none', 'None'], ['all', 'All at once'], ['lines', 'Line by line'], ['words', 'Word by word'], ['letters', 'Letter by letter']],
    animStyle: [['rise', 'From below'], ['drop', 'From above'], ['left', 'From left'], ['right', 'From right'], ['fade', 'Fade in'], ['zoom', 'Zoom'], ['shrink', 'From large'], ['blur', 'From blur'], ['flip', 'Flip'], ['spin', 'Spin']],
    exitStyle: [['none', 'None'], ['rise', 'Down'], ['drop', 'Up'], ['left', 'To the left'], ['right', 'To the right'], ['fade', 'Fade out'], ['zoom', 'Shrink'], ['shrink', 'Grow'], ['blur', 'Blur'], ['flip', 'Flip'], ['spin', 'Spin']],
    easing: [['smooth', 'Smooth'], ['bounce', 'Bounce'], ['soft', 'Soft'], ['even', 'Even']],
    order: [['forward', 'In order'], ['reverse', 'Backwards'], ['random', 'Random']],
    idle: [['none', 'None'], ['breathe', 'Breathe'], ['float', 'Float'], ['sway', 'Sway'], ['pulse', 'Pulse']],
    place: [['display', 'Display text area'], ['custom', 'Custom']],
    textAlign: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']],
    align: [['top', 'Top'], ['center', 'Center'], ['bottom', 'Bottom']],
  } as const;
  const WEIGHTS = [[0, 'As display'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Heavy']] as const;
  // Quick positions: x, y, width, height in %, then text alignment.
  const SPOTS = [
    ['Top left', 2, 4, 45, 60, 'left', 'top'],
    ['Top right', 53, 4, 45, 60, 'right', 'top'],
    ['Middle', 15, 15, 70, 60, 'center', 'center'],
    ['Bottom left', 2, 50, 45, 46, 'left', 'bottom'],
    ['Bottom right', 53, 50, 45, 46, 'right', 'bottom'],
    ['Bottom strip', 5, 70, 90, 27, 'center', 'bottom'],
  ] as const;
  function moveTo([, x, y, w, h, textAlign, align]: (typeof SPOTS)[number]) {
    Object.assign(draft!, { x, y, w, h, textAlign, align });
  }

  let wall = $derived(st.profiles.find((p) => p.useLayouts) ?? st.profiles.find((p) => p.mode !== 'confidence') ?? st.profiles[0]);
  const sample: Song = {
    id: 'sample-poem',
    header: 'title',
    title: { pl: 'Wierszyk' },
    order: ['1', '2'],
    lyrics: { pl: { 1: ['Cicho pada biały śnieg,', 'gwiazdka mruga z nieba,', 'mały Jezus dziś się śmieje,', 'więcej nam nie trzeba.'], 2: ['Dzwonią dzwonki, sanki mkną,', 'radość w każdym domu.'] } },
  };
  const sampleNotes = { 1: { text: 'Zosia', marks: {} } };
</script>

{#snippet slider(label: string, field: NumberField, min: number, max: number, unit: string, step = 1)}
  <label class="field">
    <span>{t(label)}</span>
    <span class="slide"><input type="range" {min} {max} {step} bind:value={draft![field]} /><output class="num">{draft![field]}{unit}</output></span>
  </label>
{/snippet}

{#snippet color(label: string, field: ColorField)}
  <label class="field"><span>{t(label)}</span><input type="color" bind:value={draft![field]} /></label>
{/snippet}

{#snippet choice(label: string, field: keyof typeof OPTIONS)}
  <div class="field">
    <span>{t(label)}</span>
    <div class="seg">
      {#each OPTIONS[field] as [value, name]}
        <button class:sel={draft![field] === value} aria-pressed={draft![field] === value} onclick={() => ((draft as any)[field] = value)}>{t(name)}</button>
      {/each}
    </div>
  </div>
{/snippet}

<div class="layouts">
  <aside class="card">
    <div class="row"><h2 class="grow">{t('LED templates')}</h2><button title={t('Duplicate the selected template')} onclick={add}><Plus size={14} /> {t('New')}</button></div>
    <button onclick={() => filePick.click()}><Upload size={14} /> {t('Import template')}</button>
    <input type="file" accept=".json" hidden bind:this={filePick} onchange={importFile} />
    {#if msg}<p class="muted hint" role="status">{msg}</p>{/if}
    {#each st.layouts as l (l.id)}
      <button class="item" class:sel={l.id === draft?.id} onclick={() => pick(l.id)}>
        <span class="swatch" style:background="{l.background ? `linear-gradient(${l.colorTop}, ${l.colorBottom})` : 'repeating-conic-gradient(#bbb 0 25%, #eee 0 50%) 0 0 / 8px 8px'}"></span>
        <span class="grow">{l.name}</span>
        <span class="muted num" title={t('Songs using this template')}>{uses(l.id) || ''}</span>
      </button>
    {/each}
    <p class="muted hint">{t('Every song uses the standard template. Pick another one for a song in the Live or Songs tab and it is remembered.')}</p>
  </aside>

  {#if draft}
    <section>
      <div class="row">
        <input class="grow name" bind:value={draft.name} aria-label={t('Template name')} />
        <button onclick={() => (verse = 1 - verse)}>{t('Next verse')}</button>
        <button onclick={() => replay++}><Play size={14} /> {t('Replay')}</button>
        <button class="primary" disabled={!dirty} onclick={save}><Check size={14} /> {t('Save')}</button>
        <button disabled={dirty} title={t('Save the template to a file')} onclick={exportFile}><Download size={14} /> {t('Export')}</button>
        <button class="danger" onclick={remove}><Trash size={14} /> {t('Delete')}</button>
      </div>
      <div class="preview" style:aspect-ratio="{wall.width} / {wall.height}">
        {#key `${replay}:${draft.id}:${draft.textAnimation}:${draft.animStyle}:${draft.easing}:${draft.order}`}
          <Stage slideIndex={verse} profile={{ ...wall, mode: 'audience', useLayouts: true }} layout={draft} song={sample} notes={sampleNotes} checker />
        {/key}
      </div>
      <input type="file" accept=".html,.svg" hidden bind:this={scenePick} onchange={setScene} />
      <input type="file" accept=".woff2,.woff,.ttf,.otf" hidden bind:this={fontPick} onchange={addFont} />
      <div class="settings"><div class="cols">
        <div class="card group">
          <h3>{t('Text')}</h3>
          <div class="field"><span>{t('Typeface')}</span><div class="row"><select class="grow" bind:value={draft.font} aria-label={t('Typeface')}>{#each fontChoices as [value, name]}<option {value}>{name}</option>{/each}</select><button class="small" onclick={() => fontPick?.click()}>{t('Add font…')}</button></div></div>
          <label class="field"><span>{t('Weight')}</span><select bind:value={draft.weight}>{#each WEIGHTS as [value, name]}<option {value}>{t(name)}</option>{/each}</select></label>
          <div class="field"><span>{t('Style')}</span><div class="seg">
            <button class:sel={draft.italic} aria-pressed={draft.italic} onclick={() => (draft!.italic = !draft!.italic)}>{t('Italic')}</button>
            <button class:sel={draft.uppercase} aria-pressed={draft.uppercase} onclick={() => (draft!.uppercase = !draft!.uppercase)}>{t('Capitals')}</button>
          </div></div>
          <label class="check"><input type="checkbox" checked={!!draft.textSize} onchange={(e) => (draft!.textSize = e.currentTarget.checked ? 40 : 0)} /> {t('Own text size')}</label>
          {#if draft.textSize}{@render slider('Size', 'textSize', 16, 200, 'px')}{/if}
          <label class="check"><input type="checkbox" checked={!!draft.lineHeight} onchange={(e) => (draft!.lineHeight = e.currentTarget.checked ? 145 : 0)} /> {t('Own line height')}</label>
          {#if draft.lineHeight}{@render slider('Line height', 'lineHeight', 90, 220, '%', 5)}{/if}
          {@render slider('Letter spacing', 'letterSpacing', 0, 30, '')}
          {@render color('Colour', 'textColor')}
          {@render color('Second language', 'secondaryColor')}
        </div>

        <div class="card group">
          <h3>{t('Effects')}</h3>
          {@render slider('Outline', 'outline', 0, 12, 'px')}
          {#if draft.outline}{@render color('Outline colour', 'outlineColor')}{/if}
          {@render slider('Shadow', 'shadow', 0, 100, '%')}
          {@render slider('Glow', 'glow', 0, 100, '%')}
          {#if draft.glow}{@render color('Glow colour', 'glowColor')}{/if}
          {@render slider('Text panel', 'box', 0, 100, '%')}
          {#if draft.box}
            {@render color('Panel colour', 'boxColor')}
            {@render slider('Round corners', 'boxRadius', 0, 80, 'px')}
          {/if}
        </div>

        <div class="card group">
          <h3>{t('Position')}</h3>
          {@render choice('Place', 'place')}
          {#if draft.place === 'custom'}
            <div class="seg">{#each SPOTS as s}<button onclick={() => moveTo(s)}>{t(s[0])}</button>{/each}</div>
            {@render slider('Left edge', 'x', 0, 90, '%')}
            {@render slider('Top', 'y', 0, 90, '%')}
            {@render slider('Width', 'w', 10, 100, '%')}
            {@render slider('Height', 'h', 10, 100, '%')}
          {:else}
            {@render slider('Text from', 'top', 0, 60, '%')}
          {/if}
          {@render choice('Text align', 'textAlign')}
          {@render choice('Vertical', 'align')}
        </div>

        <div class="card group">
          <h3>{t('Animation')}</h3>
          {@render choice('Text animation', 'textAnimation')}
          {#if draft.textAnimation !== 'none'}
            {@render choice('Effect', 'animStyle')}
            {#if draft.animStyle !== 'fade'}{@render slider('Strength', 'animAmount', 10, 300, '%', 10)}{/if}
            {@render choice('Motion', 'easing')}
            {#if draft.textAnimation !== 'all'}
              {@render choice('Order', 'order')}
              {@render slider('Delay', 'pace', 0, 1000, 'ms', 10)}
            {/if}
            {@render slider('Duration', 'animMs', 100, 5000, 'ms', 100)}
            {@render slider('Start after', 'startDelay', 0, 5000, 'ms', 50)}
          {/if}
        </div>

        {#if draft.textAnimation !== 'none'}
          <div class="card group">
            <h3>{t('Verse leaves')} <small>{t('plays on the next verse')}</small></h3>
            {@render choice('Effect', 'exitStyle')}
            {#if draft.exitStyle !== 'none'}{@render slider('Duration', 'exitMs', 100, 2000, 'ms', 50)}{/if}
          </div>
        {/if}

        <div class="card group">
          <h3>{t('While the text stands')}</h3>
          {@render choice('Motion', 'idle')}
          {#if draft.idle !== 'none'}
            {@render slider('Strength', 'idleAmount', 10, 300, '%', 10)}
            {@render slider('Duration', 'idleMs', 500, 10000, 'ms', 100)}
          {/if}
        </div>

        <div class="card group">
          <h3>{t('Name')}</h3>
          <label class="check"><input type="checkbox" bind:checked={draft.nameFromNote} /> {t('Name above the text')} <small>{t('from the verse note, only for items without a number')}</small></label>
          {@render slider('Size', 'nameSize', 40, 250, '%', 5)}
          {@render color('Colour', 'nameColor')}
        </div>

        <div class="card group">
          <h3>{t('Background')}</h3>
          <div class="field">
            <span>{t('Scene')}</span>
            <div class="seg">
              <button title={t('HTML file drawn behind the text')} onclick={() => scenePick?.click()}>{draft.scene ? t('Replace scene…') : t('Add scene…')}</button>
              {#if draft.scene}<button onclick={() => (draft!.scene = '')}>{t('Remove')}</button>{/if}
            </div>
          </div>
          <label class="check"><input type="checkbox" bind:checked={draft.background} /> {t('Paint the background')} <small>{t('off: transparent, for a background from the mixer')}</small></label>
          {#if draft.background}
            {@render color('Top', 'colorTop')}
            {@render color('Bottom', 'colorBottom')}
          {/if}
        </div>
      </div></div>
    </section>
  {/if}
</div>

<style>
  .layouts { height: 100%; display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 16px; padding: 16px; }
  aside { padding: 14px; display: flex; flex-direction: column; gap: 4px; overflow: auto; }
  h2 { margin: 0; }
  .item { background: transparent; border-color: transparent; text-align: left; gap: 10px; padding: 8px; }
  .item.sel { background: var(--accent-soft); border-color: var(--accent-line); }
  .swatch { width: 26px; height: 18px; border-radius: 4px; flex: none; }
  .hint { font-size: 12px; margin: 10px 0 0; }
  /* The preview stays put while the settings scroll. */
  section { min-height: 0; display: flex; flex-direction: column; gap: 12px; }
  .name { font-size: 16px; font-weight: 600; }
  .preview { height: 44vh; max-width: 100%; flex: none; align-self: center; border-radius: var(--radius); overflow: hidden; background: #000; }
  .settings { flex: 1; min-height: 0; overflow: auto; }
  .cols { columns: 320px; column-gap: 12px; padding: 2px; }
  .group { break-inside: avoid; display: inline-flex; width: 100%; flex-direction: column; gap: 9px; padding: 14px 16px; margin-bottom: 12px; }
  h3 { margin: 0; font-size: 13px; font-weight: 600; }
  .small { font-size: 13px; padding: 5px 8px; white-space: nowrap; }
  .field { display: grid; grid-template-columns: 110px minmax(0, 1fr); align-items: center; gap: 10px; font-size: 13px; color: var(--text-2); }
  .field select { min-width: 0; }
  .slide { display: flex; align-items: center; gap: 8px; }
  .slide input { flex: 1; min-width: 0; }
  output { min-width: 3.6em; text-align: right; }
  .seg { display: flex; flex-wrap: wrap; gap: 4px; }
  .seg button { padding: 4px 10px; font-size: 13px; }
  .seg button.sel { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-ink); }
  .check { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13px; }
  small { color: var(--muted); }
</style>
