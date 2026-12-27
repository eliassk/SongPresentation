<script lang="ts">
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { assets } from '../shared/templates.svelte';
  import Scene from './Scene.svelte';
  import type { Layout, Move, Profile, Song, VerseNote } from '../shared/types';
  import { slideKeys, verseLabel, noteAt, isReference, defaultLangStyle, credits, metaFor, sungLanguages, layoutCss, moveCss, unitDelay } from '../shared/slides';

  let { profile, layout = null, transparent = false, nameNotes, song, slideIndex = 0, blank = false, notes, onfit }: {
    profile: Profile;
    /** Already applied to the profile. Adds the scene and the text animation. */
    layout?: Layout | null;
    transparent?: boolean;
    /** Notes to take the reader's name from. */
    nameNotes?: Record<string, VerseNote>;
    song: Song | null;
    slideIndex?: number;
    blank?: boolean;
    /** Passed only when the profile shows notes. */
    notes?: Record<string, VerseNote>;
    onfit?: (size: number) => void;
  } = $props();

  let keys = $derived(slideKeys(song));
  let key = $derived(keys.length ? keys[Math.min(slideIndex, keys.length - 1)] : null);

  const langsFor = (k: string | null) => {
    if (!song || !k) return [];
    const ls = sungLanguages(song, k, profile.languages);
    if (profile.missingLanguage === 'empty') return ls;
    return ls.filter((l) => song.lyrics[l]?.[k]?.length);
  };
  let langs = $derived(langsFor(key));

  const gridFor = (ls: string[]) => {
    const n = Math.max(ls.length, 1);
    const tracks = n === 2 ? `${profile.layout.ratio}fr ${1 - profile.layout.ratio}fr` : `repeat(${n}, 1fr)`;
    return profile.layout.mode === 'columns'
      ? `grid-template-columns:${tracks};grid-template-rows:1fr`
      : `grid-template-rows:${tracks};grid-template-columns:1fr`;
  };

  // Inside a medley the header follows the song the current verse comes from.
  let meta = $derived(song ? metaFor(song, key) : null);
  let title = $derived(
    meta ? [...new Set(profile.languages.map((l) => meta.title?.[l]).filter(Boolean))].join('  ·  ') : '',
  );
  let creditLines = $derived(meta ? credits(meta, profile.languages[0] ?? 'en') : ['', '']);
  const h = $derived(profile.header);
  // A song without an author or copyright MUST NOT show a lone verse count.
  let hasCredits = $derived(!!meta && !!(meta.author || meta.composer || meta.copyright));
  // The name stays until a later verse names someone else.
  // A numbered song MUST NOT show its notes here: they are meant for the band.
  let name = $derived.by(() => {
    if (!nameNotes || !key || meta?.number != null) return '';
    const upTo = keys.slice(0, Math.min(slideIndex, keys.length - 1) + 1);
    return upTo.map((_, i) => noteAt(nameNotes, keys, i)?.text?.trim()).filter(Boolean).pop() ?? '';
  });
  let headerStyle = $derived(meta?.header ?? 'full');
  let showIdLine = $derived(
    !!meta && (!!title || (headerStyle === 'full' && ((h.showNumber && meta.number != null) || (h.showCollection && !!meta.collectionKey)))),
  );
  let showCreditLine = $derived(!name && headerStyle === 'full' && h.showCredits && hasCredits);
  // An empty header MUST NOT take space or draw its rule.
  let showHeader = $derived(!!name || (h.show && headerStyle !== 'none' && (showIdLine || showCreditLine)));

  // The order repeats verses (a refrain). One copy is enough, unless each time has its own note.
  let measured = $derived(keys.map((_, i) => i).filter((i) => notes || keys.indexOf(keys[i]) === i));

  // One size per song: every slide is fitted off-screen, the smallest wins.
  // Per-slide fitting made the text jump between verses.
  let measure = $state<HTMLDivElement>();
  let fontSize = $state(48);
  // The lyrics wait until the song is fitted, so a new song never shows at the old size.
  let fittedFor = $state<string | null>(null);

  // A new song, or text after Blank, MUST cut in. Only verse changes inside a song fade.
  let cut = $state(true);
  // The server re-sends the live song on every change, so only a real switch counts.
  let prev: { song: string | null; blank: boolean; slide: number } = { song: null, blank: true, slide: 0 };
  $effect.pre(() => {
    const id = song?.id ?? null;
    if (id !== prev.song || (prev.blank && !blank)) {
      cut = true;
      fittedFor = null;
    } else if (slideIndex !== prev.slide) cut = false;
    prev = { song: id, blank, slide: slideIndex };
  });

  async function fit() {
    await tick();
    const t = profile.text;
    const id = song?.id ?? null;
    if (!t.autoFit) {
      fontSize = t.size;
      fittedFor = id;
      return;
    }
    // Nothing on screen (Blank or no song): keep the last size.
    if (!measure) return;
    const cols = [...measure.querySelectorAll<HTMLElement>('.inner')];
    const fits = (s: number) => {
      measure!.style.setProperty('--fs', s + 'px');
      return cols.every((c) => {
        const box = c.parentElement!;
        return c.scrollHeight <= box.clientHeight + 1 && c.scrollWidth <= box.clientWidth + 1;
      });
    };
    let lo = t.minSize;
    let hi = t.maxSize;
    if (fits(hi)) lo = hi;
    else
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
    fontSize = lo;
    fittedFor = id;
  }

  $effect(() => {
    // Re-fit when the profile or song changes. Slide changes reuse the size.
    JSON.stringify(profile);
    void song;
    void blank;
    void showHeader;
    void assets.version;
    fit();
    document.fonts?.ready.then(fit);
  });

  $effect(() => onfit?.(fontSize));

  let unit = $derived(layout?.textAnimation ?? 'none');
  let exits = $derived(!!layout && unit !== 'none' && layout.exitStyle !== 'none');
  // The next verse waits until the old one has left.
  let start = $derived(layout ? layout.startDelay + (exits && !cut ? layout.exitMs : 0) : 0);
  const delay = (k: string, l: string, n: number, w = 0, c = 0) =>
    layout ? Math.round(start + unitDelay(layout, song?.lyrics[l]?.[k] ?? [], n, w, c)) : 0;

  // Only a verse change animates out. Blank and a new song MUST cut at once.
  function leave(_: Element, { hidden }: { hidden: boolean }) {
    if (hidden || !layout || !exits || cut || blank) return { duration: 0 };
    const to = moveCss(layout.exitStyle as Move, layout.animAmount);
    return { duration: layout.exitMs, css: (p: number) => `opacity:${p};${exitCss(to, p)}` };
  }
  // Inverse progress mixes the resting state with the hidden one.
  const exitCss = (to: { transform: string; filter: string }, p: number) => {
    const part = (v: string) => v.replace(/(-?[\d.]+)(em|deg)/g, (_, n, u) => `${Number(n) * (1 - p)}${u}`).replace(/scale\(([\d.]+)\)/g, (_, n) => `scale(${1 + (Number(n) - 1) * (1 - p)})`);
    return `transform:${part(to.transform)};filter:${part(to.filter)}`;
  };

  const style = (l: string) => profile.text.perLanguage[l] ?? defaultLangStyle();
