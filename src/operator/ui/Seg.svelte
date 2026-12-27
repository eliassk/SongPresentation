<script lang="ts" generics="T extends string">
  import { t } from '../../shared/i18n.svelte';
  // Option names are English keys.
  let { options, value, onchange, label, raw = false }: { options: readonly (readonly [T, string])[]; value: T | null; onchange: (v: T) => void; label: string; /** Names are shown as they are. */ raw?: boolean } = $props();
</script>

<div class="seg" role="group" aria-label={label}>
  {#each options as [v, name] (v)}<button type="button" class:on={value === v} aria-pressed={value === v} onclick={() => onchange(v)}>{raw ? name : t(name)}</button>{/each}
</div>
