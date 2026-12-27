<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  // Yellow frame around the part of the picture that a page changes.
  let { root, selector, label }: { root: HTMLElement | undefined; selector: string; label: string } = $props();
  let box = $state<{ x: number; y: number; w: number; h: number } | null>(null);
  // The text eases to its new size, so the frame is measured again while the page is open.
  $effect(() => {
    if (!root) return;
    const at = root;
    const measure = () => {
      const r = at.getBoundingClientRect();
      const parts = [...at.querySelectorAll(selector)].filter((e) => !e.closest('.measure')).map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height);
      if (!parts.length) return (box = null);
      const x = Math.max(r.left, Math.min(...parts.map((b) => b.left)) - 5);
      const y = Math.max(r.top, Math.min(...parts.map((b) => b.top)) - 3);
      const next = { x: x - r.left, y: y - r.top, w: Math.min(r.right, Math.max(...parts.map((b) => b.right)) + 5) - x, h: Math.min(r.bottom, Math.max(...parts.map((b) => b.bottom)) + 3) - y };
      if (JSON.stringify(next) !== JSON.stringify(box)) box = next;
    };
    measure();
    const timer = setInterval(measure, 200);
    return () => clearInterval(timer);
  });
</script>

{#if box}
  <div class="outline" style:left="{box.x}px" style:top="{box.y}px" style:width="{box.w}px" style:height="{box.h}px"><span class:in={box.y + box.h > (root?.clientHeight ?? 0) - 24}>{t(label)}</span></div>
{/if}

<style>
  .outline { position: absolute; border: 1.5px dashed var(--guide); pointer-events: none; }
  span { position: absolute; left: -1.5px; top: 100%; background: var(--guide); color: var(--text); font-size: 12px; font-weight: 700; padding: 1px 7px; border-radius: 0 0 4px 4px; white-space: nowrap; }
  span.in { top: auto; bottom: 0; }
</style>
