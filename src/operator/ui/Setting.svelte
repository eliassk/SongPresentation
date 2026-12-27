<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../../shared/i18n.svelte';
  import Info from './Info.svelte';
  // Labels, notes and explanations are English keys.
  let { label, sub = '', info = '', indent = false, children }: { label: string; sub?: string; info?: string; indent?: boolean; children: Snippet } = $props();
</script>

<div class="setting" class:indent>
  <div class="name"><span class="row"><span>{t(label)}</span>{#if info}<Info title={label} text={info} />{/if}</span>{#if sub}<span class="fine">{t(sub)}</span>{/if}</div>
  <div class="control">{@render children()}</div>
</div>

<style>
  .setting { display: flex; align-items: center; justify-content: space-between; gap: 12px 16px; min-height: 36px; }
  .indent { padding-left: 20px; }
  .name { font-weight: 500; flex: 1 1 40%; min-width: 110px; }
  .name .row { gap: 4px; }
  .control { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex: 0 1 60%; min-width: 0; }
</style>
