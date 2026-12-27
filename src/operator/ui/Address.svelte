<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { copyText } from '../store.svelte';
  import Copy from '@lucide/svelte/icons/copy';
  import Check from '@lucide/svelte/icons/check';
  import Open from '@lucide/svelte/icons/external-link';
  let { urls }: { urls: string[] } = $props();
  let all = $state(false);
  let copied = $state('');
  async function copy(u: string) {
    if (!(await copyText(u))) return;
    copied = u;
    setTimeout(() => copied === u && (copied = ''), 2500);
  }
</script>

{#each all ? urls : urls.slice(0, 1) as u (u)}
  <div class="row address">
    <code class="grow">{u}</code>
    <a class="link" href={u} target="_blank"><Open size={15} /> {t('Open')}</a>
    <button class="link" onclick={() => copy(u)}>{#if copied === u}<Check size={15} /> {t('Copied')}{:else}<Copy size={15} /> {t('Copy')}{/if}</button>
  </div>
{/each}
{#if urls.length > 1}<button class="link" aria-expanded={all} onclick={() => (all = !all)}>{all ? t('Hide other addresses') : t('It does not open? Show other addresses')}</button>{/if}

<style>
  .address { background: var(--panel-2); border-radius: var(--radius-s); padding: 9px 14px; gap: 14px; margin-bottom: 6px; }
  code { font: 500 13px/1.4 'Inter Variable', sans-serif; overflow-wrap: anywhere; user-select: all; }
  .link { display: inline-flex; align-items: center; gap: 6px; flex: none; }
</style>
