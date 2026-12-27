import type { Layout, TemplateFont } from './types';

/** Grows when fonts or a scene arrive, so text can be fitted again. */
export const assets = $state({ version: 0 });
const scenes = new Map<string, string>();
const requested = new Set<string>();
const loadedFonts = new Set<string>();
const keyOf = (l: Layout) => `${l.id}:${l.rev}`;

export async function loadFonts(fonts: TemplateFont[] = []) {
  await Promise.all(
    fonts.map(async (f) => {
      const id = f.family + f.weight + f.src;
      if (loadedFonts.has(id)) return;
      loadedFonts.add(id);
      try {
        const face = new FontFace(f.family, `url(${f.src})`, { weight: f.weight, ...(f.range ? { unicodeRange: f.range } : {}) });
        document.fonts.add(await face.load());
      } catch {
        // A broken font MUST NOT stop the template. The fallback font shows instead.
      }
    }),
  );
  assets.version++;
}

export async function fetchTemplate(id: string): Promise<Layout> {
  const res = await fetch('/api/templates/' + encodeURIComponent(id));
  if (!res.ok) throw new Error('This LED look was not found.');
  return res.json();
}

/** Loads fonts and scenes ahead of time, so the first item never swaps fonts on the wall. */
export function syncTemplates(layouts: Layout[]) {
  for (const l of layouts) {
    const key = keyOf(l);
    if (!l.rev || requested.has(key)) continue;
    requested.add(key);
    fetchTemplate(l.id)
      .then((full) => {
        scenes.set(key, full.scene ?? '');
        return loadFonts(full.fonts);
      })
      .catch(() => requested.delete(key));
  }
}

export function sceneOf(l: Layout): string {
  void assets.version;
  return l.scene ?? scenes.get(keyOf(l)) ?? '';
}
