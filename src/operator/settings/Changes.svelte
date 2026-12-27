<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import type { Change } from './changes';
  let { title, changes }: { title: string; changes: Change[] } = $props();
</script>

{#if changes.length}
  <section class="card pad changes" aria-label={title}>
    <h2>{title}</h2>
    {#each changes as c (c.label)}
      <div class="row"><span class="grow ellipsis">{c.label}</span><span class="vals">{c.from} → {c.to}</span><button class="link" aria-label={t('Undo {name}', { name: c.label })} onclick={c.undo}>{t('Undo')}</button></div>
    {/each}
  </section>
{/if}

<style>
  .changes { display: flex; flex-direction: column; gap: 6px; font-size: 13px; max-height: 260px; overflow: auto; flex: none; }
  h2 { font-size: 14px; margin-bottom: 2px; }
  .vals { font-weight: 600; text-align: right; }
</style>
