<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import { langName } from '../store.svelte';
  // At least one language MUST stay on. The order picked is the order on the screen.
  let { options, value, onchange, label }: { options: string[]; value: string[]; onchange: (v: string[]) => void; label: string } = $props();
  function toggle(code: string) {
    const next = value.includes(code) ? value.filter((c) => c !== code) : [...value, code];
    if (next.length) onchange(next);
  }
</script>

<div class="chips" role="group" aria-label={label}>
  {#each options as code (code)}
    {@const on = value.includes(code)}
    <button type="button" class="chip" class:on aria-pressed={on} onclick={() => toggle(code)}>{#if on}<Check size={14} />{/if}{langName(code)}</button>
  {/each}
</div>
