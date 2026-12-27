import type { Layout, Profile } from '../../shared/types';

/** One setting in the "Changed, not on the screen yet" list. */
export interface Change {
  label: string;
  from: string;
  to: string;
  undo: () => void;
}
/** Paths that belong together count as one setting. "show" returns an English key or a number. */
export interface Field {
  label: string;
  paths: string[];
  show: (v: any, all: any) => string;
}

const get = (o: any, path: string) => path.split('.').reduce((x, k) => x?.[k], o);
function set(o: any, path: string, value: unknown) {
  const ks = path.split('.');
  const last = ks.pop()!;
  const parent = ks.reduce((x, k) => (x[k] ??= {}), o);
  if (value === undefined) delete parent[last];
  else parent[last] = value;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function listChanges(fields: Field[], saved: object, draft: object, t: (en: string) => string): Change[] {
  return fields.flatMap((f) => {
    const before = f.paths.map((p) => get(saved, p));
    const after = f.paths.map((p) => get(draft, p));
    if (same(before, after)) return [];
    return [{ label: t(f.label), from: t(f.show(before[0], saved)), to: t(f.show(after[0], draft)), undo: () => f.paths.forEach((p, i) => set(draft, p, structuredClone(before[i]))) }];
  });
}

const px = (v: number) => `${v} px`;
const pc = (v: number) => `${v}%`;
const ms = (v: number) => `${v} ms`;
const on = (v: unknown) => (v ? 'On' : 'Off');
const color = (v: string) => (v ? v.slice(0, 7).toUpperCase() : 'Off');
const font = (v: string) => v.split(',')[0].replace(/'/g, '').replace(' Variable', '');
const from = (options: readonly (readonly [unknown, string])[]) => (v: unknown) => options.find(([x]) => x === v)?.[1] ?? String(v);
const one = (label: string, path: string, show: Field['show']): Field => ({ label, paths: [path], show });

export const WEIGHTS = [[300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Heavy']] as const;
export const UP_DOWN = [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']] as const;
export const LINES = [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] as const;
export const MISSING = [['fallbackSingle', 'Show the available language'], ['empty', 'Leave its place empty']] as const;
export const ARRANGE = [['columns', 'Side by side'], ['stacked', 'One above the other']] as const;

export const PLACES = [
  ['full', 'Full screen', { x: 0, y: 0, w: 100, h: 100 }],
  ['upper', 'Upper part', { x: 5, y: 4, w: 90, h: 60 }],
] as const;
export const placeName = (a: Profile['area']): 'full' | 'upper' | 'own' => PLACES.find(([, , p]) => p.x === a.x && p.y === a.y && p.w === a.w && p.h === a.h)?.[0] ?? 'own';

export const screenFields = (languages: { code: string; name: string }[]): Field[] => [
  one('Name of this screen', 'name', String),
  one('Typeface', 'text.font', font),
  one('Fit text to the screen', 'text.autoFit', on),
  one('Largest size', 'text.maxSize', px),
  one('Smallest size', 'text.minSize', px),
  one('Size', 'text.size', px),
  one('Keep each line on one line', 'text.noWrap', on),
  one('Space between lines', 'text.lineHeight', String),
  one('Text shadow', 'text.shadow', on),
  one('Order of languages', 'languages', (v: string[]) => v.map((c) => c.toUpperCase()).join(', ')),
  ...languages.flatMap((l) => [{ label: l.name, paths: [`text.perLanguage.${l.code}`], show: (v: any) => (v ? `${color(v.color)}, ${Math.round(v.scale * 100)}%` : '–') }]),
  one('Arrangement', 'layout.mode', from(ARRANGE)),
  one('Width of the first', 'layout.ratio', (v) => pc(Math.round(v * 100))),
  { label: 'Line between languages', paths: ['layout.divider', 'layout.dividerColor'], show: on },
  one('Same colour after the first', 'text.secondaryColor', color),
  one('No translation', 'missingLanguage', from(MISSING)),
  { label: 'Where the text sits', paths: ['area'], show: (a: Profile['area']) => PLACES.find(([k]) => k === placeName(a))?.[1] ?? `${a.w} × ${a.h}%` },
  one('Up and down', 'layout.align', from(UP_DOWN)),
  one('Lines start', 'layout.textAlign', from(LINES)),
  one('Distance from edge', 'layout.padding', px),
  one('Between languages', 'layout.gap', px),
  one('Show this line', 'header.show', on),
  one('Songbook, like DP', 'header.showCollection', on),
  one('Song number', 'header.showNumber', on),
  one('Title', 'header.showTitle', on),
  one('Authors', 'header.showCredits', on),
  one('Number size', 'header.numberSize', px),
  one('Authors size', 'header.creditsSize', px),
  one('Colour above the text', 'header.color', color),
  { label: 'Line under it', paths: ['header.rule', 'header.ruleColor'], show: on },
  one('Verse number', 'showVerseLabel', on),
  one('Notes for singers', 'showNotes', on),
  one('Go black with Blank', 'blankWithScreens', on),
  { label: 'Background', paths: ['background'], show: (b: Profile['background']) => (b.type === 'transparent' ? 'See-through' : color(b.color)) },
  one('Show LED looks here', 'useLayouts', on),
  one('Fade between verses', 'transitionMs', ms),
  { label: 'Size in pixels', paths: ['width', 'height'], show: (_, p: Profile) => `${p.width} × ${p.height}` },
];

export const HOW = [['none', 'No movement'], ['all', 'All at once'], ['lines', 'Line by line'], ['words', 'Word by word'], ['letters', 'Letter by letter']] as const;
export const ENTER = [['rise', 'From below'], ['drop', 'From above'], ['left', 'From left'], ['right', 'From right'], ['fade', 'Fade in'], ['zoom', 'Zoom'], ['shrink', 'From large'], ['blur', 'From blur'], ['flip', 'Flip'], ['spin', 'Spin']] as const;
export const EXIT = [['none', 'None'], ['rise', 'Down'], ['drop', 'Up'], ['left', 'To the left'], ['right', 'To the right'], ['fade', 'Fade out'], ['zoom', 'Shrink'], ['shrink', 'Grow'], ['blur', 'Blur'], ['flip', 'Flip'], ['spin', 'Spin']] as const;
export const FEEL = [['smooth', 'Smooth'], ['bounce', 'Bounce'], ['soft', 'Soft'], ['even', 'Even']] as const;
export const ORDER = [['forward', 'In order'], ['reverse', 'Backwards'], ['random', 'Random']] as const;
export const IDLE = [['none', 'None'], ['breathe', 'Breathe'], ['float', 'Float'], ['sway', 'Sway'], ['pulse', 'Pulse']] as const;
export const PLACE = [['display', 'Same as the screen'], ['custom', 'Own place']] as const;
/** x, y, width, height in %, then how the text stands inside. */
export const SPOTS = [
  ['Top left', 2, 4, 45, 60, 'left', 'top'],
  ['Middle', 15, 15, 70, 60, 'center', 'center'],
  ['Top right', 53, 4, 45, 60, 'right', 'top'],
  ['Bottom left', 2, 50, 45, 46, 'left', 'bottom'],
  ['Bottom strip', 5, 70, 90, 27, 'center', 'bottom'],
  ['Bottom right', 53, 50, 45, 46, 'right', 'bottom'],
] as const;

export const LOOK_FIELDS: Field[] = [
  one('Name', 'name', String),
  { label: 'Typeface', paths: ['font', 'fonts'], show: font },
  one('Weight', 'weight', (v) => (v ? from(WEIGHTS)(v) : 'Same as the screen')),
  one('Italic', 'italic', on),
  one('CAPITALS', 'uppercase', on),
  one('Own text size', 'textSize', (v) => (v ? px(v) : 'Off')),
  one('Own line spacing', 'lineHeight', (v) => (v ? pc(v) : 'Off')),
  one('Letter spacing', 'letterSpacing', String),
  one('Colour', 'textColor', color),
  one('Second language colour', 'secondaryColor', color),
  one('Outline', 'outline', px),
  one('Outline colour', 'outlineColor', color),
  one('Shadow', 'shadow', pc),
  one('Glow', 'glow', pc),
  one('Glow colour', 'glowColor', color),
  one('Panel behind text', 'box', pc),
  one('Panel colour', 'boxColor', color),
  one('Round corners', 'boxRadius', px),
  { label: 'Place', paths: ['place', 'x', 'y', 'w', 'h'], show: (v, l: Layout) => (v === 'custom' ? (SPOTS.find(([, x, y, w, h]) => l.x === x && l.y === y && l.w === w && l.h === h)?.[0] ?? 'Own place') : 'Same as the screen') },
  one('Text starts at', 'top', pc),
  one('Lines start', 'textAlign', from(LINES)),
  one('Up and down', 'align', from(UP_DOWN)),
  one('Text comes in', 'textAnimation', from(HOW)),
  one('Effect', 'animStyle', from(ENTER)),
  one('Strength', 'animAmount', pc),
  one('Feel', 'easing', from(FEEL)),
  one('Order', 'order', from(ORDER)),
  one('Wait between words', 'pace', ms),
  one('Each part takes', 'animMs', ms),
  one('Start after', 'startDelay', ms),
  one('While the text stands', 'idle', from(IDLE)),
  one('Strength of the movement', 'idleAmount', pc),
  one('One round takes', 'idleMs', ms),
  one('When the verse leaves', 'exitStyle', from(EXIT)),
  one('Leaving takes', 'exitMs', ms),
  one('Show the name', 'nameFromNote', on),
  one('Size of the name', 'nameSize', pc),
  one('Colour of the name', 'nameColor', color),
  one('Paint the background', 'background', on),
  one('Colour at the top', 'colorTop', color),
  one('Colour at the bottom', 'colorBottom', color),
  one('Moving scene', 'scene', on),
];
