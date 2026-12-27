<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { app, newId, toast } from '../store.svelte';
  import { fetchTemplate } from '../../shared/templates.svelte';
  import { saveAs } from '../events/file.svelte';
  import { sampleNotes, samplePoem } from './sample';
  import Stage from '../../display/Stage.svelte';
  import type { Layout } from '../../shared/types';

  let { onopen, onscreens }: { onopen: (id: string) => void; onscreens: () => void } = $props();
  let st = $derived(app.state!);
  let wall = $derived(st.profiles.find((p) => p.useLayouts) ?? st.profiles.find((p) => p.mode !== 'confidence') ?? st.profiles[0]);
  const uses = (id: string) => Object.entries(st.songLayouts).filter(([song, l]) => l === id && app.byId.has(song)).length;
  // Pictures stand still, so the page stays calm.
  const still = (l: Layout): Layout => ({ ...l, textAnimation: 'none', idle: 'none' });

  async function post(file: unknown, replace = false): Promise<Layout | null> {
    const res = await fetch('/api/templates', { method: 'POST', body: JSON.stringify({ file, replace }) });
    const data = await res.json();
    if (res.status === 409) return confirm(t('Replace the look “{name}” on this computer?', { name: data.name })) ? post(file, true) : null;
    if (!res.ok) throw new Error(data.error);
    return data as Layout;
  }
  const failed = (e: unknown) => toast(t('Could not open the file'), t(e instanceof SyntaxError ? 'This is not an LED look file.' : (e as Error).message), true);
  async function add() {
    // The server fills in the defaults.
    try {
      const l = await post({ format: 'songpresentation-template', version: 1, template: { id: 'template-' + newId(), name: t('New look') } });
      if (l) onopen(l.id);
    } catch (e) {
      failed(e);
    }
  }
  let picker: HTMLInputElement;
  async function openFile() {
    const f = picker.files?.[0];
    picker.value = '';
    if (!f) return;
    try {
      const l = await post(JSON.parse(await f.text()));
      if (l) toast(t('Look added'), l.name);
    } catch (e) {
      failed(e);
    }
  }
  async function saveFile(l: Layout) {
    saveAs(l.name + '.ledtemplate.json', await (await fetch(`/api/templates/${encodeURIComponent(l.id)}?file`)).blob());
  }
  async function copy(id: string) {
    const l = await fetchTemplate(id);
    const c = await post({ format: 'songpresentation-template', version: 1, template: { ...l, id: 'template-' + newId(), name: `${l.name} (2)` } });
    if (c) onopen(c.id);
  }
</script>

<div class="row head"><div class="grow"><h1>{t('LED looks')}</h1><p class="note">{t('Colours, font and movement for the LED wall. Pick a look for a song in its event.')}</p></div>
  <button onclick={() => picker.click()}>{t('Open from a file')}</button><button class="primary" onclick={add}>{t('New look')}</button></div>
<input type="file" accept=".json" hidden bind:this={picker} onchange={openFile} />

<div class="cards">
  <section class="card look">
    <div class="pic" style:aspect-ratio="{wall.width} / {wall.height}"><Stage profile={{ ...wall, transitionMs: 0 }} song={samplePoem} notes={sampleNotes} checker /></div>
    <div class="grow"><h2>{t('Standard')}</h2><p class="fine">{t('Used by every song unless you pick another')}</p></div>
    <div class="row"><button onclick={onscreens}>{t('Change in Screens')}</button></div>
  </section>
  {#each st.layouts as l (l.id)}
    {@const n = uses(l.id)}
    <section class="card look">
      <div class="pic" style:aspect-ratio="{wall.width} / {wall.height}"><Stage profile={{ ...wall, mode: 'audience', useLayouts: true }} layout={still(l)} song={samplePoem} notes={sampleNotes} checker /></div>
      <div class="grow"><h2>{l.name}</h2><p class="fine">{n ? t('Used by songs and poems: {n}', { n }) : t('Not used yet')}</p></div>
      <div class="row"><button onclick={() => onopen(l.id)}>{t('Edit')}</button><button class="quiet" onclick={() => copy(l.id).catch(failed)}>{t('Copy')}</button><button class="quiet" onclick={() => saveFile(l)}>{t('Save to file')}</button></div>
    </section>
  {/each}
</div>

<style>
  .head { flex-wrap: wrap; }
  .head .grow { min-width: 260px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 16px; }
  .look { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
  .pic { border-radius: var(--radius-s); overflow: hidden; background: #111; }
</style>
