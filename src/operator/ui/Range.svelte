<script lang="ts">
  let { value = $bindable(), min, max, step = 1, unit = '', label, show }: { value: number; min: number; max: number; step?: number; unit?: string; label: string; show?: (v: number) => string } = $props();
  let fill = $derived(((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100);
  let text = $derived(show ? show(value) : `${value}${unit}`);
</script>

<input type="range" {min} {max} {step} bind:value aria-label={label} aria-valuetext={text} style:--fill="{fill}%" />
<output class="num">{text}</output>

<style>
  output { min-width: 54px; text-align: right; font-size: 13px; font-weight: 600; color: var(--text-2); white-space: nowrap; }
</style>
