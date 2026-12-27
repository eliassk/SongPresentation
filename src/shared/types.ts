export type LangCode = string;

export interface Song {
  id: string;
  number?: number | null;
  collection?: string;
  /** Short code shown on screen, e.g. "DP". */
  collectionKey?: string;
  title: Record<LangCode, string>;
  author?: string;
  year?: number | null;
  composer?: string;
  copyright?: string;
  key?: string;
  /** Header style on audience displays. "full" (default) follows the display profile. */
  header?: SongHeader;
  /** Verse keys in play order. "c" is the chorus and MAY repeat. */
  order: string[];
  lyrics: Record<LangCode, Record<string, string[]>>;
  /** Set on a medley: the parts in play order. Empty keys means the whole song. */
  medley?: MedleyPart[];
  /** Resolved by the server for a medley. Index matches the "<part>:" prefix of each slide key. */
  parts?: (SongMeta | undefined)[];
  /** "songtreasures" is an imported original. Its text is locked. */
  source?: string;
  /** Id of the original this version was made from. */
  versionOf?: string;
  versionName?: string;
  /** Sung language per verse key. "*" applies to the whole song. Set on the live song only. */
  sung?: Record<string, LangCode>;
}

export type SongHeader = 'full' | 'title' | 'none';

export interface MedleyPart {
  songId: string;
  keys: string[];
}

export type SongMeta = Pick<Song, 'title' | 'number' | 'collection' | 'collectionKey' | 'author' | 'year' | 'composer' | 'copyright' | 'key' | 'header'> & { songId: string };

export interface SongSummary {
  id: string;
  number: number | null;
  collection: string;
  collectionKey: string;
  title: Record<LangCode, string>;
  /** Number of songs in a medley, else 0. */
  medley: number;
  source: string;
  versionOf: string | null;
  versionName: string;
  header: SongHeader;
  languages: LangCode[];
  slides: number;
  search: string;
}

export interface Language {
  code: LangCode;
  name: string;
}

export interface LangStyle {
  color: string;
  italic: boolean;
  scale: number;
  weight: number;
}

export interface Profile {
  id: string;
  name: string;
  /** "confidence" is the singers' view: current + next verse. */
  mode?: 'audience' | 'confidence';
  width: number;
  height: number;
  languages: LangCode[];
  layout: {
    mode: 'columns' | 'stacked';
    ratio: number;
    gap: number;
    padding: number;
    divider: boolean;
    dividerColor: string;
    align: 'top' | 'center' | 'bottom';
    textAlign: 'left' | 'center' | 'right';
  };
  text: {
    font: string;
    autoFit: boolean;
    /** Each lyric line stays on one line. Fit shrinks the text to the widest line. */
    noWrap: boolean;
    size: number;
    maxSize: number;
    minSize: number;
    lineHeight: number;
    shadow: boolean;
    /** Colour for every column after the first. Empty uses the language's own colour. */
    secondaryColor: string;
    perLanguage: Record<LangCode, LangStyle>;
  };
  header: {
    show: boolean;
    showCollection: boolean;
    showNumber: boolean;
    showTitle: boolean;
    showCredits: boolean;
    numberSize: number;
    creditsSize: number;
    color: string;
    rule: boolean;
    ruleColor: string;
  };
  /** Region used for header + lyrics, in % of the canvas. The background still fills the canvas. */
  area: { x: number; y: number; w: number; h: number };
  background: { type: 'color' | 'transparent'; color: string };
  transitionMs: number;
  showVerseLabel: boolean;
  /** Show operator notes and line marks. Off by default. */
  showNotes: boolean;
  /** Singers' view goes black with Blank. Otherwise it dims and shows a badge. */
  blankWithScreens: boolean;
  missingLanguage: 'fallbackSingle' | 'empty';
  /** Shows the layout saved on a song. Other displays keep their standard look. */
  useLayouts: boolean;
}

export type Move = 'rise' | 'drop' | 'left' | 'right' | 'fade' | 'zoom' | 'shrink' | 'blur' | 'flip' | 'spin';