</script>

{#snippet lineText(line: string, k: string, l: string, n: number)}
  {#if unit === 'words'}{#each line.split(' ') as w, wi}{wi ? ' ' : ''}<span class="word unit" style:--d="{delay(k, l, n, wi)}ms">{w}</span>{/each}
  {:else if unit === 'letters'}{#each line.split(' ') as w, wi}{wi ? ' ' : ''}<span class="word">{#each w.split('') as c, ci}<span class="word unit" style:--d="{delay(k, l, n, wi, ci)}ms">{c}</span>{/each}</span>{/each}
  {:else}{line}{/if}
{/snippet}

{#snippet slideBody(pos: number, hidden: boolean)}
  {@const k = keys[pos]}
  {@const note = noteAt(notes, keys, pos)}
  {@const ls = langsFor(k)}
  <div
    class="body"
    class:hidden
    class:cut={!hidden && cut}
    class:animated={!hidden && unit !== 'none'}
    class:idle={!hidden && !!layout && layout.idle !== 'none'}
    out:leave|global={{ hidden }}
    style="{gridFor(ls)};gap:{profile.layout.gap}px;padding:{profile.layout.padding}px;{hidden ? '' : `--fs:${fontSize}px;`}animation-duration:{profile.transitionMs}ms"
  >
    {#each ls as l, i (l)}
      {@const s = style(l)}
      <div
        class="col"
        class:divided={profile.layout.divider && i > 0}
        class:stacked={profile.layout.mode === 'stacked'}
        style:--divider={profile.layout.dividerColor}
        style:--half-gap="{profile.layout.gap / 2}px"
        style:justify-content={profile.layout.align === 'top' ? 'flex-start' : profile.layout.align === 'bottom' ? 'flex-end' : 'center'}
      >
        <div
          class="inner"
          class:boxed={!!layout?.box}
          class:boxcenter={layout?.textAlign === 'center'}
          class:boxright={layout?.textAlign === 'right'}
          class:labelled={profile.showVerseLabel && metaFor(song!, k).number != null}
          style:text-align={profile.layout.textAlign}
          style:color={i > 0 && profile.text.secondaryColor ? profile.text.secondaryColor : s.color}
          style:font-style={s.italic ? 'italic' : 'normal'}
          style:font-weight={s.weight}
          style:font-size="calc(var(--fs) * {s.scale})"
          style:line-height={profile.text.lineHeight}
        >
          {#if profile.showVerseLabel && metaFor(song!, k).number != null}<div class="label">{verseLabel(k)}</div>{/if}
          <div class="lines">
            {#if i === 0 && note?.text && !name}<div class="note">{note.text}</div>{/if}
            {#each song!.lyrics[l]?.[k] ?? [] as line, n}
              {@const ref = isReference(song!.lyrics[l][k], n)}
              {#if i === 0 && notes}
                <div class="line marked" class:ref class:nowrap={profile.text.noWrap} class:unit={unit === 'lines' || unit === 'all'} style:--d="{delay(k, l, n)}ms"><span class="text">{@render lineText(line, k, l, n)}</span>{#if note?.comments?.[n]}<span class="cmt">{note.comments[n]}</span>{/if}{#if note?.marks?.[n]}<span class="mark">{note.marks[n]}</span>{/if}</div>
              {:else}
                <div class="line" class:ref class:nowrap={profile.text.noWrap} class:unit={unit === 'lines' || unit === 'all'} style:--d="{delay(k, l, n)}ms">{@render lineText(line, k, l, n)}</div>
              {/if}
            {/each}
          </div>
        </div>
      </div>
    {/each}
  </div>
{/snippet}

<div
  class="root"
  style:background={profile.background.type === 'color' ? profile.background.color : 'transparent'}
  style:font-family={profile.text.font}
>
  <!-- A keyed each keeps the old layout readable while it fades out. -->
  {#each layout && !blank && song && key ? [layout] : [] as l (`${l.id}:${l.rev}`)}
    <div class="scenewrap" transition:fade={{ duration: 500 }}>
      <Scene layout={l} {transparent} />
    </div>
  {/each}
  {#if !blank && song && key}
    <div
      class="slide"
      class:shadow={profile.text.shadow && !layout}
      style={layout ? layoutCss(layout) : ''}
      style:left="{profile.area?.x ?? 0}%"
      style:top="{profile.area?.y ?? 0}%"
      style:width="{profile.area?.w ?? 100}%"
      style:height="{profile.area?.h ?? 100}%"
    >
      {#if showHeader && meta}
        <header
          class:righted={layout?.textAlign === 'right' && !showCreditLine}
          class:centered={layout?.textAlign === 'center' && !showCreditLine}
          style:color={h.color}
          style:padding="{profile.layout.padding * 0.35}px {profile.layout.padding}px {profile.layout.padding * 0.25}px"
          style:border-bottom={h.rule ? `2px solid ${h.ruleColor}` : 'none'}
        >
          <div class="id">
            {#if name}
              {#key name}<span class="title name" class:enter={unit !== 'none'} style:font-size="{h.numberSize}px">{name}</span>{/key}
            {:else}
            {#if headerStyle === 'full' && h.showCollection && meta.collectionKey}
              <span class="ckey" style:font-size="{Math.max(h.numberSize * 0.24, h.creditsSize * 0.8)}px">{meta.collectionKey}</span>
            {/if}
            {#if headerStyle === 'full' && h.showNumber && meta.number != null}
              <span class="num" style:font-size="{h.numberSize}px">{meta.number}</span>
            {/if}
            {#if title && (h.showTitle || meta.number == null || headerStyle === 'title')}
              <span class="title" style:font-size="{meta.number == null || headerStyle === 'title' ? h.numberSize * 0.55 : h.creditsSize * 1.3}px">{title}</span>
            {/if}
            {/if}
          </div>
          {#if showCreditLine}
            <div class="credits" style:font-size="{h.creditsSize}px">
              {#if creditLines[0]}<div>{creditLines[0]}</div>{/if}
              {#if creditLines[1]}<div>{creditLines[1]}</div>{/if}
            </div>
          {/if}
        </header>
      {/if}

      <div class="stage">
        {#if fittedFor === song.id}
          {#key `${song.id}:${slideIndex}`}
            {@render slideBody(Math.min(slideIndex, keys.length - 1), false)}
          {/key}
        {/if}
        {#if profile.text.autoFit}
          <div class="measure" bind:this={measure} aria-hidden="true">
            {#each measured as pos (pos)}{@render slideBody(pos, true)}{/each}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  /* Registered so --fs can animate; size changes MUST ease in during a live service. */
  @property --fs {
    syntax: '<length>';
    inherits: true;
    initial-value: 48px;
  }
  .root {
    --soft: 450ms ease;
    position: absolute;
    inset: 0;
    overflow: hidden;
    transition: background-color var(--soft);
  }
  .slide {
    position: absolute;
    display: flex;
    flex-direction: column;
  }
  .shadow {
    text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85), 0 0 2px rgba(0, 0, 0, 0.9);
  }
  .scenewrap {
    position: absolute;
    inset: 0;
  }
  /* The panel hugs the text and is measured with it, so it always fits. */
  .inner.boxed {
    box-sizing: border-box;
    max-width: 100%;
    align-self: flex-start;
    padding: 0.35em 0.6em;
    background: var(--box);
    border-radius: var(--box-r);
  }
  .inner.boxed.boxcenter { align-self: center; }
  .inner.boxed.boxright { align-self: flex-end; }
  .animated .unit {
    animation: appear var(--anim) var(--ease) var(--d) both;
  }
  .idle .lines {
    animation: idle var(--idle) ease-in-out infinite alternate;
  }
  @keyframes idle {
    to { transform: var(--idle-t); opacity: var(--idle-o); }
  }
  .word {
    display: inline-block;
  }
  @keyframes appear {
    from { opacity: 0; transform: var(--from-t); filter: var(--from-f); }
    to { opacity: 1; transform: none; filter: none; }
  }
  .name {
    display: inline-block;
    line-height: 1.2;
  }
  .enter {
    animation: appear var(--anim) var(--ease) both;
  }
  header.righted {
    justify-content: flex-end;
  }
  header.centered {
    justify-content: center;
  }
  .title.name, .centered .title {
    margin-left: 0;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1em;
    flex: none;
    transition: color var(--soft), border-color var(--soft);
  }
  .id {
    display: flex;
    align-items: baseline;
    gap: 0.25em;
    min-width: 0;
  }
  .ckey {
    font-weight: 500;
    opacity: 0.7;
    letter-spacing: 0.04em;
    margin-right: 0.6em;
  }
  .num {
    font-weight: 500;
    line-height: 1;
    letter-spacing: -0.02em;
  }
  .title {
    margin-left: 0.6em;
    font-weight: 600;
  }
  .credits {
    text-align: right;
    line-height: 1.35;
    font-weight: 400;
    opacity: 0.78;
    letter-spacing: 0.01em;
  }
  .stage {
    flex: 1;
    min-height: 0;
    position: relative;
  }
  .body {
    position: absolute;
    inset: 0;
    display: grid;
    transition: --fs var(--soft), gap var(--soft), padding var(--soft), grid-template-columns var(--soft), grid-template-rows var(--soft);
    animation-name: fadein;
    animation-timing-function: ease-out;
  }
  .measure {
    position: absolute;
    inset: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .body.cut {
    animation: none;
  }
  .body.hidden {
    animation: none;
    transition: none;
  }
  /* Measured copies MUST reflect the final values at once. */
  .body.hidden .inner {
    transition: none;
  }
  @keyframes fadein {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  .col {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .col.divided::before {
    content: '';
    position: absolute;
    left: calc(-1 * var(--half-gap));
    top: 2%;
    bottom: 2%;
    border-left: 2px solid var(--divider);
  }
  .col.divided.stacked::before {
    left: 0;
    right: 0;
    top: calc(-1 * var(--half-gap));
    bottom: auto;
    border-left: none;
    border-top: 2px solid var(--divider);
  }
  /* Words MUST NOT break mid-word: an overflowing word shrinks the text instead. */
  .inner {
    overflow-wrap: normal;
    transition: color var(--soft), line-height var(--soft);
  }
  .line {
    text-wrap: pretty;
  }
  /* Marks are tied to line positions of the first language, so only the first column shows them. */
  .marked { display: flex; align-items: center; gap: 0.6em; }
  .marked .text { flex: 1; min-width: 0; }
  .cmt { flex: none; max-width: 40%; font-size: 0.45em; font-style: italic; color: #cfcfcf; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .note { text-align: right; font-size: 0.5em; font-style: italic; color: #cfcfcf; margin-bottom: 0.2em; }
  .mark { display: inline-block; font-size: 0.45em; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; font-style: normal; background: #cfcfcf; color: #000; border-radius: 0.25em; padding: 0.1em 0.4em; flex: none; text-shadow: none; }
  /* A Bible reference is there to look up, not to sing. */
  .ref {
    font-size: max(20px, 0.45em);
    font-weight: 400;
    opacity: 0.65;
  }
  .line.nowrap {
    white-space: nowrap;
  }
  .inner.labelled {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 0.7em;
  }
  .label {
    min-width: 1.6em;
    opacity: 0.55;
    font-variant-numeric: tabular-nums;
  }
</style>
