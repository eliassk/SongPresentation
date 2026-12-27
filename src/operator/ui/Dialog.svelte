<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, onclose, width = 520, children }: { title: string; onclose: () => void; width?: number; children: Snippet } = $props();
  let el: HTMLDialogElement;
  $effect(() => el.showModal());
  // The scrollbar belongs to the dialog too, so only a press outside its edges closes it.
  function outside(e: PointerEvent) {
    const r = el.getBoundingClientRect();
    return e.target === el && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  }
</script>

<dialog bind:this={el} style:width="{width}px" aria-label={title} {onclose} onpointerdown={(e) => outside(e) && el.close()}>
  <div class="in">
    <h1>{title}</h1>
    {@render children()}
  </div>
</dialog>

<style>
  dialog { border: none; padding: 0; border-radius: var(--radius-l); color: inherit; background: var(--panel); box-shadow: var(--shadow-pop); max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); }
  dialog::backdrop { background: #1d1c1a73; }
  .in { display: flex; flex-direction: column; gap: 18px; padding: 24px; }
  .in :global(.actions) { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
</style>
