<script lang="ts">
  import type { Snippet } from 'svelte';
  import Down from '@lucide/svelte/icons/chevron-down';
  let { label, name = label, cls = '', children }: { label: string; /** Read by screen readers. */ name?: string; cls?: string; children: Snippet } = $props();
  let button: HTMLButtonElement;
  let pop: HTMLDivElement;
  let open = $state(false);
  function place() {
    const b = button.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(b.left, innerWidth - p.width - 8)) + 'px';
    pop.style.top = (b.bottom + 6 + p.height > innerHeight && b.top > p.height + 6 ? b.top - p.height - 6 : b.bottom + 6) + 'px';
  }
</script>

<button type="button" class={cls} bind:this={button} aria-label={name} aria-haspopup="true" aria-expanded={open} onclick={() => (open ? pop.hidePopover() : pop.showPopover())}><span class="ellipsis">{label}</span> <Down size={16} /></button>
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="menu" popover="auto" bind:this={pop} ontoggle={(e) => { open = e.newState === 'open'; if (open) place(); }} onclick={(e) => (e.target as HTMLElement).closest('.close') && pop.hidePopover()}>{@render children()}</div>

<style>
  button { max-width: 100%; }
  .menu { position: fixed; inset: auto; margin: 0; border: 1px solid var(--line-strong); border-radius: var(--radius); background: var(--panel); color: inherit; box-shadow: var(--shadow-pop); padding: 8px; min-width: 200px; max-width: calc(100vw - 16px); }
  .menu :global(.item) { display: flex; width: 100%; justify-content: flex-start; border-color: transparent; background: none; font-weight: 500; }
  .menu :global(.item:hover) { background: var(--panel-2); }
</style>
