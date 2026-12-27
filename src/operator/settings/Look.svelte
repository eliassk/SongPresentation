<script lang="ts">
  import { onDestroy } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import { app, guard, link, toast } from '../store.svelte';
  import { fetchTemplate, loadFonts } from '../../shared/templates.svelte';
  import { saveAs } from '../events/file.svelte';
  import { ENTER, EXIT, FEEL, HOW, IDLE, LINES, listChanges, LOOK_FIELDS, ORDER, PLACE, SPOTS, UP_DOWN, WEIGHTS } from './changes';
  import { sampleNotes, samplePoem } from './sample';
  import Stage from '../../display/Stage.svelte';
  import Outline from './Outline.svelte';
  import Changes from './Changes.svelte';
  import Setting from '../ui/Setting.svelte';
  import Switch from '../ui/Switch.svelte';
  import Range from '../ui/Range.svelte';
  import Color from '../ui/Color.svelte';
  import Seg from '../ui/Seg.svelte';
  import Back from '@lucide/svelte/icons/arrow-left';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Eye from '@lucide/svelte/icons/eye';
  import Type from '@lucide/svelte/icons/type';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Move from '@lucide/svelte/icons/move';
  import In from '@lucide/svelte/icons/log-in';
  import Out from '@lucide/svelte/icons/log-out';
  import Picture from '@lucide/svelte/icons/image';
  import type { Layout } from '../../shared/types';

  let { id, narrow, onclose }: { id: string; narrow: boolean; onclose: () => void } = $props();
  let st = $derived(app.state!);
  // Edits stay here until saved, so the wall never changes by accident.
  let draft = $state<Layout | null>(null);
  let saved = $state.raw<Layout | null>(null);
  // svelte-ignore state_referenced_locally
  fetchTemplate(id)
    .then((l) => {
      saved = l;
      draft = structuredClone(l);
      loadFonts(l.fonts);
    })
    .catch((e) => {
      toast(t('Could not open the look'), t(e.message), true);
      onclose();
    });
  let dirty = $derived(!!draft && JSON.stringify($state.snapshot(draft)) !== JSON.stringify(saved));
  let changes = $derived(draft && saved ? listChanges(LOOK_FIELDS, saved, draft, t) : []);
  let uses = $derived(Object.entries(st.songLayouts).filter(([song, l]) => l === id && app.byId.has(song)).length);
  let wall = $derived(st.profiles.find((p) => p.useLayouts) ?? st.profiles.find((p) => p.mode !== 'confidence') ?? st.profiles[0]);

  const canLeave = () => !dirty || confirm(t('Leave without saving? The changes are lost.'));
  guard.leave = canLeave;
  onDestroy(() => {
    if (guard.leave === canLeave) guard.leave = null;
  });
  function leave() {
    if (!canLeave()) return;
    guard.leave = null;
    onclose();
  }
  function save() {
    const l = $state.snapshot(draft) as Layout;
    link.send('layoutSave', { layout: l });
    saved = l;
  }
  function remove() {
    if (!confirm(uses ? t('Delete “{name}”? The songs that use it go back to the standard look.', { name: saved!.name }) : t('Delete “{name}”?', { name: saved!.name }))) return;
    link.send('layoutDelete', { id });
    guard.leave = null;
    onclose();
  }
  async function saveFile() {
    saveAs(saved!.name + '.ledtemplate.json', await (await fetch(`/api/templates/${encodeURIComponent(id)}?file`)).blob());
  }

  let scenePick: HTMLInputElement;
  let fontPick: HTMLInputElement;
  async function setScene() {
    const f = scenePick.files?.[0];
    if (f && draft) draft.scene = await f.text();
    scenePick.value = '';
  }
  function addFont() {
    const f = fontPick.files?.[0];
    fontPick.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (!draft) return;
      const family = f.name.replace(/\.\w+$/, '').replace(/[^\p{L}\d -]/gu, ' ');
      const src = String(reader.result).replace(/^data:[^,]*,/, 'data:font/woff2;base64,');
      draft.fonts = [...(draft.fonts ?? []), { family, weight: 'normal', range: '', src }];
      draft.font = `'${family}', sans-serif`;
      loadFonts($state.snapshot(draft.fonts));
    };
    reader.readAsDataURL(f);
  }
  const FONTS = [["'Inter Variable', 'Segoe UI', Arial, sans-serif", 'Inter'], ['Georgia, serif', 'Georgia'], ['Arial, sans-serif', 'Arial']];
  const fontName = (f: string) => FONTS.find(([v]) => v === f)?.[1] ?? f.split(',')[0].replace(/'/g, '');
  // The look's own fonts first. A font from a file stays in the list even when it is none of these.
  let fonts = $derived.by(() => {
    if (!draft) return FONTS;
    const own = [...new Set((draft.fonts ?? []).map((f) => f.family))].map((f) => [draft!.font.startsWith(`'${f}'`) ? draft!.font : `'${f}', sans-serif`, f]);
    const all = [...own, ...FONTS];
    return all.some(([v]) => v === draft!.font) ? all : [[draft.font, fontName(draft.font)], ...all];
  });

  const GROUPS = {
    text: ['Text', Type, 'Replaces the text settings of the LED wall for songs and poems with this look.', '.stage .body .inner', 'Text'],
    effects: ['Effects', Sparkles, 'Makes the text easier to read, or more festive.', '.stage .body .inner', 'Around the letters'],
    position: ['Position', Move, 'Where the text stands on the LED wall.', '.slide', 'Text area'],
    enter: ['Text comes in', In, 'The movement when a new verse appears.', '.stage .body .inner', 'Text'],
    leave: ['Text stands and leaves', Out, 'Movement during the verse and before the next one.', '.stage .body .inner', 'Text'],
    back: ['Name and background', Picture, 'What stands above and behind the text.', '.name', 'Name above the text'],
  } as const;
  type Group = keyof typeof GROUPS;
  const groups = Object.keys(GROUPS) as Group[];
  let group = $state<Group>('text');
  const nameOf = (options: readonly (readonly [unknown, string])[], v: unknown) => t(options.find(([x]) => x === v)?.[1] ?? '');
  let spot = $derived(draft?.place === 'custom' ? (SPOTS.find(([, x, y, w, h]) => draft!.x === x && draft!.y === y && draft!.w === w && draft!.h === h)?.[0] ?? '') : '');
  function summary(g: Group, l: Layout): string {
    const list = (...x: (string | false | 0)[]) => x.filter(Boolean).join(', ') || t('None');
    if (g === 'text') return list(fontName(l.font), !!l.weight && nameOf(WEIGHTS, l.weight), l.italic && t('Italic'));
    if (g === 'effects') return list(l.outline && t('Outline'), l.shadow && t('Shadow'), l.glow && t('Glow'), l.box && t('Panel'));
    if (g === 'position') return l.place === 'display' ? t('Same as the screen') : t(spot || 'Own place');
    if (g === 'enter') return l.textAnimation === 'none' ? t('No movement') : list(nameOf(HOW, l.textAnimation), nameOf(ENTER, l.animStyle));
    if (g === 'leave') return list(l.idle !== 'none' && nameOf(IDLE, l.idle), l.textAnimation !== 'none' && l.exitStyle !== 'none' && nameOf(EXIT, l.exitStyle));
    return list(l.nameFromNote && t('Name shown'), l.scene ? t('Moving scene') : l.background ? t('Painted') : t('See-through'));
  }

  let replay = $state(0);
  let verse = $state(0);
  let pic = $state<HTMLDivElement>();
  let nameInput = $state<HTMLInputElement>();
  function moveTo([, x, y, w, h, textAlign, align]: (typeof SPOTS)[number]) {
    Object.assign(draft!, { place: 'custom', x, y, w, h, textAlign, align });
  }
  const NUMBERS = [['From left', 'x', 0], ['From top', 'y', 0], ['Width', 'w', 10], ['Height', 'h', 10]] as const;
  // "letters" and the like change the words of these labels.
  let each = $derived(({ all: 'It takes', lines: 'Each line takes', words: 'Each word takes', letters: 'Each letter takes' } as Record<string, string>)[draft?.textAnimation ?? ''] ?? 'It takes');
</script>

<input type="file" accept=".html,.svg" hidden bind:this={scenePick} onchange={setScene} />
<input type="file" accept=".woff2,.woff,.ttf,.otf" hidden bind:this={fontPick} onchange={addFont} />

{#snippet pick(value: string, options: readonly (readonly [string, string])[], label: string, set: (v: string) => void)}
  <select {value} aria-label={t(label)} onchange={(e) => set(e.currentTarget.value)}>{#each options as [v, name]}<option value={v}>{t(name)}</option>{/each}</select>
{/snippet}

{#if draft && saved}
  <div class="one" class:narrow>
    {#if !narrow}
      <nav class="card menu" aria-label={t('LED looks')}>
        <button class="link back" onclick={leave}><Back size={16} /> {t('Back to LED looks')}</button>
        {#each groups as g (g)}
          {@const Icon = GROUPS[g][1]}
          <button class="plain" class:on={group === g} aria-current={group === g} onclick={() => (group = g)}><Icon size={18} /><span class="grow"><strong>{t(GROUPS[g][0])}</strong><span class="fine ellipsis">{summary(g, draft)}</span></span></button>
        {/each}
      </nav>
    {/if}
    <div class="main">
      <div class="row title">
        {#if narrow}<button class="icon" title={t('Back')} aria-label={t('Back')} onclick={leave}><Back size={18} /></button>{/if}
        <input class="lookname" bind:this={nameInput} bind:value={draft.name} aria-label={t('Name')} size={Math.max(6, draft.name.length)} />
        <button class="icon" title={t('Rename')} aria-label={t('Rename')} onclick={() => nameInput?.select()}><Pencil size={16} /></button>
        {#if uses && !narrow}<span class="badge info">{t('Used by songs and poems: {n}', { n: uses })}</span>{/if}
        <span class="grow"></span>
        {#if narrow}<select bind:value={group} aria-label={t('Settings')}>{#each groups as g (g)}<option value={g}>{t(GROUPS[g][0])}</option>{/each}</select>
        {:else}<button disabled={dirty} title={dirty ? t('Save the look first') : ''} onclick={saveFile}>{t('Save to file')}</button>{/if}
        <button class="danger" onclick={remove}>{narrow ? t('Delete') : t('Delete look')}</button>
      </div>
      <div class="cols">
        <div class="left">
          <section class="card picture">
            <div class="pic" bind:this={pic} style:aspect-ratio="{wall.width} / {wall.height}">
              {#key `${replay}:${draft.textAnimation}:${draft.animStyle}:${draft.easing}:${draft.order}`}
                <Stage slideIndex={verse} profile={{ ...wall, mode: 'audience', useLayouts: true }} layout={draft} song={samplePoem} notes={sampleNotes} checker />
              {/key}
              <Outline root={pic} selector={GROUPS[group][3]} label={GROUPS[group][4]} />
            </div>
            <div class="row"><button class="small" onclick={() => { verse = 0; replay++; }}>{t('Play again')}</button><button class="small" onclick={() => (verse = 1 - verse)}>{t('Next verse')}</button><span class="fine">{t('Sample poem, not on the wall')}</span></div>
          </section>
          <Changes title={t('Changed, not saved yet')} {changes} />
        </div>
        <div class="right"><section class="card pad panel">
          <h2>{t(GROUPS[group][0])}</h2><p class="note">{t(GROUPS[group][2])}</p>
          {#if group === 'text'}
            <Setting label="Typeface"><select bind:value={draft.font} aria-label={t('Typeface')}>{#each fonts as [v, name]}<option value={v}>{name}</option>{/each}</select><button class="link" onclick={() => fontPick.click()}>{t('Add font')}</button></Setting>
            <Setting label="Weight"><select bind:value={draft.weight} aria-label={t('Weight')}><option value={0}>{t('Same as the screen')}</option>{#each WEIGHTS as [v, name]}<option value={v}>{t(name)}</option>{/each}</select></Setting>
            <Setting label="Italic"><Switch label={t('Italic')} bind:checked={draft.italic} /></Setting>
            <Setting label="CAPITALS"><Switch label={t('CAPITALS')} bind:checked={draft.uppercase} /></Setting>
            <Setting label="Own text size" sub="Off: the size of the LED wall" info="The largest size for this look. Long verses still get smaller so they fit."><Switch label={t('Own text size')} checked={!!draft.textSize} onchange={(on) => (draft!.textSize = on ? saved!.textSize || 72 : 0)} /></Setting>
            {#if draft.textSize}<Setting label="Size" indent><Range label={t('Size')} min={16} max={200} unit=" px" bind:value={draft.textSize} /></Setting>{/if}
            <Setting label="Own line spacing" sub="Off: the spacing of the LED wall"><Switch label={t('Own line spacing')} checked={!!draft.lineHeight} onchange={(on) => (draft!.lineHeight = on ? saved!.lineHeight || 145 : 0)} /></Setting>
            {#if draft.lineHeight}<Setting label="Space between lines" indent><Range label={t('Space between lines')} min={90} max={220} step={5} unit="%" bind:value={draft.lineHeight} /></Setting>{/if}
            <Setting label="Letter spacing"><Range label={t('Letter spacing')} min={0} max={30} bind:value={draft.letterSpacing} /></Setting>
            <Setting label="Colour"><Color label={t('Colour')} value={draft.textColor} onchange={(v) => (draft!.textColor = v)} /></Setting>
            <Setting label="Second language colour"><Color label={t('Second language colour')} value={draft.secondaryColor} onchange={(v) => (draft!.secondaryColor = v)} /></Setting>
          {:else if group === 'effects'}
            <Setting label="Outline"><Range label={t('Outline')} min={0} max={12} unit=" px" bind:value={draft.outline} /></Setting>
            {#if draft.outline}<Setting label="Outline colour" indent><Color label={t('Outline colour')} value={draft.outlineColor} onchange={(v) => (draft!.outlineColor = v)} /></Setting>{/if}
            <Setting label="Shadow"><Range label={t('Shadow')} min={0} max={100} unit="%" bind:value={draft.shadow} /></Setting>
            <Setting label="Glow" info="A soft light around the letters. Good on dark backgrounds."><Range label={t('Glow')} min={0} max={100} unit="%" bind:value={draft.glow} /></Setting>
            {#if draft.glow}<Setting label="Glow colour" indent><Color label={t('Glow colour')} value={draft.glowColor} onchange={(v) => (draft!.glowColor = v)} /></Setting>{/if}
            <Setting label="Panel behind text" info="A coloured area behind the text, so it stays easy to read over a picture or a moving scene."><Range label={t('Panel behind text')} min={0} max={100} unit="%" bind:value={draft.box} /></Setting>
            {#if draft.box}
              <Setting label="Panel colour" indent><Color label={t('Panel colour')} value={draft.boxColor} onchange={(v) => (draft!.boxColor = v)} /></Setting>
              <Setting label="Round corners" indent><Range label={t('Round corners')} min={0} max={80} unit=" px" bind:value={draft.boxRadius} /></Setting>
            {/if}
          {:else if group === 'position'}
            <Setting label="Place" info="Same as the screen: the text stands where the LED wall settings put it. Own place: this look decides."><Seg label={t('Place')} options={PLACE} value={draft.place} onchange={(v) => (draft!.place = v)} /></Setting>
            {#if draft.place === 'custom'}
              <div class="spots">{#each SPOTS as s (s[0])}<button class="tile" class:on={spot === s[0]} aria-pressed={spot === s[0]} onclick={() => moveTo(s)}><span class="mini"><i style="left:{s[1]}%;top:{s[2]}%;width:{s[3]}%;height:{s[4]}%"></i></span>{t(s[0])}</button>{/each}</div>
              <div class="numbers">{#each NUMBERS as [name, k, min]}<label class="field">{t(name)}, %<input type="number" {min} max="100" value={draft[k]} onchange={(e) => (draft![k] = Math.round(Math.min(100, Math.max(min, +e.currentTarget.value || 0))))} /></label>{/each}</div>
            {:else}<Setting label="Text starts at" sub="Lower it when something hangs at the top"><Range label={t('Text starts at')} min={0} max={60} unit="%" bind:value={draft.top} /></Setting>{/if}
            <Setting label="Lines start"><Seg label={t('Lines start')} options={LINES} value={draft.textAlign} onchange={(v) => (draft!.textAlign = v)} /></Setting>
            <Setting label="Up and down"><Seg label={t('Up and down')} options={UP_DOWN} value={draft.align} onchange={(v) => (draft!.align = v)} /></Setting>
          {:else if group === 'enter'}
            <Setting label="How">{@render pick(draft.textAnimation, HOW, 'How', (v) => (draft!.textAnimation = v as Layout['textAnimation']))}</Setting>
            {#if draft.textAnimation !== 'none'}
              <Setting label="Effect">{@render pick(draft.animStyle, ENTER, 'Effect', (v) => (draft!.animStyle = v as Layout['animStyle']))}</Setting>
              {#if draft.animStyle !== 'fade'}<Setting label="Strength" info="How far the text moves or how much it grows. 100% is normal."><Range label={t('Strength')} min={10} max={300} step={10} unit="%" bind:value={draft.animAmount} /></Setting>{/if}
              <Setting label="Feel" info="Smooth slows down at the end. Bounce goes a little too far and comes back. Soft starts and ends slowly. Even keeps one speed."><Seg label={t('Feel')} options={FEEL} value={draft.easing} onchange={(v) => (draft!.easing = v)} /></Setting>
              <h3 class="part">{t('Timing')}</h3>
              {#if draft.textAnimation !== 'all'}
                <Setting label="Order"><Seg label={t('Order')} options={ORDER} value={draft.order} onchange={(v) => (draft!.order = v)} /></Setting>
                <Setting label="Wait between words" info="The next word starts this long after the one before. Lines wait longer, letters shorter."><Range label={t('Wait between words')} min={0} max={1000} step={10} unit=" ms" bind:value={draft.pace} /></Setting>
              {/if}
              <Setting label={each}><Range label={t(each)} min={100} max={5000} step={100} unit=" ms" bind:value={draft.animMs} /></Setting>
              <Setting label="Start after"><Range label={t('Start after')} min={0} max={5000} step={50} unit=" ms" bind:value={draft.startDelay} /></Setting>
            {/if}
          {:else if group === 'leave'}
            <h3 class="part">{t('While the text stands')}</h3>
            <Setting label="Movement">{@render pick(draft.idle, IDLE, 'Movement', (v) => (draft!.idle = v as Layout['idle']))}</Setting>
            {#if draft.idle !== 'none'}
              <Setting label="Strength" info="How much the text moves while people read it. Keep it low for long verses." indent><Range label={t('Strength')} min={10} max={300} step={10} unit="%" bind:value={draft.idleAmount} /></Setting>
              <Setting label="One round takes" info="How long one movement takes before it starts again. Longer is calmer." indent><Range label={t('One round takes')} min={500} max={10000} step={100} unit=" ms" bind:value={draft.idleMs} /></Setting>
            {/if}
            <h3 class="part">{t('When the verse leaves')}</h3>
            {#if draft.textAnimation === 'none'}<p class="note">{t('Works only when the text also comes in with a movement.')} <button class="link" onclick={() => (group = 'enter')}>{t('Text comes in')}</button></p>
            {:else}
              <Setting label="Effect" sub="Plays when the next verse comes">{@render pick(draft.exitStyle, EXIT, 'Effect', (v) => (draft!.exitStyle = v as Layout['exitStyle']))}</Setting>
              {#if draft.exitStyle !== 'none'}<Setting label="It takes" indent><Range label={t('It takes')} min={100} max={2000} step={50} unit=" ms" bind:value={draft.exitMs} /></Setting>{/if}
            {/if}
          {:else}
            <h3 class="part">{t('Name above the text')}</h3>
            <Setting label="Show the name" sub="From the verse note, only for items without a number" info="Shows the verse note above the text, like the name of the child who reads. It stays until a verse with a new note. Songs with a number never show it."><Switch label={t('Show the name')} bind:checked={draft.nameFromNote} /></Setting>
            <Setting label="Size" indent><Range label={t('Size')} min={40} max={250} step={5} unit="%" bind:value={draft.nameSize} /></Setting>
            <Setting label="Colour" indent><Color label={t('Colour')} value={draft.nameColor} onchange={(v) => (draft!.nameColor = v)} /></Setting>
            <h3 class="part">{t('Background')}</h3>
            <Setting label="Paint the background" sub="Off: see-through, for a background from the mixer" info="Off: the background is see-through, so the mixer can put its own picture behind the text."><Switch label={t('Paint the background')} bind:checked={draft.background} /></Setting>
            {#if draft.background}
              <Setting label="Colour at the top" indent><Color label={t('Colour at the top')} value={draft.colorTop} onchange={(v) => (draft!.colorTop = v)} /></Setting>
              <Setting label="Colour at the bottom" indent><Color label={t('Colour at the bottom')} value={draft.colorBottom} onchange={(v) => (draft!.colorBottom = v)} /></Setting>
            {/if}
            <Setting label="Moving scene" sub="An HTML or SVG file drawn behind the text" info="A file with a moving picture, drawn behind the text. It works without internet."><button onclick={() => scenePick.click()}>{draft.scene ? t('Replace the file') : t('Add a scene file')}</button>{#if draft.scene}<button class="link danger" onclick={() => (draft!.scene = '')}>{t('Remove')}</button>{/if}</Setting>
          {/if}
        </section></div>
      </div>
      <div class="card row foot">
        <Eye size={18} /><strong class="grow">{dirty ? t('This is a preview. Songs still use the saved look.') : t('Saved. Songs use this look.')}</strong>
        <button disabled={!dirty} onclick={() => (draft = structuredClone(saved))}>{t('Discard')}</button>
        <button class="primary" disabled={!dirty || !draft.name.trim()} onclick={save}>{t('Save look')}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .one { height: 100%; padding: 16px; display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 20px; }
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
  .title { gap: 8px; min-height: 36px; }
  .lookname { font-size: 20px; font-weight: 700; border-color: transparent; background: none; padding: 2px 6px; margin-left: -6px; min-width: 0; max-width: 40%; }
  .cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(400px, 1fr); gap: 16px; }
  .left, .right { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 14px; margin: -4px; padding: 4px; }
  .left > :global(*), .right > :global(*) { flex: none; }
  .picture { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .picture button { flex: none; }
  .pic { position: relative; width: 100%; border-radius: var(--radius-s); overflow: hidden; background: #111; }
  .panel { display: flex; flex-direction: column; gap: 10px; padding: 18px 20px; }
  .panel h2 + .note { margin-top: -6px; }
  .part { border-bottom: 1px solid var(--line); padding-bottom: 5px; margin-top: 8px; }
  .spots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .tile { flex-direction: column; gap: 6px; padding: 10px 6px; font-size: 13px; }
  .tile.on { background: var(--accent-soft); border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
  .mini { position: relative; width: 56px; height: 30px; background: #1d1c1a; border-radius: 4px; overflow: hidden; }
  .mini i { position: absolute; background: var(--accent); border-radius: 2px; }
  .numbers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .foot { padding: 12px 18px; gap: 10px; flex: none; }
  .foot > :global(svg) { color: var(--accent-ink); flex: none; }
  .foot button { flex: none; }
  .narrow.one { padding: 12px; grid-template-columns: minmax(0, 1fr); }
  .narrow .cols { display: flex; flex-direction: column; gap: 12px; }
  .narrow .left { flex: none; overflow: visible; display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
  .narrow .right { flex: 1; }
  .narrow .picture { max-width: 460px; padding: 10px; }
  @media (max-width: 599px) {
    .title { flex-wrap: wrap; }
    .lookname { max-width: 60%; }
    .numbers { grid-template-columns: 1fr 1fr; }
  }
</style>