/** A themed look for a song, drawn on top of a display profile. Size and text area stay with the profile. */
export interface Layout {
  id: string;
  name: string;
  /** Off is transparent, e.g. over a background from the LED mixer. */
  background: boolean;
  colorTop: string;
  colorBottom: string;
  textColor: string;
  secondaryColor: string;
  font: string;
  textAlign: 'left' | 'center' | 'right';
  align: 'top' | 'center' | 'bottom';
  textAnimation: 'none' | 'all' | 'lines' | 'words' | 'letters';
  /** 0 uses the display's weight. */
  weight: number;
  /** In %, e.g. 145. 0 uses the display's line height. */
  lineHeight: number;
  italic: boolean;
  uppercase: boolean;
  /** In 1/100 em. */
  letterSpacing: number;
  /** In px on the display canvas. */
  outline: number;
  outlineColor: string;
  /** Strength, 0-100. */
  shadow: number;
  glow: number;
  glowColor: string;
  /** Opacity of a panel behind the text, 0-100. */
  box: number;
  boxColor: string;
  boxRadius: number;
  animStyle: Move;
  /** Delay between words in ms. Lines follow 2.6 times slower, letters 4 times faster. */
  pace: number;
  /** How long one word or line takes to appear. */
  animMs: number;
  /** Travel, zoom or blur of the effect, in %. */
  animAmount: number;
  startDelay: number;
  easing: 'smooth' | 'bounce' | 'soft' | 'even';
  order: 'forward' | 'reverse' | 'random';
  /** How a verse leaves before the next one. Blank and a new song always cut. */
  exitStyle: 'none' | Move;
  exitMs: number;
  /** Continuous motion while the text stands. */
  idle: 'none' | 'breathe' | 'float' | 'sway' | 'pulse';
  idleMs: number;
  idleAmount: number;
  /** Verse note as the header, e.g. the child's name. Only for items without a song number. */
  nameFromNote: boolean;
  /** In % of the text size. */
  nameSize: number;
  nameColor: string;
  /** "custom" uses x, y, w, h (% of the screen). Otherwise the display's text area. */
  place: 'display' | 'custom';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Largest text size in px. 0 uses the display's size. */
  textSize: number;
  /** Text starts at or below this % of the screen, e.g. under a garland in the scene. */
  top: number;
  /** Changes with the fonts or scene. Live state carries this instead of them. */
  rev?: string;
  /** HTML drawn behind the text, in a sandbox without network. */
  scene?: string;
  fonts?: TemplateFont[];
}

export interface TemplateFont {
  family: string;
  weight: string;
  /** CSS unicode-range. Empty covers every letter. */
  range: string;
  /** Data URL. */
  src: string;
}

/** A meeting: what is sung, in which languages. */
export interface EventInfo {
  id: string;
  name: string;
  /** "YYYY-MM-DD" or empty. */
  date: string;
  languages: LangCode[];
  /** Languages per display id. A missing display uses its default. */
  screens: Record<string, LangCode[]>;
  /** Song or version ids in running order. */
  ids: string[];
}

export interface AppState {
  live: { songId: string | null; slideIndex: number; blank: boolean };
  liveSong: Song | null;
  events: EventInfo[];
  /** The event open in Live. */
  eventId: string | null;
  /** Disabled slide indexes per song id. */
  disabled: Record<string, number[]>;
  /** Operator annotations per song id, then note key: "c" for every refrain, "c#2" for the second one only. */
  notes: Record<string, Record<string, VerseNote>>;
  /** Sung-language overrides per song id, then verse key or "*". */
  sung: Record<string, Record<string, LangCode>>;
  layouts: Layout[];
  /** Layout id per song id. Kept off the song so re-imports keep it. */
  songLayouts: Record<string, string>;
  /** The operator forced the standard look on every screen. */
  layoutsOff: boolean;
  /** Text size each display fitted to, in px. */
  fitted?: Record<string, number>;
  /** Number of browsers showing each display. */
  connected: Record<string, number>;
  /** Marks a line click cycles through. */
  markPresets: string[];
  profiles: Profile[];
  languages: Language[];
  server: { port: number; ips: string[]; hostname: string; version: string };
  songsVersion: number;
  stImport: { collections: { id: string; name: string }[]; languages: string[]; lastSync: string | null } | null;
  importStatus: { running: boolean; done: number; total: number; message: string; vars?: Record<string, number>; error: string };
  /** SongTreasures band session being followed. `available` needs a sign-in and imported songs. */
  stSession?: {
    available: boolean;
    canSignIn: boolean;
    signedIn: boolean;
    code: string;
    error: string;
    suggestion: { songId: string | null; number: number; collection: string; title: string; updatedAt: string | null } | null;
  };
}

export interface VerseNote {
  text: string;
  /** Mark per line index, e.g. "Solo". */
  marks: Record<number, string>;
  /** Free-text comment per line index. Shown beside the line, after its mark. */
  comments?: Record<number, string>;
}
