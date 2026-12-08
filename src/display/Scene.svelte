<script lang="ts">
  import { sceneOf } from '../shared/templates.svelte';
  import type { Layout } from '../shared/types';

  let { layout, transparent = false }: {
    layout: Layout;
    /** Drops the painted background, e.g. for an OBS overlay. */
    transparent?: boolean;
  } = $props();

  let solid = $derived(layout.background && !transparent);
  let scene = $derived(sceneOf(layout));

  // Imported code. The sandbox keeps it away from the app, the policy keeps it off the network.
  const POLICY = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:";
  let doc = $derived(
    `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}</style>${scene}`,
  );
</script>

<div class="scene" aria-hidden="true" style:background={solid ? `linear-gradient(${layout.colorTop}, ${layout.colorBottom})` : 'none'}>
  {#if scene}<iframe title="" tabindex="-1" sandbox="allow-scripts" srcdoc={doc}></iframe>{/if}
</div>

<style>
  .scene, iframe { position: absolute; inset: 0; width: 100%; height: 100%; }
  iframe { border: 0; pointer-events: none; color-scheme: normal; }
</style>
