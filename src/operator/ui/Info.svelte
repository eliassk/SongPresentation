<script lang="ts">
  import Icon from '@lucide/svelte/icons/info';
  import { t } from '../../shared/i18n.svelte';

  // Both texts are English keys.
  let { title, text }: { title: string; text: string } = $props();
  let button: HTMLButtonElement;
  let pop: HTMLDivElement;
  const uid = $props.id();

  // The top layer is used, so a scrolling card cannot cut the popup off.
  function show() {
    if (pop.matches(':popover-open')) return;
    pop.showPopover();
    const b = button.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(b.left - 12, innerWidth - p.width - 8)) + 'px';
    pop.style.top = (b.bottom + 6 + p.height > innerHeight ? b.top - p.height - 6 : b.bottom + 6) + 'px';
  }
  const hide = () => pop.matches(':popover-open') && pop.hidePopover();
</script>

<button
  type="button"
  class="i"
  bind:this={button}
  aria-label={t('What is “{name}”?', { name: t(title) })}
  aria-describedby={uid}
  onpointerenter={show}
  onpointerleave={hide}
  onfocus={show}
  onblur={hide}
  onclick={(e) => { e.preventDefault(); e.stopPropagation(); show(); }}
  onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); hide(); } }}
><Icon size={16} /></button>
<div class="pop" popover="manual" role="tooltip" id={uid} bind:this={pop}><strong>{t(title)}</strong><span>{t(text)}</span></div>

<style>
  .i { background: none; border: none; min-height: 24px; width: 24px; padding: 0; color: var(--muted); border-radius: 50%; flex: none; cursor: help; }
  .i:hover { background: none; color: var(--accent-ink); }
  .pop { position: fixed; inset: auto; margin: 0; border: none; width: 280px; max-width: calc(100vw - 16px); padding: 12px 14px; border-radius: var(--radius); background: var(--text); color: #fff; box-shadow: var(--shadow-pop); font-size: 13px; line-height: 1.5; font-weight: 400; text-align: left; white-space: normal; pointer-events: none; }
  .pop strong { display: block; margin-bottom: 2px; }
</style>
