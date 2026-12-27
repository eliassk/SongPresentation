<script lang="ts">
  let { checked = $bindable(false), label, onchange, disabled = false }: {
    checked?: boolean;
    /** Read by screen readers. The visible text sits next to the switch. */
    label: string;
    onchange?: (on: boolean) => void;
    disabled?: boolean;
  } = $props();
  function flip() {
    const on = !checked;
    checked = on;
    onchange?.(on);
  }
</script>

<button type="button" class="switch" class:on={checked} role="switch" aria-checked={checked} aria-label={label} {disabled} onclick={flip}><span></span></button>

<style>
  .switch { width: 40px; min-height: 24px; height: 24px; padding: 2px; border: none; border-radius: 999px; background: var(--control); justify-content: flex-start; flex: none; }
  .switch:hover { background: var(--muted); }
  .switch.on, .switch.on:hover { background: var(--accent-ink); }
  span { width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: transform 130ms var(--ease); }
  .on span { transform: translateX(16px); }
</style>
