<script lang="ts">
  let { value, onchange, label }: { value: string; onchange: (v: string) => void; label: string } = $props();
</script>

<label class="color"><input type="color" value={value.slice(0, 7)} aria-label={label} oninput={(e) => onchange(e.currentTarget.value)} /><span class="num">{value.slice(0, 7).toUpperCase()}</span></label>

<style>
  .color { display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--line-strong); border-radius: var(--radius-s); padding: 0 10px 0 6px; min-height: 34px; font-size: 13px; cursor: pointer; background: var(--panel); }
  .color:focus-within { outline: 2px solid var(--accent-ink); outline-offset: -1px; }
  input { width: 22px; height: 22px; min-height: 0; padding: 0; border: 1px solid var(--line-strong); border-radius: 5px; overflow: hidden; cursor: pointer; }
  input:focus { outline: none; }
  input::-webkit-color-swatch-wrapper { padding: 0; }
  input::-webkit-color-swatch { border: none; }
</style>
